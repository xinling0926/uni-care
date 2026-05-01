"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";
import { format, addDays } from "date-fns";

export default function EchoPage() {
  const router = useRouter();
  const { patientId } = useAuthStore();
  const [encs, setEncs] = useState<any[]>([]);
  const [checkins, setCheckins] = useState<any[]>([]);
  const [showEnc, setShowEnc] = useState(false);
  const [encForm, setEncForm] = useState({ message: "", scheduled_date: format(new Date(), "yyyy-MM-dd") });

  useEffect(() => {
    if (!patientId) return;
    api.get(`/patients/${patientId}/echo/encouragements`).then(r => setEncs(r.data));
    const end = format(new Date(), "yyyy-MM-dd");
    const start = format(addDays(new Date(), -6), "yyyy-MM-dd");
    api.get(`/patients/${patientId}/echo/rehab-checkins`, { params: { start_date: start, end_date: end } }).then(r => setCheckins(r.data));
  }, [patientId]);

  async function addEncouragement() {
    if (!patientId) return;
    const { data } = await api.post(`/patients/${patientId}/echo/encouragements`, encForm);
    setEncs(e => [...e, data]);
    setShowEnc(false);
  }

  async function doRehabCheckin() {
    if (!patientId) return;
    const { data } = await api.post(`/patients/${patientId}/echo/rehab-checkins`, {});
    setCheckins(c => [data, ...c]);
  }

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center gap-3 relative z-10">
          <button onClick={() => router.back()}
            className="p-2.5 rounded-2xl transition-colors" style={{ background: "#FFFFFF15" }}>
            <ArrowLeft size={18} className="text-white" />
          </button>
          <h1 className="text-2xl font-bold text-white">Echo 情感連結</h1>
        </div>
      </div>

      <div className="px-5 -mt-6 space-y-4 relative z-10">

        {/* 每日鼓勵 */}
        <div className="card">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-sm font-bold text-gray-700">每日鼓勵</h2>
            <button className="px-3 py-1.5 rounded-2xl text-xs font-semibold text-white"
              style={{ background: "#2D4B7E" }} onClick={() => setShowEnc(true)}>
              + 新增
            </button>
          </div>
          {encs.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-2">尚未預排鼓勵訊息</p>
          ) : (
            <div className="space-y-2">
              {encs.slice(0, 5).map((e: any) => (
                <div key={e.id} className="bg-gray-50 rounded-2xl px-4 py-3">
                  <p className="text-sm text-gray-700">{e.message}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {e.scheduled_date} · <span style={{ color: e.sent_at ? "#0ABAB5" : undefined }}>{e.sent_at ? "已推播" : "待推播"}</span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 復健打卡 */}
        <div className="card">
          <div className="flex justify-between items-center mb-3">
            <div>
              <h2 className="text-sm font-bold text-gray-700">復健打卡</h2>
              <p className="text-xs text-gray-400 mt-0.5">本週完成 {checkins.length} 次</p>
            </div>
            <button className="px-3 py-1.5 rounded-2xl text-xs font-semibold text-white"
              style={{ background: "#E8735A" }} onClick={doRehabCheckin}>
              打卡
            </button>
          </div>
          <div className="flex gap-1.5">
            {[...Array(7)].map((_, i) => {
              const d = format(addDays(new Date(), -(6 - i)), "yyyy-MM-dd");
              const done = checkins.some((c: any) => c.checked_at.startsWith(d));
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full h-7 rounded-xl" style={{ background: done ? "#0ABAB5" : "#F3F4F6" }} />
                  <span className="text-[10px] text-gray-400">{format(addDays(new Date(), -(6 - i)), "E")}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add encouragement modal */}
      {showEnc && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowEnc(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full space-y-3 max-w-lg mx-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 text-lg">預排鼓勵訊息</h3>
            <textarea className="input h-20 resize-none" placeholder="寫一句鼓勵的話..."
              value={encForm.message} onChange={e => setEncForm(f => ({ ...f, message: e.target.value }))} />
            <input className="input" type="date" value={encForm.scheduled_date}
              onChange={e => setEncForm(f => ({ ...f, scheduled_date: e.target.value }))} />
            <button className="btn-primary w-full" onClick={addEncouragement}>儲存</button>
          </div>
        </div>
      )}

      {!showEnc && <BottomNav />}
    </div>
  );
}
