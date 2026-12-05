import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import {
  FaAndroid,
  FaArrowLeft,
  FaCheckCircle,
  FaChevronLeft,
  FaChevronRight,
  FaBook,
  FaDownload,
  FaExternalLinkAlt,
  FaFileArchive,
  FaGithub,
  FaGoogleDrive,
  FaGooglePlay,
  FaLink,
  FaLock,
  FaMobileAlt,
  FaShieldAlt,
  FaSpinner,
  FaTimes,
  FaYoutube,
} from "react-icons/fa";
import Header from "../components/Header";
import Footer from "../components/Footer";
import useSEO from "../hooks/useSEO";
import { getUser, isAuthenticated, loginWithGoogleApi } from "../services/auth";
import { applicationsApi, formatBytes, formatPrice, loadRazorpayScript } from "../api/applicationsApi";

const FILE_META = {
  SOURCE_ZIP: { title: "Source code", hint: "Full project (.zip)", icon: <FaFileArchive /> },
  APK: { title: "APK", hint: "Install directly on Android", icon: <FaAndroid /> },
  AAB: { title: "App Bundle (AAB)", hint: "For Google Play upload", icon: <FaAndroid /> },
};

const unwrap = (res) => res?.data?.data || res?.data;

const linkVisual = (host = "") => {
  const h = host.toLowerCase();
  if (h.includes("youtube.com") || h.includes("youtu.be")) return { icon: <FaYoutube />, tint: "bg-red-50 text-red-600" };
  if (h.includes("play.google.com")) return { icon: <FaGooglePlay />, tint: "bg-emerald-50 text-emerald-600" };
  if (h.includes("drive.google.com") || h.includes("docs.google.com")) return { icon: <FaGoogleDrive />, tint: "bg-amber-50 text-amber-600" };
  if (h.includes("github.com")) return { icon: <FaGithub />, tint: "bg-slate-100 text-slate-800" };
  if (h.startsWith("docs.") || h.includes("notion") || h.includes("gitbook")) return { icon: <FaBook />, tint: "bg-indigo-50 text-indigo-600" };
  return { icon: <FaLink />, tint: "bg-sky-50 text-sky-600" };
};

