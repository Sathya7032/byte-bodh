import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FaAndroid, FaCheckCircle, FaFileArchive, FaSearch, FaBoxOpen, FaMobileAlt } from "react-icons/fa";
import Header from "../components/Header";
import Footer from "../components/Footer";
import useSEO from "../hooks/useSEO";
import { applicationsApi, formatPrice } from "../api/applicationsApi";

const FILE_BADGES = {
  SOURCE_ZIP: { label: "Source code", icon: <FaFileArchive /> },
  APK: { label: "APK", icon: <FaAndroid /> },
  AAB: { label: "AAB", icon: <FaAndroid /> },
};

const unwrap = (res) => (Array.isArray(res?.data) ? res.data : res?.data?.data || []);

function AppCard({ app }) {
  const cover = app.imageUrls?.[0];
  return (
    <Link
      to={`/applications/${app.slug}`}
      className="group flex flex-col bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-xl hover:shadow-emerald-500/10 hover:-translate-y-1 transition-all duration-300"
    >
      <div className="relative aspect-[16/10] bg-gradient-to-br from-emerald-50 to-teal-50 overflow-hidden">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-emerald-300">
            <FaMobileAlt className="text-6xl" />
          </div>
        )}
        {app.purchased && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold shadow">
            <FaCheckCircle /> Owned
          </span>
        )}
        <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-white/95 backdrop-blur text-sm font-black text-slate-900 shadow">
          {formatPrice(app.price, app.currency)}
        </span>
      </div>

      <div className="flex-1 flex flex-col p-5">
        <div className="flex items-start gap-3">
          {app.iconUrl ? (
            <img src={app.iconUrl} alt="" className="w-11 h-11 rounded-xl object-cover border border-slate-100 flex-shrink-0" />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center font-black flex-shrink-0">
              {app.name?.charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 leading-snug group-hover:text-emerald-600 transition-colors truncate">{app.name}</h3>
            <p className="text-xs text-slate-500 font-medium">
              {[app.category, app.version && `v${app.version}`].filter(Boolean).join(" · ") || "Application"}
            </p>
          </div>
        </div>

        {app.tagline && <p className="mt-3 text-sm text-slate-600 line-clamp-2">{app.tagline}</p>}

        <div className="mt-auto pt-4 flex flex-wrap gap-1.5">
          {(app.files || []).map((f) => (
            <span key={f.fileType} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
              {FILE_BADGES[f.fileType]?.icon} {FILE_BADGES[f.fileType]?.label || f.fileType}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

export default function Applications() {
  useSEO({
    title: "Applications | ByteBodh - Ready-made Apps & Source Code",
    description: "Buy ready-made Android applications with full source code, APK and AAB files. Instant download after secure payment.",
    keywords: "android app source code, buy apk, aab file, ready made app, bytebodh applications",
  });

  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [ownedOnly, setOwnedOnly] = useState(false);

  useEffect(() => {
    let alive = true;
    applicationsApi
      .list()
      .then((res) => alive && setApps(unwrap(res)))
      .catch(() => alive && setError("Couldn't load applications. Please try again."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set(apps.map((a) => a.category).filter(Boolean)))],
    [apps]
  );
  const hasOwned = apps.some((a) => a.purchased);

  const visible = apps.filter((a) => {
    const term = search.trim().toLowerCase();
    if (term && !`${a.name} ${a.tagline || ""} ${a.category || ""}`.toLowerCase().includes(term)) return false;
    if (category !== "ALL" && a.category !== category) return false;
    if (ownedOnly && !a.purchased) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header />

      <section className="pt-36 pb-14 bg-gradient-to-b from-emerald-50/70 via-white to-slate-50">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold uppercase tracking-wider">
            Applications
          </span>
          <h1 className="mt-4 text-4xl md:text-5xl font-black text-slate-900 tracking-tight">
            Ready-made apps, <span className="bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">yours to ship</span>
          </h1>
          <p className="mt-4 max-w-2xl mx-auto text-slate-600">
            Full source code, APK and AAB bundles with setup instructions. Pay once, download instantly.
          </p>

          <div className="mt-8 max-w-2xl mx-auto flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search applications"
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400"
              />
            </div>
            {categories.length > 2 && (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c === "ALL" ? "All categories" : c}
                  </option>
                ))}
              </select>
            )}
          </div>
          {hasOwned && (
            <label className="mt-4 inline-flex items-center gap-2 text-sm text-slate-600 font-medium cursor-pointer">
              <input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} className="accent-emerald-600" />
              Show only apps I own
            </label>
          )}
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 pb-20">
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-80 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <p className="text-center text-rose-600 font-medium py-16">{error}</p>
        ) : visible.length === 0 ? (
          <div className="text-center py-20">
            <FaBoxOpen className="mx-auto text-5xl text-slate-300" />
            <p className="mt-4 text-slate-500 font-medium">
              {apps.length === 0 ? "New applications are coming soon." : "No applications match your search."}
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visible.map((app) => (
              <AppCard key={app.id} app={app} />
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
