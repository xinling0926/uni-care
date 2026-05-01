"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";
import { format, subDays, parseISO, isSameDay } from "date-fns";
import { zhTW } from "date-fns/locale";

const SYMPTOMS = ["頭暈", "水腫", "噁心", "胸悶", "食慾不振", "其他"];
const MOODS = ["😞", "😕", "😐", "🙂", "😊"];
const NOTE_PHRASES = [
  "飲食正常", "水分控制良好", "按時服藥", "精神尚可", "有運動", "無不適",
  "睡眠良好", "食慾差", "疲倦感明顯", "血壓偏高", "血壓偏低", "體重上升", "體重下降",
];

export default function HealthPage() {
  const router = useRouter();
  const { patientId } = useAuthStore();
  const [tab, setTab] = useState<"vitals" | "log">("vitals");

  // Vitals tab state
  const [vitalForm, setVitalForm] = useState({
    systolic_bp: "", diastolic_bp: "", weight_kg: "",
    time: format(new Date(), "HH:mm"),
  });
  const [savingVital, setSavingVital] = useState(false);
  const [vitalDone, setVitalDone] = useState(false);
  const [chartView, setChartView] = useState<"date" | "time">("date");
  const [records, setRecords] = useState<any[]>([]);
  const [loadingChart, setLoadingChart] = useState(true);

  // Log tab state
  const [logDate, setLogDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [logForm, setLogForm] = useState({ mood_score: 3, symptoms: [] as string[], notes: "" });
  const [logExistingId, setLogExistingId] = useState<string | null>(null);
  const [savingLog, setSavingLog] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const dateStripRef = useRef<HTMLDivElement>(null);

  // Scroll date strip to show today (rightmost) when log tab opens
  useEffect(() => {
    if (tab === "log" && dateStripRef.current) {
      setTimeout(() => {
        if (dateStripRef.current)
          dateStripRef.current.scrollLeft = dateStripRef.current.scrollWidth;
      }, 50);
    }
  }, [tab]);
  const [logDone, setLogDone] = useState(false);

  const todayStr = format(new Date(), "yyyy-MM-dd");

  function refreshRecords() {
    if (!patientId) return;
    const end = todayStr;
    const start = format(subDays(new Date(), 29), "yyyy-MM-dd");
    api.get(`/patients/${patientId}/health-records`, { params: { start_date: start, end_date: end } })
      .then(r => setRecords(r.data))
      .catch(() => {})
      .finally(() => setLoadingChart(false));
  }

  useEffect(() => { refreshRecords(); }, [patientId]);

  useEffect(() => {
    if (!patientId) return;
    setLogExistingId(null);
    setLogForm({ mood_score: 3, symptoms: [], notes: "" });
    api.get(`/patients/${patientId}/health-records`, { params: { start_date: logDate, end_date: logDate } })
      .then(r => {
        const moodRec = r.data.find((rec: any) => rec.mood_score !== null);
        if (!moodRec) return;
        setLogExistingId(moodRec.id);
        setLogForm({
          mood_score: moodRec.mood_score ?? 3,
          symptoms: moodRec.symptoms ?? [],
          notes: moodRec.notes ?? "",
        });
      })
      .catch(() => {});
  }, [patientId, logDate]);

  // Build chart data
  const bpData = (() => {
    const withBP = records.filter(r => r.systolic_bp !== null);
    if (chartView === "date") {
      const byDate: Record<string, { sys: number[]; dia: number[] }> = {};
      withBP.forEach(r => {
        if (!byDate[r.date]) byDate[r.date] = { sys: [], dia: [] };
        byDate[r.date].sys.push(r.systolic_bp);
        if (r.diastolic_bp) byDate[r.date].dia.push(r.diastolic_bp);
      });
      return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => ({
        label: format(parseISO(d), "M/d"),
        收縮壓: Math.round(v.sys.reduce((a, b) => a + b, 0) / v.sys.length),
        舒張壓: v.dia.length ? Math.round(v.dia.reduce((a, b) => a + b, 0) / v.dia.length) : undefined,
      }));
    }
    return withBP.map(r => ({
      label: r.recorded_at ? format(parseISO(r.recorded_at), "M/d HH:mm") : r.date,
      收縮壓: r.systolic_bp,
      舒張壓: r.diastolic_bp ?? undefined,
    }));
  })();

  const weightData = (() => {
    const withW = records.filter(r => r.weight_kg !== null);
    if (chartView === "date") {
      const byDate: Record<string, number[]> = {};
      withW.forEach(r => {
        if (!byDate[r.date]) byDate[r.date] = [];
        byDate[r.date].push(parseFloat(r.weight_kg));
      });
      return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => ({
        label: format(parseISO(d), "M/d"),
        體重: Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10,
      }));
    }
    return withW.map(r => ({
      label: r.recorded_at ? format(parseISO(r.recorded_at), "M/d HH:mm") : r.date,
      體重: parseFloat(r.weight_kg),
    }));
  })();

  async function handleSaveVital() {
    if (!patientId || (!vitalForm.systolic_bp && !vitalForm.weight_kg)) return;
    setSavingVital(true);
    try {
      const [h, m] = vitalForm.time.split(":").map(Number);
      const recorded = new Date();
      recorded.setHours(h, m, 0, 0);
      await api.post(`/patients/${patientId}/health-records`, {
        date: todayStr,
        recorded_at: recorded.toISOString(),
        systolic_bp: vitalForm.systolic_bp ? +vitalForm.systolic_bp : null,
        diastolic_bp: vitalForm.diastolic_bp ? +vitalForm.diastolic_bp : null,
        weight_kg: vitalForm.weight_kg ? +vitalForm.weight_kg : null,
      });
      refreshRecords();
      setVitalForm(f => ({ ...f, systolic_bp: "", diastolic_bp: "", weight_kg: "", time: format(new Date(), "HH:mm") }));
      setVitalDone(true);
      setTimeout(() => setVitalDone(false), 2000);
    } finally {
      setSavingVital(false);
    }
  }

  async function handleSaveLog() {
    if (!patientId) return;
    setSavingLog(true);
    try {
      const body = { date: logDate, mood_score: logForm.mood_score, symptoms: logForm.symptoms, notes: logForm.notes || null };
      if (logExistingId) {
        await api.put(`/health-records/${logExistingId}`, body);
      } else {
        const r = await api.post(`/patients/${patientId}/health-records`, { ...body, recorded_at: new Date().toISOString() });
        setLogExistingId(r.data.id);
      }
      setLogDone(true);
      setTimeout(() => setLogDone(false), 2000);
    } finally {
      setSavingLog(false);
    }
  }

  function toggleSymptom(s: string) {
    setLogForm(f => ({ ...f, symptoms: f.symptoms.includes(s) ? f.symptoms.filter(x => x !== s) : [...f.symptoms, s] }));
  }

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>
      {/* Header — extra bottom padding so tabs overlap it */}
      <div className="relative overflow-hidden px-5 pt-12 pb-10" style={{ background: "rgba(45,75,126,0.85)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center gap-3 relative z-10">
          <button onClick={() => router.back()} className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
            <ArrowLeft size={18} className="text-white" />
          </button>
          <h1 className="text-xl font-bold text-white">健康紀錄</h1>
        </div>
      </div>

      {/* Tab pills — half overlapping the header bottom edge */}
      <div className="px-5 -mt-5 relative z-10 flex gap-2">
        {(["vitals", "log"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className="flex-shrink-0 px-5 py-2.5 rounded-2xl text-sm font-semibold shadow-md transition-colors"
            style={tab === t
              ? { background: "#E8735A", color: "#fff", opacity: 0.8 }
              : { background: "#fff", color: "#6B7280", opacity: 0.8 }}>
            {t === "vitals" ? "體徵量測" : "每日日誌"}
          </button>
        ))}
      </div>

      <div className="px-5 pt-3 space-y-4">

        {/* ── 體徵量測 tab ── */}
        {tab === "vitals" && (
          <>
            {/* Chart view toggle */}
            <div className="flex gap-2">
              {(["date", "time"] as const).map(v => (
                <button key={v} onClick={() => setChartView(v)}
                  className="flex-1 py-1.5 rounded-xl text-xs font-semibold transition-all"
                  style={chartView === v
                    ? { background: "rgba(45,75,126,0.8)", color: "#fff" }
                    : { background: "rgba(255,255,255,0.8)", color: "#6B7280" }}>
                  {v === "date" ? "依日期" : "依時間"}
                </button>
              ))}
            </div>

            {loadingChart && <div className="flex justify-center py-8"><Loader2 size={24} className="animate-spin text-gray-300" /></div>}

            {/* BP Chart */}
            {!loadingChart && bpData.length > 0 && (
              <div className="card">
                <p className="text-sm font-bold text-gray-700 mb-3">血壓趨勢 (mmHg)</p>
                <ResponsiveContainer width="100%" height={190}>
                  <LineChart data={bpData} margin={{ top: 5, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="收縮壓" stroke="#E8735A" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="舒張壓" stroke="#2D4B7E" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Weight Chart */}
            {!loadingChart && weightData.length > 0 && (
              <div className="card">
                <p className="text-sm font-bold text-gray-700 mb-3">體重趨勢 (kg)</p>
                <ResponsiveContainer width="100%" height={160}>
                  <LineChart data={weightData} margin={{ top: 5, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                    <Line type="monotone" dataKey="體重" stroke="#0ABAB5" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {!loadingChart && bpData.length === 0 && weightData.length === 0 && (
              <p className="text-center text-sm text-gray-400 py-4">尚無量測紀錄</p>
            )}

            {/* 新增量測 — below charts */}
            <div className="card space-y-3">
              <h3 className="font-bold text-gray-800 text-sm">新增量測</h3>
              <div className="flex gap-2 items-center">
                <span className="text-xs text-gray-400 w-8 shrink-0">時間</span>
                <input type="time" className="input flex-1" value={vitalForm.time}
                  onChange={e => setVitalForm(f => ({ ...f, time: e.target.value }))} />
              </div>
              <div className="flex gap-2 items-center">
                <span className="text-xs text-gray-400 w-8 shrink-0">血壓</span>
                <input className="input flex-1" type="number" placeholder="收縮壓"
                  value={vitalForm.systolic_bp}
                  onChange={e => setVitalForm(f => ({ ...f, systolic_bp: e.target.value }))} />
                <span className="text-gray-300 font-light">/</span>
                <input className="input flex-1" type="number" placeholder="舒張壓"
                  value={vitalForm.diastolic_bp}
                  onChange={e => setVitalForm(f => ({ ...f, diastolic_bp: e.target.value }))} />
                <span className="text-xs text-gray-400 shrink-0">mmHg</span>
              </div>
              <div className="flex gap-2 items-center">
                <span className="text-xs text-gray-400 w-8 shrink-0">體重</span>
                <input className="input flex-1" type="number" step="0.1" placeholder="例：58.5"
                  value={vitalForm.weight_kg}
                  onChange={e => setVitalForm(f => ({ ...f, weight_kg: e.target.value }))} />
                <span className="text-xs text-gray-400 shrink-0">kg</span>
              </div>
              <button
                className="btn-primary w-full flex items-center justify-center gap-2"
                style={{ background: "rgba(45,75,126,0.8)" }}
                onClick={handleSaveVital}
                disabled={savingVital || (!vitalForm.systolic_bp && !vitalForm.weight_kg)}>
                {savingVital
                  ? <><Loader2 size={15} className="animate-spin" />儲存中...</>
                  : vitalDone ? "✓ 已記錄"
                  : <><Plus size={15} />記錄量測</>}
              </button>
            </div>
          </>
        )}

        {/* ── 每日日誌 tab ── */}
        {tab === "log" && (
          <>
            {/* Horizontal date strip – last 14 days, scrolls to today */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => { if (dateStripRef.current) dateStripRef.current.scrollBy({ left: -160, behavior: "smooth" }); }}
                className="shrink-0 p-1.5 rounded-full"
                style={{ background: "#fff", color: "#6B7280", opacity: 0.8 }}>
                <ChevronLeft size={16} />
              </button>
              <div className="relative flex-1 overflow-hidden">
                <div ref={dateStripRef}
                  className="flex gap-2 overflow-x-auto py-1"
                  style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
                  {Array.from({ length: 14 }, (_, i) => subDays(new Date(), 13 - i)).map((d, i) => {
                    const ds = format(d, "yyyy-MM-dd");
                    const isToday = isSameDay(d, new Date());
                    const sel = ds === logDate;
                    return (
                      <button key={ds} data-index={i} onClick={() => setLogDate(ds)}
                        className="flex flex-col items-center shrink-0 w-12 py-2.5 rounded-2xl transition-all"
                        style={sel
                          ? { background: "rgba(10,186,181,0.8)", color: "#fff" }
                          : isToday
                            ? { background: "rgba(10,186,181,0.15)", color: "#0ABAB5" }
                            : { background: "rgba(255,255,255,0.8)", color: "#6B7280" }}>
                        <span className="text-[10px] font-medium leading-none mb-1">
                          {format(d, "EEE", { locale: zhTW })}
                        </span>
                        <span className="text-base font-bold leading-none">{format(d, "d")}</span>
                        {isToday && !sel && (
                          <span className="w-1.5 h-1.5 rounded-full mt-1" style={{ background: "#0ABAB5" }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                onClick={() => { if (dateStripRef.current) dateStripRef.current.scrollBy({ left: 160, behavior: "smooth" }); }}
                className="shrink-0 p-1.5 rounded-full"
                style={{ background: "#fff", color: "#6B7280", opacity: 0.8 }}>
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="card">
              <label className="label">今日精神狀態</label>
              <div className="flex gap-3 mt-1 justify-around">
                {MOODS.map((emoji, i) => (
                  <button type="button" key={i} onClick={() => setLogForm(f => ({ ...f, mood_score: i + 1 }))}
                    className={`text-2xl transition-all duration-150 ${logForm.mood_score === i + 1 ? "scale-125" : "opacity-40"}`}>
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <label className="label">不適症狀（可多選）</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {SYMPTOMS.map(s => (
                  <button type="button" key={s} onClick={() => toggleSymptom(s)}
                    className="px-3 py-1.5 rounded-full text-sm transition-all duration-150"
                    style={logForm.symptoms.includes(s)
                      ? { background: "#E8735A1A", color: "#E8735A", fontWeight: 600, border: "1.5px solid #E8735A" }
                      : { color: "#6B7280", border: "1px solid #E5E7EB" }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="card space-y-2">
              <div className="flex items-center justify-between">
                <label className="label mb-0">備註（選填）</label>
                <button type="button" className="text-xs font-medium"
                  style={{ color: "#2D4B7E", opacity: 0.8 }}
                  onClick={() => setNotesExpanded(v => !v)}>
                  {notesExpanded ? "收起 ▲" : "常用語 ▼"}
                </button>
              </div>
              {notesExpanded && (
                <div className="flex flex-wrap gap-1.5">
                  {NOTE_PHRASES.map(p => (
                    <button key={p} type="button"
                      className="px-2.5 py-1 rounded-lg text-xs text-gray-600 border border-gray-200 active:scale-95 transition-all bg-white"
                      onClick={() => setLogForm(f => ({ ...f, notes: f.notes ? f.notes + "、" + p : p }))}>
                      {p}
                    </button>
                  ))}
                </div>
              )}
              <textarea className="input h-20 resize-none" placeholder="其他想記錄的事..."
                value={logForm.notes} onChange={e => setLogForm(f => ({ ...f, notes: e.target.value }))} />
            </div>

            <button className="btn-primary w-full flex items-center justify-center gap-2"
              style={{ background: "rgba(45,75,126,0.8)" }}
              onClick={handleSaveLog} disabled={savingLog}>
              {savingLog
                ? <><Loader2 size={16} className="animate-spin" />儲存中...</>
                : logDone ? "✓ 已儲存"
                : logExistingId ? "更新日誌"
                : "儲存日誌"}
            </button>
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
