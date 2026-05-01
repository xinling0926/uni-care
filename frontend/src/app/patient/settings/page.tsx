"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";

interface Patient {
  id: string;
  display_name: string;
}

interface PatientSettings {
  daily_sodium_mg: number | null;
  daily_potassium_mg: number | null;
  daily_phosphorus_mg: number | null;
  daily_water_ml: number | null;
  daily_calories_kcal: number | null;
  bp_systolic_max: number | null;
  bp_diastolic_max: number | null;
  weight_alert_kg: number | null;
}

const EMPTY_FORM: PatientSettings = {
  daily_sodium_mg: null, daily_potassium_mg: null, daily_phosphorus_mg: null,
  daily_water_ml: null, daily_calories_kcal: null,
  bp_systolic_max: null, bp_diastolic_max: null, weight_alert_kg: null,
};

const NUTRIENT_FIELDS: { key: keyof PatientSettings; label: string; unit: string; placeholder: string }[] = [
  { key: "daily_sodium_mg",     label: "鈉（Na）", unit: "mg/天",   placeholder: "建議 1500" },
  { key: "daily_potassium_mg",  label: "鉀（K）",  unit: "mg/天",   placeholder: "建議 2000" },
  { key: "daily_phosphorus_mg", label: "磷（P）",  unit: "mg/天",   placeholder: "建議 800"  },
  { key: "daily_water_ml",      label: "水分",     unit: "ml/天",   placeholder: "建議 1500" },
  { key: "daily_calories_kcal", label: "熱量",     unit: "kcal/天", placeholder: "建議 1800" },
];

const ALERT_FIELDS: { key: keyof PatientSettings; label: string; unit: string; placeholder: string }[] = [
  { key: "bp_systolic_max",  label: "血壓收縮壓上限",     unit: "mmHg", placeholder: "預設 140" },
  { key: "bp_diastolic_max", label: "血壓舒張壓上限",     unit: "mmHg", placeholder: "預設 90"  },
  { key: "weight_alert_kg",  label: "體重單日增加警示值", unit: "kg",   placeholder: "預設 1.0" },
];

function formFromData(d: any): PatientSettings {
  return {
    daily_sodium_mg:     d.daily_sodium_mg     ?? null,
    daily_potassium_mg:  d.daily_potassium_mg  ?? null,
    daily_phosphorus_mg: d.daily_phosphorus_mg ?? null,
    daily_water_ml:      d.daily_water_ml      ?? null,
    daily_calories_kcal: d.daily_calories_kcal ?? null,
    bp_systolic_max:     d.bp_systolic_max     ?? null,
    bp_diastolic_max:    d.bp_diastolic_max    ?? null,
    weight_alert_kg:     d.weight_alert_kg     ?? null,
  };
}

export default function PatientSettingsPage() {
  const router = useRouter();
  const { patientId, user } = useAuthStore();
  const isAdmin = user?.role === "caregiver";

  // Admin: list of patients + selected
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [form, setForm] = useState<PatientSettings>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Initial load
  useEffect(() => {
    if (isAdmin) {
      api.get("/patients/mine")
        .then(r => {
          setPatients(r.data);
          if (r.data.length > 0) loadPatient(r.data[0].id);
          else setLoading(false);
        })
        .catch(() => setLoading(false));
    } else {
      if (patientId) loadPatient(patientId);
      else setLoading(false);
    }
  }, []);

  function loadPatient(id: string) {
    setLoading(true);
    setSaved(false);
    setSelectedId(id);
    api.get(`/patients/${id}`)
      .then(r => setForm(formFromData(r.data)))
      .finally(() => setLoading(false));
  }

  function setVal(key: keyof PatientSettings, raw: string) {
    const num = raw === "" ? null : Number(raw);
    setForm(f => ({ ...f, [key]: num }));
    setSaved(false);
  }

  async function save() {
    const id = isAdmin ? selectedId : patientId;
    if (!id) return;
    setSaving(true);
    try {
      await api.put(`/patients/${id}`, form);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center gap-3 relative z-10">
          <button onClick={() => router.push(isAdmin ? "/admin" : "/dashboard")}
            className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white">照護設定</h1>
            <p className="text-xs mt-0.5" style={{ color: "#FFFFFFB3" }}>調整營養額度與健康警示</p>
          </div>
        </div>
      </div>

      <div className="px-5 -mt-6 relative z-10 space-y-4">

        {/* 管理員：切換被照顧者 tab */}
        {isAdmin && patients.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {patients.map(p => (
              <button key={p.id} onClick={() => loadPatient(p.id)}
                className="flex-shrink-0 px-4 py-2 rounded-2xl text-sm font-semibold transition-colors"
                style={selectedId === p.id
                  ? { background: "#E8735A", color: "white" }
                  : { background: "white", color: "#6B7280" }}>
                {p.display_name}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="card flex justify-center py-10">
            <Loader2 size={28} className="animate-spin" style={{ color: "#2D4B7E" }} />
          </div>
        )}

        {!loading && (
          <>
            {/* 每日營養素上限 */}
            <div className="card space-y-3">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-5 rounded-full" style={{ background: "#2D4B7E" }} />
                <h2 className="text-sm font-bold text-gray-700">每日營養素上限</h2>
              </div>
              <p className="text-xs text-gray-400 -mt-1">留空表示不設上限（進度環顯示為灰色，不觸發警示）</p>
              {NUTRIENT_FIELDS.map(({ key, label, unit, placeholder }) => (
                <div key={key} className="flex items-center gap-3">
                  <label className="text-sm text-gray-600 w-28 flex-shrink-0">{label}</label>
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      className="input flex-1 text-right"
                      type="number"
                      min={0}
                      placeholder={placeholder}
                      value={form[key] ?? ""}
                      onChange={e => setVal(key, e.target.value)}
                    />
                    <span className="text-xs text-gray-400 w-14 flex-shrink-0">{unit}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* 健康警示設定 */}
            <div className="card space-y-3">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-5 rounded-full" style={{ background: "#E8735A" }} />
                <h2 className="text-sm font-bold text-gray-700">健康警示設定</h2>
              </div>
              <p className="text-xs text-gray-400 -mt-1">超過以下數值時，系統推送警示通知</p>
              {ALERT_FIELDS.map(({ key, label, unit, placeholder }) => (
                <div key={key} className="flex items-center gap-3">
                  <label className="text-sm text-gray-600 w-28 flex-shrink-0">{label}</label>
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      className="input flex-1 text-right"
                      type="number"
                      min={0}
                      step={key === "weight_alert_kg" ? 0.1 : 1}
                      placeholder={placeholder}
                      value={form[key] ?? ""}
                      onChange={e => setVal(key, e.target.value)}
                    />
                    <span className="text-xs text-gray-400 w-14 flex-shrink-0">{unit}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* 儲存按鈕 */}
            <button
              className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={save}
              disabled={saving}
              style={saved ? { background: "#0ABAB5" } : {}}
            >
              {saving
                ? <><Loader2 size={16} className="animate-spin" />儲存中...</>
                : saved
                ? "✓ 已儲存"
                : <><Save size={16} />儲存設定</>
              }
            </button>
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