function LinksSection({ links, owned }) {
  if (!links?.length) return null;
  return (
    <section className="mt-10">
      <h2 className="text-lg font-black text-slate-900 mb-4">Resources &amp; links</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        {links.map((l) => {
          const v = linkVisual(l.host);
          return (
            <a
              key={`${l.label}-${l.url}`}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="group flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200/80 hover:border-emerald-300 hover:shadow-md transition-all"
            >
              <span className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg flex-shrink-0 ${v.tint}`}>{v.icon}</span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2">
                  <span className="font-bold text-slate-800 truncate group-hover:text-emerald-600">{l.label}</span>
                  {l.buyersOnly && owned && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-black uppercase tracking-wider flex-shrink-0">Buyers</span>
                  )}
                </span>
                <span className="block text-xs text-slate-500 truncate">{l.host || l.url}</span>
              </span>
              <FaExternalLinkAlt className="text-slate-300 group-hover:text-emerald-500 flex-shrink-0 text-xs" />
            </a>
          );
        })}
      </div>
    </section>
  );
}
const errMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

function Gallery({ images, name }) {
  const [open, setOpen] = useState(null);
  if (!images?.length) return null;
  const go = (d) => setOpen((i) => (i + d + images.length) % images.length);

  return (
    <section className="mt-10">
      <h2 className="text-lg font-black text-slate-900 mb-4">Screenshots</h2>
      <div className="flex gap-4 overflow-x-auto pb-3 snap-x">
        {images.map((url, i) => (
          <button
            key={url}
            onClick={() => setOpen(i)}
            className="snap-start flex-shrink-0 h-72 rounded-xl overflow-hidden border border-slate-200 bg-white hover:shadow-lg transition-shadow"
          >
            <img src={url} alt={`${name} screenshot ${i + 1}`} loading="lazy" className="h-full w-auto object-contain" />
          </button>
        ))}
      </div>

      {open !== null && (
        <div className="fixed inset-0 z-[60] bg-slate-950/90 flex items-center justify-center p-4" onClick={() => setOpen(null)}>
          <button className="absolute top-5 right-5 text-white/80 hover:text-white text-2xl" aria-label="Close">
            <FaTimes />
          </button>
          {images.length > 1 && (
            <button
              className="absolute left-4 text-white/80 hover:text-white text-3xl p-2"
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
              aria-label="Previous"
            >
              <FaChevronLeft />
            </button>
          )}
          <img src={images[open]} alt="" className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg" onClick={(e) => e.stopPropagation()} />
          {images.length > 1 && (
            <button
              className="absolute right-4 text-white/80 hover:text-white text-3xl p-2"
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
              aria-label="Next"
            >
              <FaChevronRight />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default function ApplicationDetail() {
  const { slug } = useParams();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [authed, setAuthed] = useState(isAuthenticated());
  const [needGoogle, setNeedGoogle] = useState(false);
  const [paying, setPaying] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [signingIn, setSigningIn] = useState(false);

  useSEO({
    title: app ? `${app.name} | ByteBodh Applications` : "Application | ByteBodh",
    description: app?.tagline || "Ready-made application with source code, APK and AAB.",
  });

  const load = useCallback(async () => {
    try {
      const res = await applicationsApi.get(slug);
      setApp(unwrap(res));
      setNotFound(false);
    } catch (err) {
      if (err?.response?.status === 404) setNotFound(true);
      else toast.error(errMessage(err, "Couldn't load this application"));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const startCheckout = async () => {
    if (!app) return;
    setPaying(true);
    try {
      const res = await applicationsApi.checkout(app.id);
      const order = unwrap(res);

      if (order?.alreadyOwned) {
        toast.success(app.isFree ? "Added to your applications. You can download it now." : "You already own this application.");
        await load();
        return;
      }

      const ok = await loadRazorpayScript();
      if (!ok) {
        toast.error("Payment gateway failed to load. Check your connection and try again.");
        return;
      }

      const user = getUser();
      await new Promise((resolve) => {
        const rzp = new window.Razorpay({
          key: order.razorpayKeyId,
          amount: order.amountInPaise,
          currency: order.currency || "INR",
          name: "ByteBodh",
          description: order.appName || app.name,
          image: app.iconUrl || undefined,
          order_id: order.razorpayOrderId,
          prefill: {
            name: order.prefillName || user?.fullName || "",
            email: order.prefillEmail || user?.email || "",
            contact: order.prefillContact || "",
          },
          theme: { color: "#10B981" },
          handler: async (response) => {
            try {
              await applicationsApi.verify({
                purchaseId: order.purchaseId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              });
              toast.success("Payment successful! Your downloads are unlocked.");
              await load();
            } catch (err) {
              toast.error(errMessage(err, "Payment verification failed. Contact support with your payment ID."));
            } finally {
              resolve();
            }
          },
          modal: { ondismiss: () => resolve() },
        });
        rzp.on("payment.failed", (resp) => {
          toast.error(resp?.error?.description || "Payment failed. Please try again.");
        });
        rzp.open();
      });
    } catch (err) {
      if (err?.response?.data?.errorCode === "GOOGLE_LOGIN_REQUIRED") {
        setNeedGoogle(true);
        toast.info("Please continue with Google to complete your purchase.");
      } else {
        toast.error(errMessage(err, "Couldn't start the payment. Please try again."));
      }
    } finally {
      setPaying(false);
    }
  };

  const onGoogleSuccess = async (credentialResponse) => {
    if (!credentialResponse?.credential) {
      toast.error("Couldn't get your Google credentials. Please try again.");
      return;
    }
    setSigningIn(true);
    const res = await loginWithGoogleApi(credentialResponse.credential);
    setSigningIn(false);
    if (!res.success) {
      toast.error(res.message || "Google sign-in failed");
      return;
    }
    setAuthed(true);
    setNeedGoogle(false);
    toast.success(`Signed in as ${res.data?.user?.email || "your Google account"}`);
    await load();
    // Continue straight to payment unless they already own it.
    const fresh = await applicationsApi.get(slug).then(unwrap).catch(() => null);
    if (fresh && !fresh.purchased) startCheckout();
  };

  const download = async (fileType) => {
    const file = (app.files || []).find((x) => x.fileType === fileType);
    // Open the tab synchronously (inside the click) so popup blockers allow it, then point it at the link.
    const tab = file?.external ? window.open("", "_blank") : null;
    setDownloading(fileType);
    try {
      const res = await applicationsApi.downloadLink(app.id, fileType);
      const link = unwrap(res);
      if (file?.external) {
        if (tab) {
          tab.opener = null;
          tab.location.href = link.url;
        } else {
          window.location.href = link.url;
        }
        return;
      }
      const a = document.createElement("a");
      a.href = link.url;
      a.download = link.fileName || "";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      if (tab) tab.close();
      toast.error(errMessage(err, "Couldn't prepare the download. Please try again."));
    } finally {
      setDownloading(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header />
        <div className="pt-40 flex justify-center text-emerald-500">
          <FaSpinner className="animate-spin text-3xl" />
        </div>
      </div>
    );
  }

  if (notFound || !app) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Header />
        <div className="flex-1 pt-40 pb-20 text-center px-6">
          <FaMobileAlt className="mx-auto text-5xl text-slate-300" />
          <h1 className="mt-4 text-2xl font-black text-slate-900">Application not found</h1>
          <p className="mt-2 text-slate-500">It may have been removed or is no longer available.</p>
          <Link to="/applications" className="mt-6 inline-block px-5 py-2.5 bg-emerald-500 text-white font-bold rounded-xl">
            Browse applications
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  const owned = Boolean(app.purchased);
  const files = app.files || [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 pt-32 pb-20">
        <Link to="/applications" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-emerald-600">
          <FaArrowLeft /> All applications
        </Link>

        <div className="mt-6 grid lg:grid-cols-3 gap-8 items-start">
          {/* Left: details */}
          <div className="lg:col-span-2 min-w-0">
            <div className="flex items-start gap-5">
              {app.iconUrl ? (
                <img src={app.iconUrl} alt="" className="w-20 h-20 rounded-2xl object-cover border border-slate-200 shadow-sm flex-shrink-0" />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center text-3xl font-black flex-shrink-0">
                  {app.name?.charAt(0)}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">{app.name}</h1>
                {app.tagline && <p className="mt-2 text-slate-600 text-lg">{app.tagline}</p>}
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                  {app.category && <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">{app.category}</span>}
                  {app.version && <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">Version {app.version}</span>}
                  {owned && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white">
                      <FaCheckCircle /> You own this
                    </span>
                  )}
                </div>
              </div>
            </div>

            <Gallery images={app.imageUrls} name={app.name} />

            <LinksSection links={app.links} owned={owned} />

            {app.description && (
              <section className="mt-10 bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8">
                <h2 className="text-lg font-black text-slate-900 mb-4">About &amp; how to use</h2>
                <div className="text-slate-700 leading-relaxed whitespace-pre-line break-words">{app.description}</div>
              </section>
            )}
          </div>

          {/* Right: purchase card */}
          <aside className="lg:sticky lg:top-28 bg-white rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/50 p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{owned ? "Your downloads" : "Price"}</p>
            {!owned && <p className="mt-1 text-4xl font-black text-slate-900">{formatPrice(app.price, app.currency)}</p>}
            {!owned && !app.isFree && <p className="text-xs text-slate-500 mt-1">One-time payment · lifetime downloads</p>}

            <ul className="mt-5 space-y-2.5">
              {files.length === 0 && <li className="text-sm text-slate-500">Files will be available soon.</li>}
              {files.map((f) => (
                <li key={f.fileType} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
                    {FILE_META[f.fileType]?.icon}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-800">{FILE_META[f.fileType]?.title || f.label}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {f.external
                        ? owned && f.host
                          ? `Hosted on ${f.host}`
                          : `${FILE_META[f.fileType]?.hint} · download link`
                        : `${FILE_META[f.fileType]?.hint} · ${formatBytes(f.sizeBytes)}`}
                    </p>
                  </div>
                  {owned ? (
                    <button
                      onClick={() => download(f.fileType)}
                      disabled={downloading === f.fileType}
                      className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {downloading === f.fileType ? <FaSpinner className="animate-spin" /> : f.external ? <FaExternalLinkAlt /> : <FaDownload />}{" "}
                      {f.external ? "Open" : "Download"}
                    </button>
                  ) : (
                    <FaLock className="text-slate-300" />
                  )}
                </li>
              ))}
            </ul>

            {!owned && (
              <div className="mt-6">
                {!authed || needGoogle ? (
                  <div className="text-center">
                    <p className="text-sm text-slate-600 mb-3 font-medium">
                      {app.isFree ? "Sign in with Google to get this app" : "Sign in with Google to buy this app"}
                    </p>
                    <div className="flex justify-center">
                      {signingIn ? (
                        <FaSpinner className="animate-spin text-emerald-500 text-2xl my-2" />
                      ) : (
                        <GoogleLogin
                          onSuccess={onGoogleSuccess}
                          onError={() => toast.error("Google sign-in was closed or failed")}
                          theme="outline"
                          size="large"
                          shape="pill"
                          text="continue_with"
                          width="280"
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={startCheckout}
                    disabled={paying || files.length === 0}
                    className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-bold rounded-xl shadow-md shadow-emerald-500/25 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {paying && <FaSpinner className="animate-spin" />}
                    {app.isFree ? "Get for free" : `Buy now · ${formatPrice(app.price, app.currency)}`}
                  </button>
                )}
                {!app.isFree && (
                  <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                    <FaShieldAlt /> Secure payment via Razorpay
                  </p>
                )}
              </div>
            )}

            {owned && <p className="mt-4 text-[11px] text-slate-400 text-center">Uploaded files get a fresh download link each time (valid 10 minutes).</p>}
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
