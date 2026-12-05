import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  AppWindow,
  Ban,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  ImagePlus,
  Loader2,
  Link2,
  Plus,
  Receipt,
  Search,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import DashboardLayout from "../DashboardLayout";
import { adminApplicationsApi } from "../../api/adminApiService";
import { formatBytes, formatPrice } from "../../api/applicationsApi";

const FILE_SLOTS = [
  { type: "SOURCE_ZIP", field: "sourceZip", label: "Source code", accept: ".zip", hint: ".zip" },
  { type: "APK", field: "apk", label: "APK", accept: ".apk", hint: ".apk" },
  { type: "AAB", field: "aab", label: "App Bundle", accept: ".aab", hint: ".aab" },
];

const EMPTY_FORM = {
  name: "",
  tagline: "",
  category: "",
  version: "",
  price: "",
  displayOrder: 0,
  isActive: true,
  description: "",
};

const unwrap = (res) => res?.data?.data ?? res?.data;
const isHttpUrl = (v) => {
  try {
    const u = new URL(String(v || "").trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};
const errMessage = (err, fallback) => {
  if (err?.response?.status === 413) return "Upload too large for the server. Check the server's upload size limit.";
  const d = err?.response?.data;
  if (Array.isArray(d?.validationErrors) && d.validationErrors.length) return d.validationErrors[0].message;
  return d?.message || err?.message || fallback;
};

function ApplicationFormModal({ app, onClose, onSaved }) {
  const isEdit = Boolean(app);
  const [form, setForm] = useState(() =>
    app
      ? {
          name: app.name || "",
          tagline: app.tagline || "",
          category: app.category || "",
          version: app.version || "",
          price: app.price ?? "",
          displayOrder: app.displayOrder ?? 0,
          isActive: Boolean(app.isActive),
          description: app.description || "",
        }
      : EMPTY_FORM
  );
  const [icon, setIcon] = useState(null);
  const [newShots, setNewShots] = useState([]);
  const [pastedShots, setPastedShots] = useState([]);
  const [shotUrl, setShotUrl] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [removeIcon, setRemoveIcon] = useState(false);
  const [fileMode, setFileMode] = useState(() =>
    Object.fromEntries((app?.files || []).map((f) => [f.fileType, f.external ? "link" : "upload"]))
  );
  const [fileUrls, setFileUrls] = useState({});
  const [links, setLinks] = useState(() => (app?.links || []).map((l) => ({ label: l.label, url: l.url, buyersOnly: Boolean(l.buyersOnly) })));
  const [removedShots, setRemovedShots] = useState([]);
  const [files, setFiles] = useState({});
  const [removedFiles, setRemovedFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  const existingShots = (app?.imageUrls || []).filter((u) => !removedShots.includes(u));
  const existingFiles = Object.fromEntries((app?.files || []).map((f) => [f.fileType, f]));

  const iconPreview = useMemo(
    () => (icon ? URL.createObjectURL(icon) : isHttpUrl(iconUrl) ? iconUrl.trim() : removeIcon ? null : app?.iconUrl),
    [icon, iconUrl, removeIcon, app]
  );

  const addShotUrl = () => {
    const urls = shotUrl.split(/[\s,]+/).map((u) => u.trim()).filter(Boolean);
    const bad = urls.filter((u) => !isHttpUrl(u));
    if (!urls.length) return;
    if (bad.length) return toast.error("Paste full image links starting with http:// or https://");
    setPastedShots((list) => [...list, ...urls.filter((u) => !list.includes(u))]);
    setShotUrl("");
  };
  const shotPreviews = useMemo(() => newShots.map((f) => URL.createObjectURL(f)), [newShots]);
  useEffect(() => () => shotPreviews.forEach(URL.revokeObjectURL), [shotPreviews]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Name is required");
    if (form.price === "" || Number(form.price) < 0) return toast.error("Enter a price (0 for free)");
    if (Number(form.price) > 0 && Number(form.price) < 1) return toast.error("Paid apps must cost at least ₹1");

    if (iconUrl.trim() && !isHttpUrl(iconUrl)) return toast.error("Icon URL must start with http:// or https://");
    for (const slot of FILE_SLOTS) {
      const u = (fileUrls[slot.type] || "").trim();
      if (fileMode[slot.type] === "link" && u && !isHttpUrl(u)) return toast.error(`${slot.label} link must start with http:// or https://`);
    }
    const cleanLinks = links.filter((l) => l.label.trim() || l.url.trim());
    for (const l of cleanLinks) {
      if (!l.label.trim()) return toast.error("Every link needs a label");
      if (!isHttpUrl(l.url)) return toast.error(`Link "${l.label}" must start with http:// or https://`);
    }

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v === null || v === undefined ? "" : String(v)));
    if (icon) fd.append("icon", icon);
    else if (iconUrl.trim()) fd.append("iconUrl", iconUrl.trim());
    else if (removeIcon) fd.append("removeIcon", "true");
    newShots.forEach((f) => fd.append("screenshots", f));
    pastedShots.forEach((u) => fd.append("addImageUrls", u));
    removedShots.forEach((u) => fd.append("removeImageUrls", u));
    const replaced = new Set();
    FILE_SLOTS.forEach((slot) => {
      const url = (fileUrls[slot.type] || "").trim();
      if (fileMode[slot.type] === "link" && url) {
        fd.append(`${slot.field}Url`, url);
        replaced.add(slot.type);
      } else if (fileMode[slot.type] !== "link" && files[slot.type]) {
        fd.append(slot.field, files[slot.type]);
        replaced.add(slot.type);
      }
    });
    removedFiles.filter((t) => !replaced.has(t)).forEach((t) => fd.append("removeFileTypes", t));
    fd.append("linksJson", JSON.stringify(cleanLinks.map((l) => ({ label: l.label.trim(), url: l.url.trim(), buyersOnly: l.buyersOnly }))));

    setSaving(true);
    setProgress(0);
    const onProgress = (evt) => evt.total && setProgress(Math.round((evt.loaded / evt.total) * 100));
    try {
      const res = isEdit ? await adminApplicationsApi.update(app.id, fd, onProgress) : await adminApplicationsApi.create(fd, onProgress);
      toast.success(isEdit ? "Application updated" : "Application created");
      onSaved(unwrap(res));
    } catch (err) {
      toast.error(errMessage(err, "Saving failed"));
    } finally {
      setSaving(false);
    }
  };

  const input = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400";
  const label = "block text-xs font-bold text-slate-600 mb-1.5";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4">
      <form onSubmit={submit} className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-lg font-black text-slate-800">{isEdit ? `Edit ${app.name}` : "Add application"}</h2>
          <button type="button" onClick={onClose} disabled={saving} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Basics */}
          <div className="grid md:grid-cols-[96px_1fr] gap-5">
            <div>
              <label className="cursor-pointer group block">
                <span className={label}>Icon</span>
                <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-200 group-hover:border-emerald-400 flex items-center justify-center overflow-hidden bg-slate-50">
                  {iconPreview ? <img src={iconPreview} alt="" className="w-full h-full object-cover" /> : <ImagePlus className="text-slate-300" />}
                </div>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setIcon(f);
                    if (f) setIconUrl("");
                    e.target.value = "";
                  }}
                />
              </label>
              <input
                className="mt-2 w-24 px-2 py-1 rounded-lg border border-slate-200 text-[10px] focus:outline-none focus:border-emerald-400"
                placeholder="or paste URL"
                value={iconUrl}
                onChange={(e) => {
                  setIconUrl(e.target.value);
                  if (e.target.value) setIcon(null);
                }}
              />
              {(iconPreview || icon) && (
                <button
                  type="button"
                  onClick={() => {
                    setIcon(null);
                    setIconUrl("");
                    setRemoveIcon(true);
                  }}
                  className="mt-1 text-[10px] font-semibold text-rose-500 hover:underline"
                >
                  Remove icon
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={label}>Name *</label>
                <input className={input} value={form.name} onChange={set("name")} maxLength={150} required />
              </div>
              <div className="sm:col-span-2">
                <label className={label}>Tagline</label>
                <input className={input} value={form.tagline} onChange={set("tagline")} maxLength={300} placeholder="One-line summary shown on the card" />
              </div>
              <div>
                <label className={label}>Price (₹) *</label>
                <input className={input} type="number" min="0" step="0.01" value={form.price} onChange={set("price")} placeholder="0 = free" required />
              </div>
              <div>
                <label className={label}>Category</label>
                <input className={input} value={form.category} onChange={set("category")} maxLength={80} placeholder="e.g. Productivity" />
              </div>
              <div>
                <label className={label}>Version</label>
                <input className={input} value={form.version} onChange={set("version")} maxLength={40} placeholder="1.0.0" />
              </div>
              <div>
                <label className={label}>Display order</label>
                <input className={input} type="number" value={form.displayOrder} onChange={set("displayOrder")} />
              </div>
            </div>
          </div>

          <div>
            <label className={label}>Description &amp; how to use</label>
            <textarea
              className={`${input} min-h-[180px] font-mono text-[13px]`}
              value={form.description}
              onChange={set("description")}
              placeholder={"What the app does, requirements, and step-by-step setup:\n1. Unzip the source code\n2. Open in Android Studio\n3. ..."}
            />
            <p className="text-[11px] text-slate-400 mt-1">Line breaks are kept on the public page.</p>
          </div>

          {/* Screenshots */}
          <div>
            <span className={label}>Screenshots / images</span>
            <div className="flex flex-wrap gap-3">
              {existingShots.map((url) => (
                <div key={url} className="relative w-24 h-40 rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => setRemovedShots((r) => [...r, url])} className="absolute top-1 right-1 p-1 rounded-full bg-white/90 text-rose-600 shadow">
                    <X size={12} />
                  </button>
                </div>
              ))}
              {shotPreviews.map((src, i) => (
                <div key={src} className="relative w-24 h-40 rounded-xl overflow-hidden border-2 border-emerald-300 bg-slate-50">
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => setNewShots((s) => s.filter((_, j) => j !== i))} className="absolute top-1 right-1 p-1 rounded-full bg-white/90 text-rose-600 shadow">
                    <X size={12} />
                  </button>
                </div>
              ))}
              {pastedShots.map((url) => (
                <div key={url} className="relative w-24 h-40 rounded-xl overflow-hidden border-2 border-sky-300 bg-slate-50">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-sky-600 text-white text-[9px] font-bold">URL</span>
                  <button type="button" onClick={() => setPastedShots((s) => s.filter((u) => u !== url))} className="absolute top-1 right-1 p-1 rounded-full bg-white/90 text-rose-600 shadow">
                    <X size={12} />
                  </button>
                </div>
              ))}
              <label className="w-24 h-40 rounded-xl border-2 border-dashed border-slate-200 hover:border-emerald-400 flex flex-col items-center justify-center text-slate-400 text-[11px] font-semibold cursor-pointer">
                <ImagePlus size={20} />
                Add
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    // Copy the FileList before clearing the input: React runs the state updater later,
                    // and clearing the input empties the live FileList (this is why screenshots were lost).
                    const picked = Array.from(e.target.files || []);
                    e.target.value = "";
                    if (picked.length) setNewShots((s) => [...s, ...picked]);
                  }}
                />
              </label>
            </div>
          </div>

          <div className="-mt-3 flex gap-2">
            <input
              className={input}
              placeholder="Paste image URL(s) — separate several with spaces or commas"
              value={shotUrl}
              onChange={(e) => setShotUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addShotUrl();
                }
              }}
            />
            <button type="button" onClick={addShotUrl} className="px-4 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:border-emerald-400 hover:text-emerald-600 whitespace-nowrap">
              Add URL
            </button>
          </div>

          {/* Deliverables */}
          <div>
            <span className={label}>Paid files (only buyers can download) — upload, or paste a link for large files (Google Drive, GitHub release…)</span>
            <div className="grid sm:grid-cols-3 gap-3">
              {FILE_SLOTS.map((slot) => {
                const mode = fileMode[slot.type] || "upload";
                const picked = mode === "upload" ? files[slot.type] : null;
                const pastedUrl = mode === "link" ? (fileUrls[slot.type] || "").trim() : "";
                const existing = existingFiles[slot.type] && !removedFiles.includes(slot.type) ? existingFiles[slot.type] : null;
                return (
                  <div key={slot.type} className="rounded-xl border border-slate-200 p-3 bg-slate-50/60">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                      {slot.type === "SOURCE_ZIP" ? <FileArchive size={16} /> : <Smartphone size={16} />}
                      {slot.label}
                    </div>
                    <div className="mt-2 inline-flex p-0.5 rounded-lg bg-white border border-slate-200 text-[10px] font-bold">
                      {["upload", "link"].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFileMode((x) => ({ ...x, [slot.type]: m }))}
                          className={`px-2 py-0.5 rounded-md ${mode === m ? "bg-emerald-500 text-white" : "text-slate-500"}`}
                        >
                          {m === "upload" ? "Upload" : "Paste URL"}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500 truncate min-h-[16px]" title={existing?.originalFileName}>
                      {picked
                        ? `${picked.name} · ${formatBytes(picked.size)} (new)`
                        : pastedUrl
                        ? "New link will be saved"
                        : existing
                        ? existing.external
                          ? `Link · ${existing.host || existing.originalFileName}`
                          : `${existing.originalFileName} · ${formatBytes(existing.sizeBytes)}`
                        : "Not added"}
                    </p>
                    {mode === "link" ? (
                      <div className="mt-2 flex gap-2">
                        <input
                          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] focus:outline-none focus:border-emerald-400"
                          placeholder="https://drive.google.com/…"
                          value={fileUrls[slot.type] || ""}
                          onChange={(e) => setFileUrls((x) => ({ ...x, [slot.type]: e.target.value }))}
                        />
                        {existing && (
                          <button
                            type="button"
                            title="Remove"
                            onClick={() => {
                              setFileUrls((x) => ({ ...x, [slot.type]: "" }));
                              setRemovedFiles((r) => [...r, slot.type]);
                            }}
                            className="px-2 rounded-lg bg-white border border-slate-200 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ) : (
                    <div className="mt-2 flex gap-2">
                      <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-xs font-semibold text-slate-600 cursor-pointer">
                        <Upload size={12} /> {picked || existing ? "Replace" : "Upload"}
                        <input
                          type="file"
                          accept={slot.accept}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files[0];
                            if (f && !f.name.toLowerCase().endsWith(slot.hint)) {
                              toast.error(`${slot.label} must be a ${slot.hint} file`);
                            } else if (f) {
                              setFiles((x) => ({ ...x, [slot.type]: f }));
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {(picked || existing) && (
                        <button
                          type="button"
                          title="Remove"
                          onClick={() => {
                            setFiles((x) => ({ ...x, [slot.type]: undefined }));
                            if (existing) setRemovedFiles((r) => [...r, slot.type]);
                          }}
                          className="px-2 rounded-lg bg-white border border-slate-200 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className={label + " !mb-0"}>Links (demo video, Play Store, docs, GitHub…)</span>
              <button
                type="button"
                onClick={() => setLinks((l) => [...l, { label: "", url: "", buyersOnly: false }])}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
              >
                <Plus size={13} /> Add link
              </button>
            </div>
            {links.length === 0 ? (
              <p className="text-[11px] text-slate-400">No links yet. Public links show to everyone; “Buyers only” links appear after purchase.</p>
            ) : (
              <div className="space-y-2">
                {links.map((l, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      className={`${input} col-span-4`}
                      placeholder="Label, e.g. Demo video"
                      maxLength={100}
                      value={l.label}
                      onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))}
                    />
                    <input
                      className={`${input} col-span-5`}
                      placeholder="https://"
                      value={l.url}
                      onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))}
                    />
                    <label className="col-span-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        className="accent-emerald-600"
                        checked={l.buyersOnly}
                        onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, buyersOnly: e.target.checked } : y)))}
                      />
                      Buyers only
                    </label>
                    <button
                      type="button"
                      onClick={() => setLinks((x) => x.filter((_, j) => j !== i))}
                      className="col-span-1 h-9 flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50"
                      title="Remove link"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={form.isActive} onChange={set("isActive")} className="accent-emerald-600 w-4 h-4" />
            Published (visible on the Applications page)
          </label>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center gap-4">
          {saving && (
            <div className="flex-1">
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{progress < 100 ? `Uploading… ${progress}%` : "Processing on server…"}</p>
            </div>
          )}
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2">
              {saving && <Loader2 size={16} className="animate-spin" />}
              {isEdit ? "Save changes" : "Create application"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

const STATUS_STYLE = {
  PAID: "bg-emerald-50 text-emerald-700",
  PENDING: "bg-amber-50 text-amber-700",
  FAILED: "bg-rose-50 text-rose-700",
  REVOKED: "bg-slate-100 text-slate-600",
};

export default function AdminApplications() {
  const [tab, setTab] = useState("apps");
  const [apps, setApps] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(undefined); // undefined = closed, null = new, object = edit
  const [busyId, setBusyId] = useState(null);

  const loadApps = async () => {
    try {
      const res = await adminApplicationsApi.getAll();
      setApps(unwrap(res) || []);
    } catch (err) {
      toast.error(errMessage(err, "Couldn't load applications"));
    }
  };

  const loadPurchases = async () => {
    try {
      const res = await adminApplicationsApi.getPurchases();
      setPurchases(unwrap(res) || []);
    } catch (err) {
      toast.error(errMessage(err, "Couldn't load purchases"));
    }
  };

  useEffect(() => {
    Promise.all([loadApps(), loadPurchases()]).finally(() => setLoading(false));
  }, []);

  const toggle = async (app) => {
    setBusyId(app.id);
    try {
      const res = await adminApplicationsApi.toggle(app.id);
      const updated = unwrap(res);
      setApps((list) => list.map((a) => (a.id === app.id ? updated : a)));
      toast.success(updated.isActive ? "Published" : "Hidden from the website");
    } catch (err) {
      toast.error(errMessage(err, "Couldn't update"));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (app) => {
    if (!window.confirm(`Delete "${app.name}" and all its uploaded files? This cannot be undone.`)) return;
    setBusyId(app.id);
    try {
      await adminApplicationsApi.delete(app.id);
      setApps((list) => list.filter((a) => a.id !== app.id));
      toast.success("Application deleted");
    } catch (err) {
      toast.error(errMessage(err, "Couldn't delete"));
    } finally {
      setBusyId(null);
    }
  };

  const downloadFile = async (app, fileType) => {
    try {
      const link = unwrap(await adminApplicationsApi.downloadLink(app.id, fileType));
      window.open(link.url, "_blank", "noopener");
    } catch (err) {
      toast.error(errMessage(err, "Couldn't get download link"));
    }
  };

  const revoke = async (p) => {
    if (!window.confirm(`Revoke ${p.userEmail}'s access to "${p.appName}"? Use this after a refund.`)) return;
    try {
      const updated = unwrap(await adminApplicationsApi.revokePurchase(p.id));
      setPurchases((list) => list.map((x) => (x.id === p.id ? updated : x)));
      toast.success("Access revoked");
    } catch (err) {
      toast.error(errMessage(err, "Couldn't revoke"));
    }
  };

  const term = search.trim().toLowerCase();
  const visibleApps = apps.filter((a) => !term || `${a.name} ${a.category || ""}`.toLowerCase().includes(term));
  const visiblePurchases = purchases.filter(
    (p) => !term || `${p.appName} ${p.userEmail} ${p.userFullName || ""} ${p.razorpayPaymentId || ""} ${p.razorpayOrderId || ""}`.toLowerCase().includes(term)
  );
  const paid = purchases.filter((p) => p.status === "PAID");
  const revenue = paid.reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);

  return (
    <DashboardLayout pageTitle="Applications">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">Applications store</h1>
          <p className="text-sm text-slate-500 mt-1">Upload source code, APK and AAB files, set the price, and track who bought what.</p>
        </div>
        <button onClick={() => setEditing(null)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold shadow-md shadow-emerald-500/20">
          <Plus size={16} /> Add application
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Applications", value: apps.length },
          { label: "Published", value: apps.filter((a) => a.isActive).length },
          { label: "Paid purchases", value: paid.length },
          { label: "Revenue", value: formatPrice(revenue) === "Free" ? "₹0" : formatPrice(revenue) },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-2xl border border-slate-200/70 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{s.label}</p>
            <p className="text-2xl font-black text-slate-800 mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-4">
        <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl">
          {[
            { id: "apps", label: "Applications", icon: <AppWindow size={14} /> },
            { id: "purchases", label: "Purchases", icon: <Receipt size={14} /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${tab === t.id ? "bg-emerald-500 text-white" : "text-slate-500 hover:text-emerald-600"}`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === "apps" ? "Search applications" : "Search by app, email or payment ID"}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center text-emerald-500">
          <Loader2 className="animate-spin" />
        </div>
      ) : tab === "apps" ? (
        visibleApps.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-200 py-16 text-center text-slate-500 text-sm">
            {apps.length === 0 ? "No applications yet. Click “Add application” to upload your first one." : "No applications match your search."}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleApps.map((app) => (
              <div key={app.id} className={`bg-white rounded-2xl border p-5 flex flex-col ${app.isActive ? "border-slate-200/70" : "border-dashed border-slate-300 opacity-80"}`}>
                <div className="flex items-start gap-3">
                  {app.iconUrl ? (
                    <img src={app.iconUrl} alt="" className="w-12 h-12 rounded-xl object-cover border border-slate-100" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center font-black">{app.name?.charAt(0)}</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-800 truncate">{app.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatPrice(app.price, app.currency)} · {app.purchaseCount ?? 0} sold
                    </p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${app.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                    {app.isActive ? "LIVE" : "HIDDEN"}
                  </span>
                </div>
                {app.tagline && <p className="text-sm text-slate-600 mt-3 line-clamp-2">{app.tagline}</p>}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {FILE_SLOTS.map((slot) => {
                    const f = (app.files || []).find((x) => x.fileType === slot.type);
                    return f ? (
                      <button
                        key={slot.type}
                        onClick={() => downloadFile(app, slot.type)}
                        title={`${f.originalFileName} · download to check`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold hover:bg-emerald-100"
                      >
                        {f.external ? <ExternalLink size={11} /> : <Download size={11} />} {slot.label} · {f.external ? f.host || "link" : formatBytes(f.sizeBytes)}
                      </button>
                    ) : (
                      <span key={slot.type} className="px-2 py-1 rounded-md bg-slate-50 text-slate-400 text-[11px] font-semibold">
                        No {slot.label}
                      </span>
                    );
                  })}
                  <span className="px-2 py-1 rounded-md bg-slate-50 text-slate-500 text-[11px] font-semibold">{(app.imageUrls || []).length} images</span>
                  {(app.links || []).length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-50 text-slate-500 text-[11px] font-semibold">
                      <Link2 size={11} /> {app.links.length} links
                    </span>
                  )}
                </div>

                <div className="mt-auto pt-4 flex gap-2">
                  <button onClick={() => setEditing(app)} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:border-emerald-400 hover:text-emerald-600">
                    <Edit3 size={13} /> Edit
                  </button>
                  <button onClick={() => toggle(app)} disabled={busyId === app.id} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:border-emerald-400 hover:text-emerald-600">
                    {app.isActive ? <EyeOff size={13} /> : <Eye size={13} />} {app.isActive ? "Hide" : "Publish"}
                  </button>
                  <a href={`/applications/${app.slug}`} target="_blank" rel="noreferrer" className="px-3 inline-flex items-center rounded-lg border border-slate-200 text-slate-500 hover:text-emerald-600" title="View on site">
                    <Eye size={13} />
                  </a>
                  <button onClick={() => remove(app)} disabled={busyId === app.id} className="px-3 rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50" title="Delete">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/70 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="px-5 py-3">Buyer</th>
                <th className="px-5 py-3">Application</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Razorpay</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {visiblePurchases.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                    No purchases yet.
                  </td>
                </tr>
              )}
              {visiblePurchases.map((p) => (
                <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-700">{p.userFullName || "—"}</p>
                    <p className="text-xs text-slate-400">{p.userEmail}</p>
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-700">{p.appName}</td>
                  <td className="px-5 py-3 font-bold text-slate-800">{formatPrice(p.amountPaid, p.currency)}</td>
                  <td className="px-5 py-3">
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${STATUS_STYLE[p.status] || ""}`}>{p.status}</span>
                  </td>
                  <td className="px-5 py-3 font-mono text-[11px] text-slate-500">
                    {p.razorpayPaymentId && <div>{p.razorpayPaymentId}</div>}
                    {p.razorpayOrderId && <div className="text-slate-400">{p.razorpayOrderId}</div>}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{new Date(p.paidAt || p.createdAt).toLocaleString()}</td>
                  <td className="px-5 py-3 text-right">
                    {p.status === "PAID" && (
                      <button onClick={() => revoke(p)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50" title="Revoke access">
                        <Ban size={12} /> Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing !== undefined && (
        <ApplicationFormModal
          app={editing}
          onClose={() => setEditing(undefined)}
          onSaved={(saved) => {
            setApps((list) => (list.some((a) => a.id === saved.id) ? list.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...list]));
            setEditing(undefined);
          }}
        />
      )}
    </DashboardLayout>
  );
}
