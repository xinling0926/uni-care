"use client";
import { useState, useEffect, useRef } from "react";
import { Loader2, Camera, Plus, Trash2, ArrowLeft, Settings2, ChevronDown, ChevronUp } from "lucide-react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";
import { format } from "date-fns";

interface TherapyCourse { id: string; name: string; notes: string | null; start_date: string | null; end_date: string | null; }
interface MedPhoto { id: string; photo_url: string; created_at: string; }
interface Medication { id: string; name: string; dosage_desc: string | null; schedule_times: string[]; notes: string | null; therapy_course_id: string | null; photos: MedPhoto[]; }
interface MedLog { id: string; medication_id: string; scheduled_at: string; confirmed_at: string | null; status: string; }
interface WoundRecord { id: string; date: string; care_type: string; wound_location?: string; notes?: string; photo_url?: string; recorded_at: string; therapy_course_id: string | null; }

const CARE_TYPE_LABELS: Record<string, string> = { dressing_change: "換藥", observation: "觀察記錄" };
const STATIC_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/api\/v1\/?$/, "");
const COURSE_COLORS = [
  "rgba(45,75,126,0.75)", "rgba(10,186,181,0.75)", "rgba(232,115,90,0.75)",
  "rgba(139,92,246,0.75)", "rgba(236,72,153,0.75)",
];
const MAX_CHIPS = 4;

