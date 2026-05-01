"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";
import { format } from "date-fns";

interface Medication { id: string; name: string; dosage_desc: string; schedule_times: string[]; stock_count: number; doses_per_day: number; alert_days_before: number; }
interface MedLog { id: string; medication_id: string; scheduled_at: string; confirmed_at: string | null; status: string; }

export default function MedicationsPage() {
  const { patientId } = useAuthStore();
  const [meds, setMeds] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedLog[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", dosage_desc: "", schedule_times: "08:00", stock_count: 30, doses_per_day: 1 });
  const today = format(new Date(), "yyyy-MM-dd");

  useEffect(() => {
    if (!patientId) return;
    api.get(`/patients/${patientId}/medications`).then(r => setMeds(r.data));
    api.get(`/patients/${patientId}/medication-logs`, { params: { log_date: today } }).then(r => setLogs(r.data));
  }, [patientId]);

  async function confirmLog(medId: string, logId: string) {
    await api.post(`/medications/${medId}/confirm`, null, { params: { log_id: logId } });
    setLogs(l => l.map(x => x.id === logId ? { ...x, status: "confirmed", confirmed_at: new Date().toISOString() } : x));
  }

  async function addMed() {
    if (!patientId) return;
    setSaving(true);
    try {
      const { data } = await api.post(`/patients/${patientId}/medications`, { ...form, schedule_times: [form.schedule_times] });
      setMeds(m => [...m, data]);
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center justify-between relative z-10">
          <h1 className="text-2xl font-bold text-white">服藥管理</h1>
          <button onClick={() => setShowAdd(true)}
            className="px-4 py-2 rounded-2xl text-sm font-semibold text-white transition-colors"
            style={{ background: "#FFFFFF20" }}>
            + 新增
          </button>
        </div>
      </div>

      <div className="px-5 -mt-6 space-y-4 relative z-10">

        {/* 今日服藥 */}
        <div className="card">
          <h2 className="text-sm font-bold text-gray-700 mb-3">今日服藥</h2>
          {logs.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-2">今日無服藥排程</p>
          ) : (
            <div className="space-y-2">
              {logs.map(log => {
                const med = meds.find(m => m.id === log.medication_id);
                return (
                  <div key={log.id} className="flex justify-between items-center bg-gray-50 rounded-2xl px-4 py-3">
                    <div>
                      <p className="font-semibold text-sm text-gray-800">{med?.name ?? "—"}</p>
                      <p className="text-xs text-gray-400">{format(new Date(log.scheduled_at), "HH:mm")} · {med?.dosage_desc ?? ""}</p>
                    </div>
                    {log.status === "confirmed" ? (
                      <span className="text-sm font-semibold" style={{ color: "#0ABAB5" }}>✓ 已服</span>
                    ) : (
                      <button className="btn-primary text-xs px-3 py-1.5" onClick={() => confirmLog(log.medication_id, log.id)}>
                        確認服藥
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 藥物清單 */}
        <div className="card">
          <h2 className="text-sm font-bold text-gray-700 mb-3">藥物清單</h2>
          {meds.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-2">尚未新增藥物</p>
          ) : (
            <div className="space-y-2">
              {meds.map(med => {
                const days = med.doses_per_day > 0 ? Math.floor(med.stock_count / med.doses_per_day) : 0;
                const low = days <= med.alert_days_before;
                return (
                  <div key={med.id} className="flex justify-between items-center bg-gray-50 rounded-2xl px-4 py-3">
                    <div>
                      <p className="font-semibold text-sm text-gray-800">{med.name}</p>
                      <p className="text-xs text-gray-400">{med.dosage_desc} · {med.schedule_times.join(", ")}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold" style={{ color: low ? "#E8735A" : "#374151" }}>{days} 天</p>
                      <p className="text-xs text-gray-400">剩餘庫存</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full space-y-3 max-w-lg mx-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 text-lg">新增藥物</h3>
            <input className="input" placeholder="藥物名稱" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            <input className="input" placeholder="劑量說明（如：1 顆）" value={form.dosage_desc} onChange={e => setForm(f => ({ ...f, dosage_desc: e.target.value }))} />
            <input className="input" type="time" value={form.schedule_times} onChange={e => setForm(f => ({ ...f, schedule_times: e.target.value }))} />
            <input className="input" type="number" placeholder="庫存數量" value={form.stock_count} onChange={e => setForm(f => ({ ...f, stock_count: +e.target.value }))} />
            <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={addMed} disabled={saving}>
              {saving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "儲存"}
            </button>
          </div>
        </div>
      )}

      {!showAdd && <BottomNav />}
    </div>
  );
}
