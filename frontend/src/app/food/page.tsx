"use client";
import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Trash2, Loader2, Droplets, Plus } from "lucide-react";
import { format, addDays, subDays, parseISO, isToday } from "date-fns";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";

interface FoodRecord {
  id: string;
  meal_type: string | null;
  recorded_at: string;
  source: string;
  raw_input: string | null;
  calories_kcal: number | null;
  sodium_mg: number | null;
  potassium_mg: number | null;
  phosphorus_mg: number | null;
  water_ml: number | null;
  protein_g: number | null;
  fat_g: number | null;
  carbs_g: number | null;
}

interface Budget {
  water_consumed: number;
  water_remaining: number | null;
  calories_consumed: number;
  calories_remaining: number | null;
  sodium_consumed: number;
  potassium_consumed: number;
  phosphorus_consumed: number;
  protein_consumed: number;
  fat_consumed: number;
  carbs_consumed: number;
}

const MEAL_ORDER = ["breakfast", "lunch", "dinner", "snack"];
const MEAL_META: Record<string, { label: string; icon: string }> = {
  breakfast: { label: "早餐", icon: "🌅" },
  lunch:     { label: "午餐", icon: "☀️" },
  dinner:    { label: "晚餐", icon: "🌙" },
  snack:     { label: "點心", icon: "🍎" },
};

const NUTRIENT_SUMMARY = [
  { key: "calories_consumed", label: "熱量",  unit: "kcal", color: "#E8735A" },
  { key: "protein_consumed",  label: "蛋白質", unit: "g",    color: "#0ABAB5" },
  { key: "fat_consumed",      label: "脂肪",   unit: "g",    color: "#F59E0B" },
  { key: "carbs_consumed",    label: "醣類",   unit: "g",    color: "#2D4B7E" },
  { key: "sodium_consumed",   label: "鈉",     unit: "mg",   color: "#E8735A" },
  { key: "potassium_consumed",label: "鉀",     unit: "mg",   color: "#0ABAB5" },
  { key: "phosphorus_consumed",label: "磷",    unit: "mg",   color: "#9CA3AF" },
] as const;

const WATER_PRESETS = [100, 200, 300, 500];
const STATIC_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/api\/v1\/?$/, "");

function isWaterRecord(r: FoodRecord) {
  return r.raw_input?.startsWith("喝水") ?? false;
}
function isPhotoRecord(r: FoodRecord) {
  return r.raw_input?.startsWith("[photo]") ?? false;
}
function photoUrl(r: FoodRecord) {
  const path = r.raw_input?.replace("[photo]", "") ?? "";
  return path.startsWith("http") ? path : `${STATIC_BASE}${path}`;
}

