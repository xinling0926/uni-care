"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Sparkles, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";

const MEAL_TYPES = [
  { value: "breakfast", label: "早餐", icon: "🌅" },
  { value: "lunch",     label: "午餐", icon: "☀️" },
  { value: "dinner",    label: "晚餐", icon: "🌙" },
  { value: "snack",     label: "點心", icon: "🍎" },
];

const NUTRIENT_CONFIG = [
  { key: "sodium_mg",     label: "鈉",   unit: "mg"   },
  { key: "potassium_mg",  label: "鉀",   unit: "mg"   },
  { key: "water_ml",      label: "水分", unit: "ml"   },
  { key: "calories_kcal", label: "熱量", unit: "kcal" },
];

export default function NewFoodPage() {
  const router = useRouter();
  const { patientId } = useAuthStore();
  const [mealType, setMealType] = useState("lunch");
  const [rawInput, setRawInput] = useState("");
  const [parsed, setParsed] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseError, setParseError] = useState("");

  async function handleParse() {
    if (!rawInput.trim() || !patientId) return;
    setLoading(true);
    setParsed(null);
    setParseError("");
    try {
      const { data } = await api.post(`/patients/${patientId}/food-records/parse`, { raw_input: rawInput, meal_type: mealType });
      setParsed(data);
    } catch (e: any) {
      const detail = e.response?.data?.detail;
      if (detail === "AI_QUOTA_EXCEEDED") {
        setParseError("AI 解析額度已達上限，請稍後再試");
      } else {
        setParseError("解析失敗，請再試一次");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!parsed || !patientId) return;
    setSaving(true);
    try {
      await api.post(`/patients/${patientId}/food-records`, {
        meal_type: mealType, source: "text", raw_input: rawInput,
        items: parsed.items, nutrients: parsed.totals,
        recorded_at: new Date().toISOString(),
      });
      router.push("/dashboard");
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
          <button onClick={() => router.back()} className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
            <ArrowLeft size={18} className="text-white" />
          </button>
          <h1 className="text-2xl font-bold text-white">新增飲食</h1>
        </div>
      </div>

      <div className="px-5 -mt-6 space-y-4 relative z-10">

        {/* Meal type */}
        <div className="card">
          <p className="label">餐別</p>
          <div className="grid grid-cols-4 gap-2">
            {MEAL_TYPES.map(m => (
              <button key={m.value} onClick={() => setMealType(m.value)}
                className="flex flex-col items-center gap-1.5 py-3 rounded-2xl text-sm font-semibold transition-all duration-150"
                style={mealType === m.value
                  ? { background: "#2D4B7E", color: "white" }
                  : { background: "#F3F4F6", color: "#6B7280" }}>
                <span className="text-xl">{m.icon}</span>
                <span className="text-xs">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Input */}
        <div className="card">
          <p className="label">描述這餐吃了什麼</p>
          <textarea className="input h-28 resize-none" placeholder="例：午餐吃了半碗白飯、清蒸魚一片、燙青菜"
            value={rawInput} onChange={e => setRawInput(e.target.value)} />
          <button className="btn-primary mt-3 w-full flex items-center justify-center gap-2"
            onClick={handleParse} disabled={loading || !rawInput.trim()}>
            {loading ? <><Loader2 size={16} className="animate-spin" />AI 解析中...</> : <><Sparkles size={16} />解析食物內容</>}
          </button>
          {parseError && <p className="text-sm mt-2 text-center" style={{ color: "#E8735A" }}>{parseError}</p>}
        </div>

        {/* Parsed result */}
        {parsed && (
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-900">解析結果</h2>
              <span className={`chip ${parsed.confidence === "low" ? "chip-rose" : parsed.confidence === "medium" ? "chip-amber" : "chip-green"}`}>
                {parsed.confidence === "low" ? "信心低" : parsed.confidence === "medium" ? "信心中" : "信心高"}
              </span>
            </div>
            <div className="space-y-2">
              {parsed.items.map((item: any, i: number) => (
                <div key={i} className={`flex justify-between items-center text-sm p-3 rounded-2xl ${item.is_flagged ? "bg-rose-50" : "bg-gray-50"}`}>
                  <span className={item.is_flagged ? "text-rose-600 font-semibold" : "text-gray-700"}>
                    {item.is_flagged && "⚠️ "}{item.food_name} {item.quantity_desc ?? ""}
                  </span>
                  {item.sodium_mg && <span className="chip chip-amber">{item.sodium_mg}mg 鈉</span>}
                </div>
              ))}
            </div>
            {parsed.warnings.length > 0 && (
              <div className="bg-amber-50 rounded-2xl p-3 space-y-1.5">
                {parsed.warnings.map((w: string, i: number) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-amber-700">
                    <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-4 gap-2">
              {NUTRIENT_CONFIG.map(({ key, label, unit }) => (
                <div key={key} className="bg-gray-50 rounded-2xl p-3 text-center">
                  <p className="text-sm font-bold text-gray-800">{parsed.totals[key] != null ? parsed.totals[key] : "—"}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">{label}<br />{unit}</p>
                </div>
              ))}
            </div>
            <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={handleConfirm} disabled={saving}>
              {saving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : <><CheckCircle2 size={16} />確認並儲存</>}
            </button>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
