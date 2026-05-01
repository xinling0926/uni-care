"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";

interface Alert {
  id: string;
  type: string;
  severity: string;
  message: string;
  is_read: boolean;
  triggered_at: string;
}

export default function AlertsPage() {
  const router = useRouter();
  const { patientId } = useAuthStore();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patientId) { setLoading(false); return; }
    api.get(`/patients/${patientId}/alerts`, { params: { limit: 50 } })
      .then(r => setAlerts(r.data))
      .finally(() => setLoading(false));
  }, [patientId]);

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
          <h1 className="text-2xl font-bold text-white">通知</h1>
        </div>
      </div>

      <div className="px-5 -mt-6 space-y-3 relative z-10">
        {loading && (
          <div className="card space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="skeleton h-16 w-full" />
            ))}
          </div>
        )}

        {!loading && alerts.length === 0 && (
          <div className="card text-center py-10">
            <p className="text-4xl mb-3">🔔</p>
            <p className="text-sm text-gray-400">目前沒有任何通知</p>
          </div>
        )}

        {alerts.map(a => (
          <div key={a.id} className="card">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider"
                style={{ color: a.severity === "high" ? "#E8735A" : "#B07A30" }}>
                {a.severity === "high" ? "🚨 緊急警示" : "⚠️ 注意事項"}
              </span>
              {!a.is_read && (
                <span className="w-2 h-2 rounded-full ml-auto flex-shrink-0"
                  style={{ background: "#E8735A" }} />
              )}
            </div>
            <p className="text-sm text-gray-700 leading-relaxed">{a.message}</p>
            <p className="text-xs text-gray-400 mt-2">
              {new Date(a.triggered_at).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
        ))}
      </div>

      <BottomNav />
    </div>
  );
}