export default function FoodPage() {
  const { patientId } = useAuthStore();
  const [selectedDate, setSelectedDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [records, setRecords] = useState<FoodRecord[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [loading, setLoading] = useState(false);
  const [waterInput, setWaterInput] = useState("");
  const [savingWater, setSavingWater] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) return;
    setLoading(true);
    Promise.all([
      api.get(`/patients/${patientId}/food-records`, { params: { date: selectedDate } }),
      api.get(`/patients/${patientId}/budget/${selectedDate}`),
    ]).then(([recRes, budRes]) => {
      setRecords(recRes.data);
      setBudget(budRes.data);
    }).catch(() => {
      api.get(`/patients/${patientId}/food-records`, { params: { date: selectedDate } })
        .then(r => setRecords(r.data));
    }).finally(() => setLoading(false));
  }, [patientId, selectedDate]);

  async function addWater(ml: number) {
    if (!patientId || ml <= 0) return;
    setSavingWater(true);
    try {
      const now = new Date();
      const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString().replace("Z", "");
      await api.post(`/patients/${patientId}/food-records`, {
        meal_type: "snack", source: "manual",
        raw_input: `喝水 ${ml}ml`,
        items: [{ food_name: "水", quantity_desc: `${ml}ml`, water_ml: ml }],
        nutrients: { water_ml: ml },
        recorded_at: localISO,
      });
      const [recRes, budRes] = await Promise.all([
        api.get(`/patients/${patientId}/food-records`, { params: { date: selectedDate } }),
        api.get(`/patients/${patientId}/budget/${selectedDate}`),
      ]);
      setRecords(recRes.data);
      setBudget(budRes.data);
      setWaterInput("");
    } finally {
      setSavingWater(false);
    }
  }

  async function deleteRecord(id: string) {
    setDeletingId(id);
    try {
      await api.delete(`/food-records/${id}`);
      setRecords(prev => prev.filter(r => r.id !== id));
      api.get(`/patients/${patientId}/budget/${selectedDate}`).then(r => setBudget(r.data));
    } finally {
      setDeletingId(null);
    }
  }

  const waterRecords = records.filter(isWaterRecord);
  const foodRecords = records.filter(r => !isWaterRecord(r));
  const totalWater = budget?.water_consumed ?? waterRecords.reduce((s, r) => s + (r.water_ml ?? 0), 0);
  const waterGoal = budget ? (budget.water_remaining !== null ? Math.round(totalWater + budget.water_remaining) : null) : null;
  const waterPct = waterGoal ? Math.min(100, Math.round(totalWater / waterGoal * 100)) : null;

  const groupedFood = MEAL_ORDER
    .map(type => ({ ...MEAL_META[type], type, recs: foodRecords.filter(r => r.meal_type === type) }))
    .filter(g => g.recs.length > 0);
  const otherFood = foodRecords.filter(r => !MEAL_ORDER.includes(r.meal_type ?? ""));

  const dateLabel = isToday(parseISO(selectedDate))
    ? `今天 ${format(parseISO(selectedDate), "M/d")}`
    : format(parseISO(selectedDate), "M月d日");

  const hasNutrition = budget && (
    budget.calories_consumed > 0 || budget.protein_consumed > 0 ||
    budget.fat_consumed > 0 || budget.carbs_consumed > 0 ||
    budget.sodium_consumed > 0
  );

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="relative z-10">
          <h1 className="text-2xl font-bold text-white mb-4">飲食記錄</h1>
          <div className="flex items-center justify-between bg-white/15 rounded-2xl px-4 py-2.5">
            <button onClick={() => setSelectedDate(d => format(subDays(parseISO(d), 1), "yyyy-MM-dd"))}
              className="p-1 text-white/80 active:text-white">
              <ChevronLeft size={20} />
            </button>
            <span className="text-white font-semibold text-sm">{dateLabel}</span>
            <button onClick={() => setSelectedDate(d => format(addDays(parseISO(d), 1), "yyyy-MM-dd"))}
              className="p-1 text-white/80 active:text-white">
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </div>

      <div className="px-5 -mt-6 space-y-4 relative z-10">
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 size={24} className="animate-spin text-gray-400" />
          </div>
        ) : (
          <>
            {/* ── 水份攝取 ── */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Droplets size={16} style={{ color: "#0ABAB5" }} />
                  <h2 className="text-sm font-bold text-gray-700">水份攝取</h2>
                </div>
                <span className="text-sm font-bold" style={{ color: "#0ABAB5" }}>
                  {Math.round(totalWater)} ml{waterGoal ? ` / ${waterGoal} ml` : ""}
                </span>
              </div>

              {waterGoal && (
                <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${waterPct}%`, background: "#0ABAB5" }} />
                </div>
              )}

              {waterRecords.length > 0 && (
                <div className="space-y-1.5">
                  {waterRecords.map(r => (
                    <div key={r.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-base">💧</span>
                        <span className="text-sm text-gray-700">{r.raw_input}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400">{format(new Date(r.recorded_at), "HH:mm")}</span>
                        <button onClick={() => deleteRecord(r.id)} disabled={deletingId === r.id}
                          className="text-gray-300 hover:text-red-400 transition-colors">
                          {deletingId === r.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-1">
                <div className="flex gap-1.5 flex-wrap">
                  {WATER_PRESETS.map(ml => (
                    <button key={ml} onClick={() => addWater(ml)} disabled={savingWater}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
                      style={{ background: "rgba(10,186,181,0.12)", color: "#0ABAB5" }}>
                      +{ml}ml
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input className="input flex-1" type="number" inputMode="numeric" placeholder="自訂 ml"
                    value={waterInput} onChange={e => setWaterInput(e.target.value)} />
                  <button onClick={() => addWater(Number(waterInput))}
                    disabled={savingWater || !waterInput || Number(waterInput) <= 0}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex-shrink-0 flex items-center gap-1"
                    style={{ background: "rgba(10,186,181,0.8)" }}>
                    {savingWater ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    記錄
                  </button>
                </div>
              </div>
            </div>

            {/* ── 營養成分彙總 ── */}
            {hasNutrition && (
              <div className="card">
                <h2 className="text-sm font-bold text-gray-700 mb-3">今日營養成分</h2>
                <div className="grid grid-cols-4 gap-2">
                  {NUTRIENT_SUMMARY.slice(0, 4).map(({ key, label, unit, color }) => {
                    const val = budget ? (budget as any)[key] as number : 0;
                    return (
                      <div key={key} className="rounded-2xl p-3 text-center"
                        style={{ background: `${color}12` }}>
                        <p className="text-sm font-bold" style={{ color }}>
                          {val > 0 ? (val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val)) : "—"}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">{label}<br />{unit}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-3 gap-2 mt-2">
                  {NUTRIENT_SUMMARY.slice(4).map(({ key, label, unit, color }) => {
                    const val = budget ? (budget as any)[key] as number : 0;
                    return (
                      <div key={key} className="rounded-2xl p-3 text-center"
                        style={{ background: `${color}12` }}>
                        <p className="text-sm font-bold" style={{ color }}>
                          {val > 0 ? (val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val)) : "—"}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">{label}<br />{unit}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── 飲食記錄 ── */}
            <div className="card space-y-3">
              <h2 className="text-sm font-bold text-gray-700">飲食記錄</h2>

              {groupedFood.length === 0 && otherFood.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-3">今日尚無飲食記錄</p>
              ) : (
                <div className="space-y-3">
                  {[
                    ...groupedFood,
                    ...(otherFood.length > 0 ? [{ type: "other", label: "其他", icon: "🍽️", recs: otherFood }] : []),
                  ].map(group => (
                    <div key={group.type}>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="text-base">{group.icon}</span>
                        <span className="text-xs font-bold text-gray-500">{group.label}</span>
                      </div>
                      <div className="space-y-1.5 pl-1">
                        {group.recs.map((r: FoodRecord) => (
                          <div key={r.id} className="bg-gray-50 rounded-2xl px-4 py-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                {isPhotoRecord(r) ? (
                                  <img src={photoUrl(r)}
                                    className="w-full max-h-48 object-cover rounded-xl cursor-pointer"
                                    alt="營養成分表" />
                                ) : r.raw_input ? (
                                  <p className="text-sm text-gray-800 leading-snug line-clamp-2">{r.raw_input}</p>
                                ) : null}
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                  <span className="text-xs text-gray-400">
                                    {format(new Date(r.recorded_at), "HH:mm")}
                                  </span>
                                  {r.calories_kcal != null && r.calories_kcal > 0 && (
                                    <span className="text-xs px-1.5 py-0.5 rounded-full"
                                      style={{ background: "rgba(232,115,90,0.12)", color: "#E8735A" }}>
                                      {Math.round(r.calories_kcal)} kcal
                                    </span>
                                  )}
                                  {r.sodium_mg != null && r.sodium_mg > 0 && (
                                    <span className="text-xs px-1.5 py-0.5 rounded-full"
                                      style={{ background: "rgba(245,166,35,0.12)", color: "#B45309" }}>
                                      鈉 {Math.round(r.sodium_mg)} mg
                                    </span>
                                  )}
                                </div>
                              </div>
                              <button onClick={() => deleteRecord(r.id)} disabled={deletingId === r.id}
                                className="text-gray-300 hover:text-red-400 transition-colors flex-shrink-0 mt-0.5">
                                {deletingId === r.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