export default function CarePage() {
  const router = useRouter();
  const { patientId } = useAuthStore();
  const today = format(new Date(), "yyyy-MM-dd");

  const [tab, setTab] = useState<"medication" | "wound">("medication");
  const [activeFilter, setActiveFilter] = useState<string | "unclassified" | null>(null);
  const [chipsExpanded, setChipsExpanded] = useState(false);

  // Therapy courses
  const [courses, setCourses] = useState<TherapyCourse[]>([]);
  const [showManageCourses, setShowManageCourses] = useState(false);
  const [newCourseName, setNewCourseName] = useState("");
  const [newCourseNotes, setNewCourseNotes] = useState("");
  const [savingCourse, setSavingCourse] = useState(false);

  // Medication
  const [meds, setMeds] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedLog[]>([]);
  const [showAddMed, setShowAddMed] = useState(false);
  const [showAddLog, setShowAddLog] = useState(false);
  const [checkedMedIds, setCheckedMedIds] = useState<Set<string>>(new Set());
  const [confirmingMeds, setConfirmingMeds] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [savingMed, setSavingMed] = useState(false);
  const [medForm, setMedForm] = useState({ name: "", dosage_quantity: "", dosage_unit: "顆", notes: "" });
  const [medScheduleTimes, setMedScheduleTimes] = useState<string[]>([]);
  const [medTimeInput, setMedTimeInput] = useState("08:00");
  const [medCourseId, setMedCourseId] = useState<string>("");

  // Medication photos
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [uploadingPhotoForMed, setUploadingPhotoForMed] = useState<string | null>(null);
  const medPhotoRef = useRef<HTMLInputElement>(null);
  const targetMedIdRef = useRef<string | null>(null);

  // Wound
  const [woundRecords, setWoundRecords] = useState<WoundRecord[]>([]);
  const [loadingWound, setLoadingWound] = useState(false);
  const [showAddWound, setShowAddWound] = useState(false);
  const [savingWound, setSavingWound] = useState(false);
  const [woundForm, setWoundForm] = useState({ date: today, care_type: "dressing_change", wound_location: "", notes: "" });
  const [woundCourseId, setWoundCourseId] = useState<string>("");
  const [woundPhotoPreview, setWoundPhotoPreview] = useState<string | null>(null);
  const woundFileRef = useRef<HTMLInputElement>(null);
  const woundPhotoRef = useRef<File | null>(null);

  useEffect(() => {
    if (!patientId) return;
    api.get(`/patients/${patientId}/therapy-courses`).then(r => {
      const list = r.data as TherapyCourse[];
      setCourses(list);
      if (list.length > 0) setActiveFilter(list[0].id);
    });
    api.get(`/patients/${patientId}/medications`).then(r => setMeds(r.data));
    api.get(`/patients/${patientId}/medication-logs`, { params: { log_date: today } }).then(r => setLogs(r.data));
  }, [patientId]);

  useEffect(() => {
    if (!patientId || tab !== "wound") return;
    setLoadingWound(true);
    api.get(`/patients/${patientId}/wound-records`)
      .then(r => setWoundRecords(r.data))
      .finally(() => setLoadingWound(false));
  }, [patientId, tab]);

  function courseColor(id: string | null) {
    if (!id) return "#9CA3AF";
    const idx = courses.findIndex(c => c.id === id);
    return COURSE_COLORS[idx % COURSE_COLORS.length];
  }
  function courseName(id: string | null) {
    return courses.find(c => c.id === id)?.name ?? "";
  }
  function toggleFilter(val: string | "unclassified") {
    setActiveFilter(prev => prev === val ? null : val);
  }

  // Therapy course actions
  async function addCourse() {
    if (!patientId || !newCourseName.trim()) return;
    setSavingCourse(true);
    try {
      const { data } = await api.post(`/patients/${patientId}/therapy-courses`, {
        name: newCourseName.trim(),
        notes: newCourseNotes.trim() || null,
      });
      setCourses(c => [data, ...c]);
      setNewCourseName("");
      setNewCourseNotes("");
    } finally { setSavingCourse(false); }
  }

  async function deleteCourse(id: string) {
    await api.delete(`/therapy-courses/${id}`);
    setCourses(c => c.filter(x => x.id !== id));
    if (activeFilter === id) setActiveFilter(null);
  }

  async function startCourse(id: string) {
    const { data } = await api.patch(`/therapy-courses/${id}`, { start_date: today });
    setCourses(c => c.map(x => x.id === id ? data : x));
  }

  async function endCourse(id: string) {
    const { data } = await api.patch(`/therapy-courses/${id}`, { end_date: today });
    setCourses(c => c.map(x => x.id === id ? data : x));
  }

  // Active meds for the add-log modal (same filter as dashboard)
  const activeMedsForModal = meds.filter(med => {
    if (!med.therapy_course_id) return true;
    const course = courses.find(c => c.id === med.therapy_course_id);
    if (!course || !course.start_date) return true;
    return course.start_date <= today && (!course.end_date || course.end_date >= today);
  });

  // Group confirmed logs into sessions (within 5-min windows), newest first
  const logGroups = (() => {
    const confirmed = logs.filter(l => l.status === "confirmed" && l.confirmed_at);
    if (confirmed.length === 0) return [];
    const sorted = [...confirmed].sort((a, b) =>
      new Date(b.confirmed_at!).getTime() - new Date(a.confirmed_at!).getTime()
    );
    const groups: Array<{ key: string; baseTime: Date; logs: typeof sorted }> = [];
    for (const log of sorted) {
      const t = new Date(log.confirmed_at!);
      const last = groups[groups.length - 1];
      if (last && Math.abs(t.getTime() - last.baseTime.getTime()) < 5 * 60 * 1000) {
        last.logs.push(log);
      } else {
        groups.push({ key: log.id, baseTime: t, logs: [log] });
      }
    }
    return groups;
  })();

  // Medication actions
  function openAddLogModal() {
    setCheckedMedIds(new Set(activeMedsForModal.map(m => m.id)));
    setShowAddLog(true);
  }

  async function handleConfirmMeds() {
    if (!patientId || checkedMedIds.size === 0) return;
    setConfirmingMeds(true);
    try {
      await Promise.all(Array.from(checkedMedIds).map(id => api.post(`/medications/${id}/quick-confirm`)));
      const { data } = await api.get(`/patients/${patientId}/medication-logs`, { params: { log_date: today } });
      setLogs(data);
      setShowAddLog(false);
    } finally {
      setConfirmingMeds(false);
    }
  }

  function toggleMedChip(label: string) {
    setMedScheduleTimes(prev =>
      prev.includes(label) ? prev.filter(t => t !== label) : [...prev, label]
    );
  }

  function addMedCustomTime() {
    if (medTimeInput && !medScheduleTimes.includes(medTimeInput)) {
      setMedScheduleTimes(prev => [...prev, medTimeInput]);
    }
  }

  function appendMedNote(text: string) {
    setMedForm(f => ({ ...f, notes: f.notes ? `${f.notes}、${text}` : text }));
  }

  async function addMed() {
    if (!patientId) return;
    setSavingMed(true);
    try {
      const dosage_desc = medForm.dosage_quantity.trim()
        ? `${medForm.dosage_quantity} ${medForm.dosage_unit}`
        : null;
      const { data } = await api.post(`/patients/${patientId}/medications`, {
        name: medForm.name,
        dosage_desc,
        schedule_times: medScheduleTimes,
        notes: medForm.notes.trim() || null,
        stock_count: 0,
        doses_per_day: medScheduleTimes.length || 1,
        therapy_course_id: medCourseId || null,
      });
      setMeds(m => [...m, data]);
      setShowAddMed(false);
      setMedForm({ name: "", dosage_quantity: "", dosage_unit: "顆", notes: "" });
      setMedScheduleTimes([]);
      setMedTimeInput("08:00");
      setMedCourseId("");
    } finally { setSavingMed(false); }
  }

  // Medication photo actions
  function openMedPhotoForMed(medId: string) {
    targetMedIdRef.current = medId;
    medPhotoRef.current?.click();
  }

  async function handleMedPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const medId = targetMedIdRef.current;
    if (!file || !medId) return;
    setUploadingPhotoForMed(medId);
    try {
      const form = new FormData();
      form.append("image", file);
      const { data: up } = await api.post("/upload/photo", form, { headers: { "Content-Type": "multipart/form-data" } });
      const { data: photo } = await api.post(`/medications/${medId}/photos`, { photo_url: up.url });
      setMeds(m => m.map(med =>
        med.id === medId ? { ...med, photos: [...med.photos, photo] } : med
      ));
    } finally {
      setUploadingPhotoForMed(null);
      targetMedIdRef.current = null;
      if (medPhotoRef.current) medPhotoRef.current.value = "";
    }
  }

  async function deleteMedPhoto(medId: string, photoId: string) {
    await api.delete(`/medication-photos/${photoId}`);
    setMeds(m => m.map(med =>
      med.id === medId ? { ...med, photos: med.photos.filter(p => p.id !== photoId) } : med
    ));
  }

  // Wound actions
  function handleWoundPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    woundPhotoRef.current = file;
    setWoundPhotoPreview(URL.createObjectURL(file));
  }

  async function addWoundRecord() {
    if (!patientId) return;
    setSavingWound(true);
    try {
      let photoUrl: string | undefined;
      if (woundPhotoRef.current) {
        const form = new FormData();
        form.append("image", woundPhotoRef.current);
        const { data: up } = await api.post("/upload/photo", form, { headers: { "Content-Type": "multipart/form-data" } });
        photoUrl = up.url;
      }
      const { data } = await api.post(`/patients/${patientId}/wound-records`, {
        ...woundForm,
        wound_location: woundForm.wound_location || null,
        notes: woundForm.notes || null,
        photo_url: photoUrl ?? null,
        therapy_course_id: woundCourseId || null,
      });
      setWoundRecords(r => [data, ...r]);
      setShowAddWound(false);
      setWoundForm({ date: today, care_type: "dressing_change", wound_location: "", notes: "" });
      setWoundCourseId("");
      woundPhotoRef.current = null;
      setWoundPhotoPreview(null);
    } finally { setSavingWound(false); }
  }

  async function deleteWoundRecord(id: string) {
    await api.delete(`/wound-records/${id}`);
    setWoundRecords(r => r.filter(x => x.id !== id));
  }

  // Filtered data
  const filteredMeds = activeFilter === "unclassified"
    ? meds.filter(m => !m.therapy_course_id)
    : activeFilter
    ? meds.filter(m => m.therapy_course_id === activeFilter)
    : meds;

  const filteredWounds = activeFilter === "unclassified"
    ? woundRecords.filter(r => !r.therapy_course_id)
    : activeFilter
    ? woundRecords.filter(r => r.therapy_course_id === activeFilter)
    : woundRecords;

  const emptyMedMsg = activeFilter === "unclassified" ? "尚無不分類藥物" : activeFilter ? "此療程尚無藥物" : "尚未新增藥物";
  const emptyWoundMsg = activeFilter === "unclassified" ? "尚無不分類紀錄" : activeFilter ? "此療程尚無護理紀錄" : "尚無護理紀錄";

  const visibleCourses = chipsExpanded ? courses : courses.slice(0, MAX_CHIPS);
  const hasMoreCourses = courses.length > MAX_CHIPS;
  const anyModal = showAddMed || showAddWound || showManageCourses || showAddLog;

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center gap-3 relative z-10">
          <button onClick={() => router.back()} className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
            <ArrowLeft size={18} className="text-white" />
          </button>
          <h1 className="text-2xl font-bold text-white">照顧護理</h1>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex justify-start gap-2 px-5 -mt-5 relative z-10 mb-3">
        {(["medication", "wound"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className="px-5 py-2 rounded-full text-sm font-semibold transition-all"
            style={tab === t
              ? { background: "rgba(232,115,90,0.8)", color: "#fff" }
              : { background: "rgba(255,255,255,0.8)", color: "#6B7280" }}>
            {t === "medication" ? "服藥管理" : "傷口護理"}
          </button>
        ))}
      </div>

      {/* Therapy filter chips */}
      <div className="px-5 pb-3">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowManageCourses(true)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold flex-shrink-0 flex items-center gap-1 transition-all"
            style={{ background: "rgba(255,255,255,0.8)", color: "#9CA3AF", border: "1px dashed #D1D5DB" }}>
            <Settings2 size={12} /> 管理療程
          </button>

          {visibleCourses.map((c, i) => (
            <button key={c.id} onClick={() => toggleFilter(c.id)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold flex-shrink-0 transition-all"
              style={activeFilter === c.id
                ? { background: COURSE_COLORS[i % COURSE_COLORS.length], color: "#fff" }
                : { background: "rgba(255,255,255,0.8)", color: "#6B7280" }}>
              {c.name}
            </button>
          ))}

          {hasMoreCourses && (
            <button onClick={() => setChipsExpanded(v => !v)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold flex-shrink-0 flex items-center gap-1 transition-all"
              style={{ background: "rgba(255,255,255,0.8)", color: "#6B7280" }}>
              {chipsExpanded
                ? <><ChevronUp size={12} />收合</>
                : <><ChevronDown size={12} />展開 ({courses.length - MAX_CHIPS})</>}
            </button>
          )}

          <button onClick={() => toggleFilter("unclassified")}
            className="px-3 py-1.5 rounded-full text-xs font-semibold flex-shrink-0 transition-all"
            style={activeFilter === "unclassified"
              ? { background: "rgba(107,114,128,0.8)", color: "#fff" }
              : { background: "rgba(255,255,255,0.8)", color: "#6B7280", border: "1px solid #E5E7EB" }}>
            不分類
          </button>
        </div>
      </div>

      {/* Hidden file input for medication photos */}
      <input ref={medPhotoRef} type="file" accept="image/*" capture="environment"
        className="hidden" onChange={handleMedPhoto} />

      <div className="px-5 space-y-4 relative z-10">

        {/* ── 服藥管理 ── */}
        {tab === "medication" && (
          <>
            <button onClick={openAddLogModal}
              className="w-full py-3 rounded-2xl text-sm font-semibold text-white flex items-center justify-center gap-2"
              style={{ background: "rgba(45,75,126,0.8)" }}>
              <Plus size={16} /> 新增服藥記錄
            </button>

            <div className="card">
              <h2 className="text-sm font-bold text-gray-700 mb-3">今日服藥</h2>
              {logGroups.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-2">今日尚無服藥記錄</p>
              ) : (
                <div className="space-y-2">
                  {logGroups.map(group => {
                    const isExpanded = expandedGroup === group.key;
                    return (
                      <div key={group.key} className="bg-gray-50 rounded-2xl overflow-hidden">
                        <button className="w-full flex items-center justify-between px-4 py-3 text-left"
                          onClick={() => setExpandedGroup(isExpanded ? null : group.key)}>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-gray-800">
                              {format(group.baseTime, "HH:mm")}
                            </span>
                            <span className="text-xs text-gray-400">{group.logs.length} 種藥物</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                              style={{ background: "rgba(10,186,181,0.12)", color: "#0ABAB5" }}>
                              ✓ 已服
                            </span>
                            {isExpanded ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                          </div>
                        </button>
                        {isExpanded && (
                          <div className="px-4 pb-3 space-y-2 border-t border-gray-100 pt-2">
                            {group.logs.map(log => {
                              const med = meds.find(m => m.id === log.medication_id);
                              return (
                                <div key={log.id} className="flex items-center justify-between">
                                  <div>
                                    <p className="text-sm font-medium text-gray-800">{med?.name ?? "—"}</p>
                                    {med?.dosage_desc && <p className="text-xs text-gray-400">{med.dosage_desc}</p>}
                                  </div>
                                  {med?.schedule_times && med.schedule_times.length > 0 && (
                                    <span className="text-xs text-gray-400">{med.schedule_times.join("、")}</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button onClick={() => setShowAddMed(true)}
              className="w-full py-3 rounded-2xl text-sm font-semibold text-white flex items-center justify-center gap-2"
              style={{ background: "rgba(45,75,126,0.8)" }}>
              <Plus size={16} /> 新增藥品清單
            </button>

            <div className="card">
              <h2 className="text-sm font-bold text-gray-700 mb-3">藥品清單</h2>
              {filteredMeds.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-2">{emptyMedMsg}</p>
              ) : (
                <div className="space-y-3">
                  {filteredMeds.map(med => (
                    <div key={med.id} className="bg-gray-50 rounded-2xl px-4 py-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-gray-800 truncate">{med.name}</p>
                          <p className="text-xs text-gray-400 truncate">
                            {[med.dosage_desc, med.schedule_times.join("、")].filter(Boolean).join(" · ")}
                          </p>
                          {med.notes && <p className="text-xs text-amber-700 mt-0.5 truncate">⚠ {med.notes}</p>}
                        </div>
                        <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                          {med.therapy_course_id && (
                            <span className="text-xs px-2 py-0.5 rounded-full text-white"
                              style={{ background: courseColor(med.therapy_course_id) }}>
                              {courseName(med.therapy_course_id)}
                            </span>
                          )}
                          <button onClick={() => openMedPhotoForMed(med.id)}
                            disabled={uploadingPhotoForMed === med.id}
                            className="p-1.5 rounded-lg transition-colors"
                            style={{ color: "#0ABAB5" }}>
                            {uploadingPhotoForMed === med.id
                              ? <Loader2 size={15} className="animate-spin" />
                              : <Camera size={15} />}
                          </button>
                        </div>
                      </div>

                      {/* Prescription photos */}
                      {med.photos.length > 0 && (
                        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                          {med.photos.map(p => (
                            <div key={p.id} className="relative flex-shrink-0">
                              <img src={`${STATIC_BASE}${p.photo_url}`}
                                className="w-20 h-20 rounded-xl object-cover cursor-pointer active:opacity-80"
                                alt="藥單"
                                onClick={() => setLightboxUrl(`${STATIC_BASE}${p.photo_url}`)} />
                              <button onClick={() => deleteMedPhoto(med.id, p.id)}
                                className="absolute top-1 right-1 bg-black/50 rounded-full p-0.5 text-white">
                                <Trash2 size={10} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ── 傷口護理 ── */}
        {tab === "wound" && (
          <>
            <button onClick={() => setShowAddWound(true)}
              className="w-full py-3 rounded-2xl text-sm font-semibold text-white flex items-center justify-center gap-2"
              style={{ background: "rgba(45,75,126,0.8)" }}>
              <Plus size={16} /> 新增護理紀錄
            </button>

            <div className="card">
              <h2 className="text-sm font-bold text-gray-700 mb-3">護理紀錄</h2>
              {loadingWound ? (
                <div className="flex justify-center py-4"><Loader2 size={20} className="animate-spin text-gray-400" /></div>
              ) : filteredWounds.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-4">{emptyWoundMsg}</p>
              ) : (
                <div className="space-y-3">
                  {filteredWounds.map(r => (
                    <div key={r.id} className="bg-gray-50 rounded-2xl p-4">
                      <div className="flex justify-between items-start">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full text-white flex-shrink-0"
                              style={{ background: r.care_type === "dressing_change" ? "rgba(232,115,90,0.8)" : "rgba(10,186,181,0.8)" }}>
                              {CARE_TYPE_LABELS[r.care_type] ?? r.care_type}
                            </span>
                            {r.therapy_course_id && (
                              <span className="text-xs px-2 py-0.5 rounded-full text-white flex-shrink-0"
                                style={{ background: courseColor(r.therapy_course_id) }}>
                                {courseName(r.therapy_course_id)}
                              </span>
                            )}
                            <span className="text-xs text-gray-400">
                              {r.date} {format(new Date(r.recorded_at), "HH:mm")}
                            </span>
                          </div>
                          {r.wound_location && <p className="text-sm text-gray-700 mt-1">📍 {r.wound_location}</p>}
                          {r.notes && <p className="text-sm text-gray-500 mt-1 whitespace-pre-wrap">{r.notes}</p>}
                          {r.photo_url && (
                            <img src={`${STATIC_BASE}${r.photo_url}`}
                              className="mt-2 rounded-xl w-full max-h-40 object-cover" alt="護理照片" />
                          )}
                        </div>
                        <button onClick={() => deleteWoundRecord(r.id)}
                          className="ml-2 p-1.5 rounded-xl text-gray-300 hover:text-red-400 transition-colors flex-shrink-0">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Modal: 管理療程 ── */}
      {showManageCourses && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowManageCourses(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-h-[70vh] overflow-y-auto space-y-3 max-w-lg mx-auto"
            onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 text-lg">管理療程</h3>
            {courses.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-2">尚無療程，請新增</p>
            ) : (
              <div className="space-y-2">
                {courses.map((c, i) => (
                  <div key={c.id} className="bg-gray-50 rounded-2xl px-4 py-3 space-y-2">
                    <div className="flex items-start gap-3">
                      <div className="w-3 h-3 rounded-full flex-shrink-0 mt-1"
                        style={{ background: COURSE_COLORS[i % COURSE_COLORS.length] }} />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-gray-800">{c.name}</p>
                        {c.notes && <p className="text-xs text-gray-400 mt-0.5">{c.notes}</p>}
                      </div>
                      <button onClick={() => deleteCourse(c.id)}
                        className="p-1.5 text-gray-300 hover:text-red-400 transition-colors flex-shrink-0">
                        <Trash2 size={15} />
                      </button>
                    </div>

                    {/* Date controls */}
                    <div className="flex items-center gap-2 flex-wrap pl-6">
                      {c.start_date ? (
                        <span className="text-xs px-2.5 py-1 rounded-full font-medium"
                          style={{ background: "rgba(10,186,181,0.12)", color: "#0ABAB5" }}>
                          開始 {c.start_date}
                        </span>
                      ) : (
                        <button onClick={() => startCourse(c.id)}
                          className="text-xs px-2.5 py-1 rounded-full font-semibold transition-all"
                          style={{ background: "rgba(10,186,181,0.15)", color: "#0ABAB5" }}>
                          + 療程開始
                        </button>
                      )}

                      {c.start_date && (
                        c.end_date ? (
                          <span className="text-xs px-2.5 py-1 rounded-full font-medium"
                            style={{ background: "rgba(232,115,90,0.12)", color: "#E8735A" }}>
                            結束 {c.end_date}
                          </span>
                        ) : (
                          <button onClick={() => endCourse(c.id)}
                            className="text-xs px-2.5 py-1 rounded-full font-semibold transition-all"
                            style={{ background: "rgba(232,115,90,0.15)", color: "#E8735A" }}>
                            + 療程結束
                          </button>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-2 pt-1">
              <input className="input" placeholder="療程名稱" value={newCourseName}
                onChange={e => setNewCourseName(e.target.value)} />
              <input className="input" placeholder="備註說明（選填）" value={newCourseNotes}
                onChange={e => setNewCourseNotes(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addCourse()} />
              <button className="btn-primary w-full flex items-center justify-center gap-1"
                onClick={addCourse} disabled={savingCourse || !newCourseName.trim()}>
                {savingCourse ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                新增療程
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: 新增藥物 ── */}
      {showAddMed && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowAddMed(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-h-[90vh] overflow-y-auto space-y-4 max-w-lg mx-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 text-lg">新增藥物</h3>

            <input className="input" placeholder="藥物名稱" value={medForm.name}
              onChange={e => setMedForm(f => ({ ...f, name: e.target.value }))} />

            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">劑量（選填）</label>
              <div className="flex gap-2">
                <input className="input flex-1" placeholder="數量" type="number" min="0" step="0.5"
                  value={medForm.dosage_quantity}
                  onChange={e => setMedForm(f => ({ ...f, dosage_quantity: e.target.value }))} />
                <select className="input w-28 flex-shrink-0" value={medForm.dosage_unit}
                  onChange={e => setMedForm(f => ({ ...f, dosage_unit: e.target.value }))}>
                  {["顆", "錠", "毫升", "包", "滴", "貼片", "其他"].map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">服藥時間（選填）</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {["早上", "中午", "晚上", "睡前", "飯前", "飯後"].map(label => (
                  <button key={label} type="button" onClick={() => toggleMedChip(label)}
                    className="px-3 py-1 rounded-full text-xs font-semibold transition-all"
                    style={medScheduleTimes.includes(label)
                      ? { background: "rgba(45,75,126,0.8)", color: "#fff", border: "1px solid transparent" }
                      : { background: "transparent", color: "#6B7280", border: "1px solid #D1D5DB" }}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input className="input flex-1" type="time" value={medTimeInput}
                  onChange={e => setMedTimeInput(e.target.value)} />
                <button type="button" onClick={addMedCustomTime}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-white flex-shrink-0"
                  style={{ background: "rgba(45,75,126,0.8)" }}>
                  + 加入
                </button>
              </div>
              {medScheduleTimes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {medScheduleTimes.map(t => (
                    <span key={t} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                      style={{ background: "rgba(10,186,181,0.15)", color: "#0ABAB5" }}>
                      {t}
                      <button type="button" onClick={() => setMedScheduleTimes(prev => prev.filter(x => x !== t))}
                        className="ml-0.5 text-gray-400 hover:text-red-400 leading-none">×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs text-gray-500 mb-1.5 block">備註（選填）</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {["不可磨碎", "空腹", "不可空腹"].map(note => (
                  <button key={note} type="button" onClick={() => appendMedNote(note)}
                    className="px-3 py-1 rounded-full text-xs font-semibold transition-all"
                    style={{ background: "transparent", color: "#6B7280", border: "1px solid #D1D5DB" }}>
                    {note}
                  </button>
                ))}
              </div>
              <textarea className="input resize-none" rows={2} placeholder="其他備註..."
                value={medForm.notes}
                onChange={e => setMedForm(f => ({ ...f, notes: e.target.value }))} />
            </div>

            {courses.length > 0 && (
              <div>
                <label className="text-xs text-gray-500 mb-1 block">療程（選填）</label>
                <select className="input" value={medCourseId} onChange={e => setMedCourseId(e.target.value)}>
                  <option value="">不分類</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}

            <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={addMed} disabled={savingMed || !medForm.name.trim()}>
              {savingMed ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "儲存"}
            </button>
          </div>
        </div>
      )}

      {/* ── Modal: 新增護理紀錄 ── */}
      {showAddWound && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowAddWound(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-h-[85vh] overflow-y-auto space-y-3 max-w-lg mx-auto"
            onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 text-lg">新增護理紀錄</h3>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">日期</label>
              <input className="input" type="date" value={woundForm.date}
                onChange={e => setWoundForm(f => ({ ...f, date: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-2 block">護理類型</label>
              <div className="flex gap-2">
                {([["dressing_change", "換藥"], ["observation", "觀察記錄"]] as const).map(([v, l]) => (
                  <button key={v} onClick={() => setWoundForm(f => ({ ...f, care_type: v }))}
                    className="flex-1 py-2 rounded-xl text-sm font-semibold transition-all"
                    style={woundForm.care_type === v
                      ? { background: "rgba(232,115,90,0.8)", color: "#fff" }
                      : { background: "#F3F4F6", color: "#6B7280" }}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {courses.length > 0 && (
              <div>
                <label className="text-xs text-gray-500 mb-1 block">療程（選填）</label>
                <select className="input" value={woundCourseId} onChange={e => setWoundCourseId(e.target.value)}>
                  <option value="">不分類</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="text-xs text-gray-500 mb-1 block">傷口位置</label>
              <input className="input" placeholder="例：左腳踝外側" value={woundForm.wound_location}
                onChange={e => setWoundForm(f => ({ ...f, wound_location: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">備註</label>
              <textarea className="input resize-none" rows={3} placeholder="傷口狀況描述..."
                value={woundForm.notes}
                onChange={e => setWoundForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-2 block">拍照記錄</label>
              <input ref={woundFileRef} type="file" accept="image/*" capture="environment"
                className="hidden" onChange={handleWoundPhoto} />
              <button className="btn-secondary w-full" onClick={() => woundFileRef.current?.click()}>
                📷 {woundPhotoPreview ? "重新拍攝" : "拍照 / 上傳"}
              </button>
              {woundPhotoPreview && (
                <img src={woundPhotoPreview} className="mt-2 rounded-2xl w-full max-h-40 object-cover" alt="preview" />
              )}
            </div>
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={addWoundRecord} disabled={savingWound}>
              {savingWound ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "儲存護理紀錄"}
            </button>
          </div>
        </div>
      )}

      {/* ── Modal: 新增服藥記錄 ── */}
      {/* ── Modal: 新增服藥記錄 ── */}
      {showAddLog && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowAddLog(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-h-[80vh] overflow-y-auto space-y-3 max-w-lg mx-auto"
            onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 text-lg">新增服藥記錄</h3>
            <p className="text-xs text-gray-400">選擇本次服用的藥物</p>
            {activeMedsForModal.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">尚無進行中的藥物</p>
            ) : (
              <>
                <div className="space-y-2">
                  {activeMedsForModal.map(med => {
                    const checked = checkedMedIds.has(med.id);
                    const courseIdx = courses.findIndex(c => c.id === med.therapy_course_id);
                    return (
                      <button key={med.id}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left transition-all"
                        style={{
                          background: checked ? "rgba(10,186,181,0.08)" : "#F9FAFB",
                          border: checked ? "1.5px solid rgba(10,186,181,0.4)" : "1.5px solid transparent",
                        }}
                        onClick={() => setCheckedMedIds(prev => {
                          const next = new Set(prev);
                          if (next.has(med.id)) next.delete(med.id); else next.add(med.id);
                          return next;
                        })}>
                        <div className="w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-all"
                          style={{ borderColor: checked ? "#0ABAB5" : "#D1D5DB", background: checked ? "#0ABAB5" : "transparent" }}>
                          {checked && <span className="text-white text-xs leading-none">✓</span>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-gray-800">{med.name}</p>
                          <p className="text-xs text-gray-400 truncate">
                            {[med.dosage_desc, med.schedule_times.join("、")].filter(Boolean).join(" · ")}
                          </p>
                          {med.notes && <p className="text-xs text-amber-600 truncate">⚠ {med.notes}</p>}
                        </div>
                        {med.therapy_course_id && (
                          <span className="text-xs px-2 py-0.5 rounded-full text-white flex-shrink-0"
                            style={{ background: COURSE_COLORS[courseIdx % COURSE_COLORS.length] }}>
                            {courseName(med.therapy_course_id)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <button className="btn-primary w-full flex items-center justify-center gap-2"
                  onClick={handleConfirmMeds}
                  disabled={confirmingMeds || checkedMedIds.size === 0}>
                  {confirmingMeds
                    ? <><Loader2 size={16} className="animate-spin" />記錄中...</>
                    : `確認服藥（${checkedMedIds.size} 種）`}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center"
          onClick={() => setLightboxUrl(null)}>
          <img src={lightboxUrl} className="max-w-full max-h-full object-contain rounded-xl" alt="放大檢視" />
        </div>
      )}

      {!anyModal && <BottomNav />}
    </div>
  );
}
