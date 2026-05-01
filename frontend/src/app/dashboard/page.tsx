"use client";
import { useEffect, useState, useRef } from "react";
import { Bell, Utensils, Pill, HeartPulse, Settings2, Loader2, Heart, Camera, Droplets, Scale, CheckCircle2, Sparkles, ChevronDown, BookHeart, ShieldPlus } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";
import BudgetRing from "@/components/modules/BudgetRing";
import { format } from "date-fns";
import { zhTW } from "date-fns/locale";
import { useRouter } from "next/navigation";

interface Budget {
  date: string;
  sodium_remaining: number | null;
  potassium_remaining: number | null;
  water_remaining: number | null;
  calories_remaining: number | null;
  sodium_consumed: number;
  potassium_consumed: number;
  water_consumed: number;
  calories_consumed: number;
  percentages: Record<string, number | null>;
}

interface Alert {
  id: string;
  type: string;
  severity: string;
  message: string;
  is_read: boolean;
  triggered_at: string;
}

function SkeletonBudget() {
  return (
    <div className="grid grid-cols-4 gap-3">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-2">
          <div className="skeleton w-16 h-16 rounded-full" />
          <div className="skeleton w-10 h-2.5" />
        </div>
      ))}
    </div>
  );
}

function autoMealType() {
  const h = new Date().getHours();
  if (h >= 6 && h < 10) return "breakfast";
  if (h >= 10 && h < 14) return "lunch";
  if (h >= 17 && h < 21) return "dinner";
  return "snack";
}

const LOG_SYMPTOMS = ["頭暈", "水腫", "噁心", "胸悶", "食慾不振", "其他"];
const LOG_MOODS = ["😞", "😕", "😐", "🙂", "😊"];
const LOG_PHRASES = ["飲食正常", "水分控制良好", "按時服藥", "精神尚可", "有運動", "無不適", "睡眠良好", "食慾差", "疲倦感明顯"];

const FOOD_ITEMS = [
  "白飯", "稀飯", "吐司", "麵條", "水餃", "饅頭", "地瓜", "南瓜",
  "燙青菜", "高麗菜", "豆腐", "雞蛋", "清蒸魚", "雞肉", "豬肉", "豆漿", "蘋果", "香蕉",
];

const QUANTITY_ITEMS = ["半碗", "一碗", "一份", "兩份", "半份", "一片", "兩片", "一顆", "兩顆", "一杯", "半杯", "少量", "適量"];

export default function DashboardPage() {
  const router = useRouter();
  const { patientId, user, familyName, setPatientId } = useAuthStore();
  const isCaregiver = user?.role === "caregiver";

  const [budget, setBudget] = useState<Budget | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loadingBudget, setLoadingBudget] = useState(true);
  const [activePatientName, setActivePatientName] = useState<string>("");
  const [patients, setPatients] = useState<{ id: string; display_name: string }[]>([]);
  const [showPatientSwitch, setShowPatientSwitch] = useState(false);

  // Nutrition photo
  const nutritionPhotoRef = useRef<HTMLInputElement>(null);
  const [uploadingNutritionPhoto, setUploadingNutritionPhoto] = useState(false);

  // Quick input modals
  const [showBP, setShowBP] = useState(false);
  const [showWeight, setShowWeight] = useState(false);
  const [showWater, setShowWater] = useState(false);
  const [showFood, setShowFood] = useState(false);
  const [foodInput, setFoodInput] = useState("");
  const [foodParsed, setFoodParsed] = useState<any>(null);
  const [foodParsing, setFoodParsing] = useState(false);
  const [foodParseError, setFoodParseError] = useState("");
  const [foodExpanded, setFoodExpanded] = useState(false);
  const [qtyExpanded, setQtyExpanded] = useState(false);
  const [bpForm, setBpForm] = useState({ systolic: "", diastolic: "" });
  const [weightForm, setWeightForm] = useState("");
  const [waterAmount, setWaterAmount] = useState(250);
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickDone, setQuickDone] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);

  // Med modal
  const [showMedModal, setShowMedModal] = useState(false);
  type MedItem = { id: string; name: string; dosage_desc: string | null; schedule_times: string[]; notes: string | null; therapy_course_id: string | null };
  type CourseItem = { id: string; name: string; start_date: string | null; end_date: string | null };
  const [medModalMeds, setMedModalMeds] = useState<MedItem[]>([]);
  const [medModalCourses, setMedModalCourses] = useState<CourseItem[]>([]);
  const [checkedMedIds, setCheckedMedIds] = useState<Set<string>>(new Set());
  const [medConfirming, setMedConfirming] = useState(false);

  // Care modal
  const [showCare, setShowCare] = useState(false);
  const [careForm, setCareForm] = useState({ care_type: "dressing_change", wound_location: "", notes: "" });
  const [careCourses, setCareCourses] = useState<{ id: string; name: string }[]>([]);
  const [careCourseId, setCareCourseId] = useState<string>("");
  const [carePhotoPreview, setCarePhotoPreview] = useState<string | null>(null);
  const carePhotoFileRef = useRef<File | null>(null);
  const careFileInputRef = useRef<HTMLInputElement>(null);

  // Daily log modal
  const [showLog, setShowLog] = useState(false);
  const [logMood, setLogMood] = useState(3);
  const [logSymptoms, setLogSymptoms] = useState<string[]>([]);
  const [logNotes, setLogNotes] = useState("");
  const [logPhrasesExpanded, setLogPhrasesExpanded] = useState(false);
  const [logExistingId, setLogExistingId] = useState<string | null>(null);

  useEffect(() => {
    if (isCaregiver) {
      api.get("/patients/mine").then(r => setPatients(r.data)).catch(() => {});
    }
  }, [isCaregiver]);

  useEffect(() => {
    if (!patientId) { setLoadingBudget(false); return; }
    api.get(`/patients/${patientId}`).then(r => setActivePatientName(r.data.display_name)).catch(() => {});
    api.get(`/patients/${patientId}/budget/today`).then(r => setBudget(r.data)).finally(() => setLoadingBudget(false));
    api.get(`/patients/${patientId}/alerts`, { params: { unread_only: true, limit: 5 } }).then(r => setAlerts(r.data));
    // insights/today 暫停（Gemini 額度）
  }, [patientId]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "早安";
    if (h < 18) return "午安";
    return "晚安";
  })();

  const today = format(new Date(), "M月d日 EEEE", { locale: zhTW });
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const name = user?.display_name ?? "";

  async function saveHealthQuick(fields: Record<string, any>) {
    if (!patientId) return;
    setQuickSaving(true);
    try {
      await api.post(`/patients/${patientId}/health-records`, { date: todayStr, recorded_at: new Date().toISOString(), ...fields });
    } catch (e: any) {
      if (e.response?.data?.detail === "DUPLICATE_RECORD") {
        const res = await api.get(`/patients/${patientId}/health-records`, { params: { start_date: todayStr, end_date: todayStr } });
        const existing = res.data[0];
        if (existing) {
          await api.put(`/health-records/${existing.id}`, {
            date: existing.date,
            systolic_bp: fields.systolic_bp ?? existing.systolic_bp,
            diastolic_bp: fields.diastolic_bp ?? existing.diastolic_bp,
            weight_kg: fields.weight_kg ?? existing.weight_kg,
            mood_score: existing.mood_score,
            symptoms: existing.symptoms ?? [],
            notes: existing.notes,
          });
        }
      } else {
        throw e;
      }
    } finally {
      setQuickSaving(false);
    }
  }

  async function handleSaveBP() {
    if (!bpForm.systolic || !bpForm.diastolic) return;
    try {
      await saveHealthQuick({ systolic_bp: +bpForm.systolic, diastolic_bp: +bpForm.diastolic });
      setShowBP(false);
      setBpForm({ systolic: "", diastolic: "" });
      flash("血壓已記錄 ✓");
    } catch {
      flashError("儲存失敗，請稍後再試");
    }
  }

  async function handleSaveWeight() {
    if (!weightForm) return;
    try {
      await saveHealthQuick({ weight_kg: +weightForm });
      setShowWeight(false);
      setWeightForm("");
      flash("體重已記錄 ✓");
    } catch {
      flashError("儲存失敗，請稍後再試");
    }
  }

  async function saveWater(ml: number) {
    if (!patientId) return;
    setQuickSaving(true);
    try {
      const now = new Date();
      const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().replace("Z", "");
      await api.post(`/patients/${patientId}/food-records`, {
        meal_type: "snack", source: "manual",
        raw_input: `喝水 ${ml}ml`,
        items: [{ food_name: "水", quantity_desc: `${ml}ml`, water_ml: ml }],
        nutrients: { water_ml: ml },
        recorded_at: localISO,
      });
      api.get(`/patients/${patientId}/budget/today`).then(r => setBudget(r.data));
      setShowWater(false);
      flash(`喝水 ${ml}ml 已記錄 ✓`);
    } catch {
      flashError("儲存失敗，請稍後再試");
    } finally {
      setQuickSaving(false);
    }
  }

  async function handleSaveWater() { await saveWater(waterAmount); }

  function switchPatient(id: string, name: string) {
    setPatientId(id);
    setActivePatientName(name);
    setShowPatientSwitch(false);
    setBudget(null);
    setAlerts([]);
    setLoadingBudget(true);
    api.get(`/patients/${id}/budget/today`).then(r => setBudget(r.data)).finally(() => setLoadingBudget(false));
    api.get(`/patients/${id}/alerts`, { params: { unread_only: true, limit: 5 } }).then(r => setAlerts(r.data));
  }

  async function openMedModal() {
    if (!patientId) return;
    const today = new Date().toISOString().slice(0, 10);
    const [medsRes, coursesRes] = await Promise.all([
      api.get(`/patients/${patientId}/medications`),
      api.get(`/patients/${patientId}/therapy-courses`),
    ]);
    const allCourses: CourseItem[] = coursesRes.data;
    const allMeds: MedItem[] = medsRes.data;
    const activeCourseIds = new Set(
      allCourses
        .filter(c => c.start_date && c.start_date <= today && (!c.end_date || c.end_date >= today))
        .map(c => c.id)
    );
    const filteredMeds = allMeds.filter(m => !m.therapy_course_id || activeCourseIds.has(m.therapy_course_id));
    const activeCourses = allCourses.filter(c => activeCourseIds.has(c.id));
    setMedModalMeds(filteredMeds);
    setMedModalCourses(activeCourses);
    setCheckedMedIds(new Set(filteredMeds.map(m => m.id)));
    setShowMedModal(true);
  }

  function toggleCheckedMed(id: string) {
    setCheckedMedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function handleConfirmMeds() {
    if (checkedMedIds.size === 0) return;
    setMedConfirming(true);
    try {
      await Promise.all(Array.from(checkedMedIds).map(id => api.post(`/medications/${id}/quick-confirm`)));
      setShowMedModal(false);
      flash(`已確認 ${checkedMedIds.size} 項服藥 ✓`);
    } catch {
      flashError("儲存失敗，請稍後再試");
    } finally {
      setMedConfirming(false);
    }
  }

  async function handleSaveCare() {
    if (!patientId) return;
    setQuickSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      let photo_url: string | null = null;
      if (carePhotoFileRef.current) {
        const form = new FormData();
        form.append("image", carePhotoFileRef.current);
        const { data: up } = await api.post("/upload/photo", form, { headers: { "Content-Type": "multipart/form-data" } });
        photo_url = up.url;
      }
      await api.post(`/patients/${patientId}/wound-records`, {
        date: today,
        care_type: careForm.care_type,
        wound_location: careForm.wound_location || null,
        notes: careForm.notes || null,
        photo_url,
        therapy_course_id: careCourseId || null,
      });
      setShowCare(false);
      setCareForm({ care_type: "dressing_change", wound_location: "", notes: "" });
      setCarePhotoPreview(null);
      carePhotoFileRef.current = null;
      flash("護理記錄已儲存 ✓");
    } catch {
      flashError("儲存失敗，請稍後再試");
    } finally {
      setQuickSaving(false);
    }
  }

  async function openLog() {
    setLogMood(3); setLogSymptoms([]); setLogNotes(""); setLogExistingId(null); setLogPhrasesExpanded(false);
    if (patientId) {
      const today = new Date().toISOString().slice(0, 10);
      api.get(`/patients/${patientId}/health-records`, { params: { start_date: today, end_date: today } })
        .then(r => {
          const rec = r.data.find((x: any) => x.mood_score !== null);
          if (!rec) return;
          setLogExistingId(rec.id);
          setLogMood(rec.mood_score ?? 3);
          setLogSymptoms(rec.symptoms ?? []);
          setLogNotes(rec.notes ?? "");
        }).catch(() => {});
    }
    setShowLog(true);
  }

  async function saveLog() {
    if (!patientId) return;
    setQuickSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const body = { date: today, mood_score: logMood, symptoms: logSymptoms, notes: logNotes || null };
      if (logExistingId) {
        await api.put(`/health-records/${logExistingId}`, body);
      } else {
        const r = await api.post(`/patients/${patientId}/health-records`, { ...body, recorded_at: new Date().toISOString() });
        setLogExistingId(r.data.id);
      }
      setShowLog(false);
      flash("日誌已記錄 ✓");
    } catch {
      flashError("儲存失敗，請稍後再試");
    } finally {
      setQuickSaving(false);
    }
  }

  function flash(msg: string) {
    setQuickDone(msg);
    setTimeout(() => setQuickDone(null), 2500);
  }

  function flashError(msg: string) {
    setQuickError(msg);
    setTimeout(() => setQuickError(null), 3000);
  }

  async function saveNutritionPhoto(file: File) {
    if (!patientId) return;
    setUploadingNutritionPhoto(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const { data: up } = await api.post("/upload/photo", form, { headers: { "Content-Type": "multipart/form-data" } });
      const now = new Date();
      const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().replace("Z", "");
      await api.post(`/patients/${patientId}/food-records`, {
        meal_type: autoMealType(), source: "manual",
        raw_input: `[photo]${up.url}`,
        items: [], nutrients: {},
        recorded_at: localISO,
      });
      flash("照片已儲存 ✓");
    } catch {
      flashError("儲存失敗，請稍後再試");
    } finally {
      setUploadingNutritionPhoto(false);
      if (nutritionPhotoRef.current) nutritionPhotoRef.current.value = "";
    }
  }

  async function saveFoodRecord(items: any[], nutrients: any, rawInput: string, source = "manual") {
    if (!patientId) return;
    setQuickSaving(true);
    try {
      const now = new Date();
      const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().replace("Z", "");
      await api.post(`/patients/${patientId}/food-records`, {
        meal_type: autoMealType(), source, raw_input: rawInput,
        items, nutrients, recorded_at: localISO,
      });
      api.get(`/patients/${patientId}/budget/today`).then(r => setBudget(r.data));
      setShowFood(false);
      setFoodInput("");
      setFoodParsed(null);
      flash("飲食已記錄 ✓");
    } catch {
      flashError("儲存失敗，請稍後再試");
    } finally {
      setQuickSaving(false);
    }
  }

  function appendFood(food: string) {
    setFoodInput(prev => prev ? `${prev}、${food}` : food);
    setFoodParsed(null);
    setFoodParseError("");
  }

  function appendQty(qty: string) {
    setFoodInput(prev => `${prev}${qty}`);
    setFoodParsed(null);
    setFoodParseError("");
  }

  async function parseFoodInput() {
    if (!foodInput.trim() || !patientId) return;
    setFoodParsing(true);
    setFoodParsed(null);
    setFoodParseError("");
    try {
      const { data } = await api.post(`/patients/${patientId}/food-records/parse`, {
        raw_input: foodInput, meal_type: autoMealType(),
      });
      setFoodParsed(data);
    } catch (e: any) {
      setFoodParseError(e.response?.data?.detail === "AI_QUOTA_EXCEEDED"
        ? "AI 解析額度已達上限，請稍後再試"
        : "解析失敗，請再試一次");
    } finally {
      setFoodParsing(false);
    }
  }

  const QUICK_TILES = [
    {
      label: "營養", sub: "營養成分表", icon: uploadingNutritionPhoto ? <Loader2 size={24} className="animate-spin" /> : <Camera size={24} strokeWidth={1.8} />,
      color: "#0ABAB5", bg: "#0ABAB51A", action: () => nutritionPhotoRef.current?.click(),
    },
    {
      label: "血壓", sub: "快速輸入", icon: <HeartPulse size={24} strokeWidth={1.8} />,
      color: "#E8735A", bg: "#E8735A1A", action: () => { setBpForm({ systolic: "", diastolic: "" }); setShowBP(true); },
    },
    {
      label: "體重", sub: "快速輸入", icon: <Scale size={24} strokeWidth={1.8} />,
      color: "#2D4B7E", bg: "#2D4B7E1A", action: () => { setWeightForm(""); setShowWeight(true); },
    },
    {
      label: "喝水", sub: "快速記錄", icon: <Droplets size={24} strokeWidth={1.8} />,
      color: "#0ABAB5", bg: "#0ABAB51A", action: () => setShowWater(true),
    },
    {
      label: "服藥", sub: "確認服藥", icon: <Pill size={24} strokeWidth={1.8} />,
      color: "#E8735A", bg: "#E8735A1A", action: openMedModal,
    },
    {
      label: "飲食", sub: "新增記錄", icon: <Utensils size={24} strokeWidth={1.8} />,
      color: "#2D4B7E", bg: "#2D4B7E1A", action: () => { setFoodInput(""); setFoodParsed(null); setFoodParseError(""); setFoodExpanded(false); setQtyExpanded(false); setShowFood(true); },
    },
    {
      label: "日誌", sub: "今日記錄", icon: <BookHeart size={24} strokeWidth={1.8} />,
      color: "#0ABAB5", bg: "#0ABAB51A", action: openLog,
    },
    {
      label: "護理", sub: "新增記錄", icon: <ShieldPlus size={24} strokeWidth={1.8} />,
      color: "#E8735A", bg: "#E8735A1A", action: () => {
        setCareForm({ care_type: "dressing_change", wound_location: "", notes: "" });
        setCarePhotoPreview(null); carePhotoFileRef.current = null;
        if (patientId) {
          api.get(`/patients/${patientId}/therapy-courses`).then(r => {
            setCareCourses(r.data);
            setCareCourseId(r.data[0]?.id ?? "");
          }).catch(() => {});
        }
        setShowCare(true);
      },
    },
  ];

  const anyModal = showBP || showWeight || showWater || showFood || showPatientSwitch || showLog || showCare || showMedModal;

  const COURSE_COLORS = [
    "rgba(45,75,126,0.75)", "rgba(10,186,181,0.75)", "rgba(232,115,90,0.75)",
    "rgba(139,92,246,0.75)", "rgba(236,72,153,0.75)",
  ];
  const medCourseMap = Object.fromEntries(medModalCourses.map((c, i) => [c.id, { name: c.name, color: COURSE_COLORS[i % COURSE_COLORS.length] }]));

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Hidden nutrition photo input */}
      <input ref={nutritionPhotoRef} type="file" accept="image/*" capture="environment"
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) saveNutritionPhoto(f); }} />

      {/* Hero Banner */}
      <div className="relative overflow-hidden px-5 pt-12 pb-20" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="absolute bottom-0 right-12 w-28 h-28 rounded-full translate-y-1/2" style={{ background: "#E8735A33" }} />

        <div className="flex justify-between items-start relative z-10">
          <div>
            <p className="text-sm mb-2" style={{ color: "#FFFFFF80" }}>{today}</p>
            <h1 className="text-3xl font-bold text-white leading-tight flex items-center gap-2 flex-wrap">
              {greeting}
              {name ? (
                <>，<span style={{ fontFamily: "'Ma Shan Zheng', cursive", fontWeight: 400, fontSize: "2rem" }}>{name}</span></>
              ) : ""}
              <Heart size={22} fill="#E8735A" color="#E8735A" />
            </h1>
            {familyName && (
              <p className="text-xs mt-1.5 font-medium tracking-wide" style={{ color: "#FFFFFF60" }}>［{familyName}］</p>
            )}
            <p className="text-sm mt-1" style={{ color: "#FFFFFFB3" }}>今天過得好嗎？</p>
          </div>

          <div className="flex flex-col items-end justify-between self-stretch">
            <div className="flex items-center gap-2">
              {user?.role === "caregiver" && (
                <button onClick={() => router.push("/admin")} className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
                  <Settings2 size={20} className="text-white" />
                </button>
              )}
              <a href="/alerts" className="relative p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
                <Bell size={20} className="text-white" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 text-white text-[10px] rounded-full w-5 h-5 flex items-center justify-center font-bold"
                    style={{ background: "#E8735A" }}>
                    {alerts.length}
                  </span>
                )}
              </a>
            </div>
            {activePatientName && (
              <button
                onClick={() => isCaregiver && patients.length > 1 && setShowPatientSwitch(true)}
                className="flex items-center gap-1 text-base font-semibold tracking-wide px-3 py-1.5 rounded-2xl"
                style={{ background: "#FFFFFF15", color: "#FFFFFFCC" }}>
                {activePatientName}
                {isCaregiver && patients.length > 1 && (
                  <ChevronDown size={13} style={{ color: "#FFFFFF80" }} />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-5 -mt-10 space-y-4 relative z-10">



        {alerts.length > 0 && (
          <div className="space-y-3">
            {alerts.map(a => (
              <div key={a.id} className="card">
                <span className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: a.severity === "high" ? "#E8735A" : "#B07A30" }}>
                  {a.severity === "high" ? "🚨 緊急警示" : "⚠️ 注意事項"}
                </span>
                <p className="text-sm text-gray-700 leading-relaxed mt-2">{a.message}</p>
              </div>
            ))}
          </div>
        )}

        {/* 今日營養額度 */}
        <div className="card">
          <h2 className="text-base font-bold text-gray-800 mb-4">今日營養額度</h2>
          {loadingBudget ? <SkeletonBudget /> : budget ? (
            <div className="grid grid-cols-4 gap-2">
              <BudgetRing label="鈉"   pct={budget.percentages.sodium}    remaining={budget.sodium_remaining}    consumed={budget.sodium_consumed}    unit="mg"   />
              <BudgetRing label="鉀"   pct={budget.percentages.potassium} remaining={budget.potassium_remaining} consumed={budget.potassium_consumed} unit="mg"   />
              <BudgetRing label="水分" pct={budget.percentages.water}     remaining={budget.water_remaining}     consumed={budget.water_consumed}     unit="ml"   />
              <BudgetRing label="熱量" pct={budget.percentages.calories}  remaining={budget.calories_remaining}  consumed={budget.calories_consumed}  unit="kcal" />
            </div>
          ) : (
            <p className="text-sm text-gray-400 text-center py-4">
              {user?.role === "caregiver" ? "點擊右上角 ⚙️ 前往設定，新增被照顧者" : "今日尚無飲食記錄"}
            </p>
          )}
        </div>

        {/* 便捷輸入 */}
        <div>
          <h2 className="text-base font-bold text-gray-800 mb-2.5 px-1">便捷輸入</h2>
          <div className="grid grid-cols-3 gap-3">
            {QUICK_TILES.map(({ label, icon, color, bg, action }) => (
              <button key={label} onClick={action}
                className="card flex flex-col items-center gap-2 py-4 active:scale-95 transition-all duration-150">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: bg, color }}>
                  {icon}
                </div>
                <p className="text-sm font-bold text-gray-800">{label}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Toast */}
      {quickDone && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-5 py-3 rounded-2xl shadow-lg text-white text-sm font-semibold"
          style={{ background: "#2D4B7E" }}>
          <CheckCircle2 size={16} />
          {quickDone}
        </div>
      )}
      {quickError && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-5 py-3 rounded-2xl shadow-lg text-white text-sm font-semibold"
          style={{ background: "#E8735A" }}>
          {quickError}
        </div>
      )}

      {/* Modal: 血壓 */}
      {showBP && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowBP(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#E8735A1A" }}>
                <HeartPulse size={20} style={{ color: "#E8735A" }} />
              </div>
              <h3 className="font-bold text-gray-900 text-lg">快速輸入血壓</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">收縮壓（高壓）</label>
                <div className="relative">
                  <input className="input text-right pr-14" type="number" inputMode="numeric" placeholder="120"
                    value={bpForm.systolic} onChange={e => setBpForm(f => ({ ...f, systolic: e.target.value }))} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">mmHg</span>
                </div>
              </div>
              <div>
                <label className="label">舒張壓（低壓）</label>
                <div className="relative">
                  <input className="input text-right pr-14" type="number" inputMode="numeric" placeholder="80"
                    value={bpForm.diastolic} onChange={e => setBpForm(f => ({ ...f, diastolic: e.target.value }))} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">mmHg</span>
                </div>
              </div>
            </div>
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={handleSaveBP} disabled={quickSaving || !bpForm.systolic || !bpForm.diastolic}
              style={{ background: "#E8735A" }}>
              {quickSaving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "確認記錄"}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 體重 */}
      {showWeight && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowWeight(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#2D4B7E1A" }}>
                <Scale size={20} style={{ color: "#2D4B7E" }} />
              </div>
              <h3 className="font-bold text-gray-900 text-lg">快速輸入體重</h3>
            </div>
            <div className="relative">
              <input className="input text-right pr-10" type="number" inputMode="decimal" step="0.1" placeholder="65.0"
                value={weightForm} onChange={e => setWeightForm(e.target.value)} />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">kg</span>
            </div>
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={handleSaveWeight} disabled={quickSaving || !weightForm}>
              {quickSaving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "確認記錄"}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 喝水 */}
      {showWater && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowWater(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#0ABAB51A" }}>
                <Droplets size={20} style={{ color: "#0ABAB5" }} />
              </div>
              <h3 className="font-bold text-gray-900 text-lg">快速記錄喝水</h3>
            </div>

            {/* 快捷按鈕（點即儲存） */}
            <div className="grid grid-cols-4 gap-1.5">
              {[30, 50, 100, 150, 200, 250, 300, 500].map(ml => (
                <button key={ml} onClick={() => saveWater(ml)} disabled={quickSaving}
                  className="py-2 rounded-xl text-xs font-bold transition-all active:scale-95"
                  style={{ background: "#0ABAB51A", color: "#0ABAB5" }}>
                  {ml}
                  <span className="block text-[9px] font-normal opacity-70">ml</span>
                </button>
              ))}
            </div>

            {/* 滑桿 */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-gray-400">自訂</span>
                <span className="text-base font-bold tabular-nums" style={{ color: "#0ABAB5" }}>
                  {waterAmount} <span className="text-sm font-normal text-gray-400">ml</span>
                </span>
                <span className="w-8" />
              </div>
              <input
                type="range" min={50} max={1000} step={10}
                value={waterAmount}
                onChange={e => setWaterAmount(Number(e.target.value))}
                className="w-full h-2 rounded-full appearance-none cursor-pointer"
                style={{
                  accentColor: "#0ABAB5",
                  background: `linear-gradient(to right, #0ABAB5 ${((waterAmount - 50) / 950) * 100}%, #E5E7EB ${((waterAmount - 50) / 950) * 100}%)`,
                }}
              />
              <div className="flex justify-between px-0.5">
                {[100, 250, 500, 750, 1000].map(v => (
                  <span key={v} className="text-[9px] text-gray-300">{v}</span>
                ))}
              </div>
            </div>

            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={handleSaveWater} disabled={quickSaving}
              style={{ background: "#0ABAB5", opacity: 0.8 }}>
              {quickSaving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : `確認記錄 ${waterAmount} ml`}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 切換被照顧者 */}
      {showPatientSwitch && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowPatientSwitch(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-3"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <h3 className="font-bold text-gray-900 text-lg">切換被照顧者</h3>
            <div className="space-y-2">
              {patients.map(p => (
                <button key={p.id} onClick={() => switchPatient(p.id, p.display_name)}
                  className="w-full flex items-center justify-between p-4 rounded-2xl transition-all active:scale-[0.98]"
                  style={p.id === patientId
                    ? { background: "#2D4B7E1A", border: "1.5px solid #2D4B7E" }
                    : { background: "#F9FAFB", border: "1.5px solid transparent" }}>
                  <span className="font-semibold text-gray-800">{p.display_name}</span>
                  {p.id === patientId && <CheckCircle2 size={18} style={{ color: "#2D4B7E" }} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: 飲食 */}
      {showFood && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowFood(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))", maxHeight: "88vh", overflowY: "auto" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#2D4B7E1A" }}>
                <Utensils size={20} style={{ color: "#2D4B7E" }} />
              </div>
              <h3 className="font-bold text-gray-900 text-lg">便捷飲食記錄</h3>
            </div>

            {/* 食物選項 */}
            <div>
              <p className="text-xs text-gray-400 mb-1.5">食物</p>
              <div className="flex flex-wrap gap-1.5">
                {(foodExpanded ? FOOD_ITEMS : FOOD_ITEMS.slice(0, 8)).map(f => (
                  <button key={f} onClick={() => appendFood(f)}
                    className="px-2.5 py-1 rounded-lg text-xs text-gray-600 border border-gray-200 active:scale-95 transition-all bg-white">
                    {f}
                  </button>
                ))}
                <button onClick={() => setFoodExpanded(v => !v)}
                  className="px-2.5 py-1 rounded-lg text-xs text-gray-400 border border-dashed border-gray-200 bg-white">
                  {foodExpanded ? "收合" : `更多 +${FOOD_ITEMS.length - 8}`}
                </button>
              </div>
            </div>

            {/* 份量選項 */}
            <div>
              <p className="text-xs text-gray-400 mb-1.5">份量</p>
              <div className="flex flex-wrap gap-1.5">
                {(qtyExpanded ? QUANTITY_ITEMS : QUANTITY_ITEMS.slice(0, 6)).map(q => (
                  <button key={q} onClick={() => appendQty(q)}
                    className="px-2.5 py-1 rounded-lg text-xs text-gray-600 border border-gray-200 active:scale-95 transition-all bg-white">
                    {q}
                  </button>
                ))}
                <button onClick={() => setQtyExpanded(v => !v)}
                  className="px-2.5 py-1 rounded-lg text-xs text-gray-400 border border-dashed border-gray-200 bg-white">
                  {qtyExpanded ? "收合" : `更多 +${QUANTITY_ITEMS.length - 6}`}
                </button>
              </div>
            </div>

            {/* 文字區塊 + AI 解析 */}
            <div>
              <textarea className="input h-16 resize-none text-sm"
                placeholder="點選食物與份量，或直接輸入描述"
                value={foodInput}
                onChange={e => { setFoodInput(e.target.value); setFoodParsed(null); setFoodParseError(""); }} />
              <button className="btn-primary mt-2 w-full flex items-center justify-center gap-2 text-sm"
                onClick={parseFoodInput} disabled={foodParsing || !foodInput.trim()}
                style={{ background: "#2D4B7E" }}>
                {foodParsing
                  ? <><Loader2 size={14} className="animate-spin" />AI 解析中...</>
                  : <><Sparkles size={14} />解析食物內容</>}
              </button>
              {foodParseError && (
                <div className="mt-1.5 space-y-1.5">
                  <p className="text-xs text-center" style={{ color: "#E8735A" }}>{foodParseError}</p>
                  <button className="w-full py-2 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1"
                    style={{ background: "rgba(107,114,128,0.7)" }}
                    onClick={() => saveFoodRecord([], {}, foodInput, "manual")}
                    disabled={quickSaving || !foodInput.trim()}>
                    {quickSaving ? <><Loader2 size={12} className="animate-spin" />儲存中...</> : "直接儲存文字記錄"}
                  </button>
                </div>
              )}
            </div>

            {/* 解析結果 */}
            {foodParsed && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  {foodParsed.items.map((item: any, i: number) => (
                    <div key={i} className={`flex justify-between items-center text-xs p-2.5 rounded-xl ${item.is_flagged ? "bg-rose-50" : "bg-gray-50"}`}>
                      <span className={item.is_flagged ? "text-rose-600 font-semibold" : "text-gray-700"}>
                        {item.is_flagged && "⚠️ "}{item.food_name} {item.quantity_desc ?? ""}
                      </span>
                      {item.sodium_mg && <span className="chip chip-amber text-[10px]">{item.sodium_mg}mg 鈉</span>}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { key: "calories_kcal", label: "熱量", unit: "kcal" },
                    { key: "sodium_mg",     label: "鈉",   unit: "mg" },
                    { key: "potassium_mg",  label: "鉀",   unit: "mg" },
                    { key: "water_ml",      label: "水分", unit: "ml" },
                  ].map(({ key, label, unit }) => (
                    <div key={key} className="bg-gray-50 rounded-xl p-2 text-center">
                      <p className="text-xs font-bold text-gray-800">{foodParsed.totals[key] != null ? foodParsed.totals[key] : "—"}</p>
                      <p className="text-[9px] text-gray-400 mt-0.5">{label}<br />{unit}</p>
                    </div>
                  ))}
                </div>
                <button className="btn-primary w-full flex items-center justify-center gap-2"
                  onClick={() => saveFoodRecord(foodParsed.items, foodParsed.totals, foodInput, "text")}
                  disabled={quickSaving}
                  style={{ background: "#2D4B7E", opacity: 0.8 }}>
                  {quickSaving
                    ? <><Loader2 size={16} className="animate-spin" />儲存中...</>
                    : <><CheckCircle2 size={16} />確認儲存</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: 每日日誌 */}
      {showLog && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowLog(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))", maxHeight: "88vh", overflowY: "auto" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#0ABAB51A" }}>
                <BookHeart size={20} style={{ color: "#0ABAB5" }} />
              </div>
              <h3 className="font-bold text-gray-900 text-lg">今日日誌</h3>
            </div>

            {/* 情緒 */}
            <div>
              <p className="text-sm font-semibold text-gray-600 mb-2">今日精神狀態</p>
              <div className="flex justify-around">
                {LOG_MOODS.map((emoji, i) => (
                  <button key={i} onClick={() => setLogMood(i + 1)}
                    className={`text-2xl transition-all duration-150 ${logMood === i + 1 ? "scale-125" : "opacity-40"}`}>
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* 症狀 */}
            <div>
              <p className="text-sm font-semibold text-gray-600 mb-2">不適症狀</p>
              <div className="flex flex-wrap gap-2">
                {LOG_SYMPTOMS.map(s => (
                  <button key={s} onClick={() => setLogSymptoms(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])}
                    className="px-3 py-1.5 rounded-full text-sm transition-all duration-150"
                    style={logSymptoms.includes(s)
                      ? { background: "#E8735A1A", color: "#E8735A", fontWeight: 600, border: "1.5px solid #E8735A" }
                      : { color: "#6B7280", border: "1px solid #E5E7EB" }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* 備註 + 常用語 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-gray-600">備註</p>
                <button className="text-xs font-medium" style={{ color: "#0ABAB5" }}
                  onClick={() => setLogPhrasesExpanded(v => !v)}>
                  {logPhrasesExpanded ? "收起 ▲" : "常用語 ▼"}
                </button>
              </div>
              {logPhrasesExpanded && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {LOG_PHRASES.map(p => (
                    <button key={p} onClick={() => setLogNotes(prev => prev ? prev + "、" + p : p)}
                      className="px-2.5 py-1 rounded-lg text-xs text-gray-600 border border-gray-200 active:scale-95 transition-all bg-white">
                      {p}
                    </button>
                  ))}
                </div>
              )}
              <textarea className="input w-full h-20 resize-none" placeholder="其他想記錄的事..."
                value={logNotes} onChange={e => setLogNotes(e.target.value)} />
            </div>

            <button className="btn-primary w-full flex items-center justify-center gap-2"
              style={{ background: "rgba(10,186,181,0.8)" }}
              onClick={saveLog} disabled={quickSaving}>
              {quickSaving
                ? <><Loader2 size={16} className="animate-spin" />儲存中...</>
                : <><CheckCircle2 size={16} />{logExistingId ? "更新日誌" : "儲存日誌"}</>}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 服藥確認 */}
      {showMedModal && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowMedModal(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))", maxHeight: "85vh", overflowY: "auto" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#E8735A1A" }}>
                  <Pill size={20} style={{ color: "#E8735A" }} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-lg">確認服藥</h3>
                  <p className="text-xs text-gray-400">{new Date().toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })} · 勾選本次服用項目</p>
                </div>
              </div>
              <button className="text-xs text-gray-400 underline"
                onClick={() => setCheckedMedIds(prev => prev.size === medModalMeds.length ? new Set() : new Set(medModalMeds.map(m => m.id)))}>
                {checkedMedIds.size === medModalMeds.length ? "取消全選" : "全選"}
              </button>
            </div>

            {medModalMeds.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">目前無進行中療程的藥品</p>
            ) : (
              <div className="space-y-2">
                {medModalMeds.map(med => {
                  const course = med.therapy_course_id ? medCourseMap[med.therapy_course_id] : null;
                  const checked = checkedMedIds.has(med.id);
                  return (
                    <button key={med.id} onClick={() => toggleCheckedMed(med.id)}
                      className="w-full flex items-start gap-3 rounded-2xl px-4 py-3 text-left transition-all"
                      style={checked
                        ? { background: "rgba(232,115,90,0.08)", border: "1.5px solid rgba(232,115,90,0.4)" }
                        : { background: "#F9FAFB", border: "1.5px solid transparent" }}>
                      <div className="mt-0.5 w-5 h-5 rounded-md flex-shrink-0 flex items-center justify-center border-2 transition-all"
                        style={checked
                          ? { background: "rgba(232,115,90,0.8)", borderColor: "rgba(232,115,90,0.8)" }
                          : { borderColor: "#D1D5DB" }}>
                        {checked && <span className="text-white text-xs font-bold">✓</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-gray-800">{med.name}</p>
                        {(med.dosage_desc || med.schedule_times.length > 0) && (
                          <p className="text-xs text-gray-400 mt-0.5">
                            {[med.dosage_desc, med.schedule_times.join("、")].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        {med.notes && <p className="text-xs mt-0.5" style={{ color: "#92400E" }}>⚠ {med.notes}</p>}
                      </div>
                      {course && (
                        <span className="text-xs px-2 py-0.5 rounded-full text-white flex-shrink-0 mt-0.5"
                          style={{ background: course.color }}>
                          {course.name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <button className="btn-primary w-full flex items-center justify-center gap-2"
              style={{ background: "rgba(232,115,90,0.8)" }}
              onClick={handleConfirmMeds}
              disabled={medConfirming || checkedMedIds.size === 0}>
              {medConfirming
                ? <><Loader2 size={16} className="animate-spin" />確認中...</>
                : <><CheckCircle2 size={16} />確認服藥（{checkedMedIds.size} 項）</>}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 護理記錄 */}
      {showCare && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => { setShowCare(false); setCarePhotoPreview(null); carePhotoFileRef.current = null; }}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-4"
            style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "#E8735A1A" }}>
                <ShieldPlus size={20} style={{ color: "#E8735A" }} />
              </div>
              <h3 className="font-bold text-gray-900 text-lg">快速護理記錄</h3>
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-600 mb-2">護理類型</p>
              <div className="flex gap-2">
                {([["dressing_change", "換藥"], ["observation", "觀察記錄"]] as const).map(([v, l]) => (
                  <button key={v} onClick={() => setCareForm(f => ({ ...f, care_type: v }))}
                    className="flex-1 py-2 rounded-xl text-sm font-semibold transition-all"
                    style={careForm.care_type === v
                      ? { background: "rgba(232,115,90,0.8)", color: "#fff" }
                      : { color: "#6B7280", border: "1px solid #E5E7EB" }}>
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {careCourses.length > 0 && (
              <div>
                <label className="text-sm font-semibold text-gray-600 mb-1.5 block">療程</label>
                <select className="input" value={careCourseId} onChange={e => setCareCourseId(e.target.value)}>
                  <option value="">不分類</option>
                  {careCourses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className="text-sm font-semibold text-gray-600 mb-1.5 block">傷口位置（選填）</label>
              <input className="input" placeholder="例：左腳踝外側"
                value={careForm.wound_location}
                onChange={e => setCareForm(f => ({ ...f, wound_location: e.target.value }))} />
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-600 mb-1.5 block">備註（選填）</label>
              <textarea className="input resize-none" rows={2} placeholder="傷口狀況描述..."
                value={careForm.notes}
                onChange={e => setCareForm(f => ({ ...f, notes: e.target.value }))} />
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-600 mb-1.5 block">拍照記錄（選填）</label>
              <input ref={careFileInputRef} type="file" accept="image/*" capture="environment"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  carePhotoFileRef.current = file;
                  setCarePhotoPreview(URL.createObjectURL(file));
                }} />
              <button type="button" className="btn-secondary w-full"
                onClick={() => careFileInputRef.current?.click()}>
                <Camera size={15} className="inline mr-1" />
                {carePhotoPreview ? "重新拍攝" : "拍照 / 上傳"}
              </button>
              {carePhotoPreview && (
                <img src={carePhotoPreview} className="mt-2 rounded-2xl w-full max-h-40 object-cover" alt="preview" />
              )}
            </div>

            <button className="btn-primary w-full flex items-center justify-center gap-2"
              style={{ background: "rgba(232,115,90,0.8)" }}
              onClick={handleSaveCare} disabled={quickSaving}>
              {quickSaving
                ? <><Loader2 size={16} className="animate-spin" />儲存中...</>
                : <><CheckCircle2 size={16} />儲存護理記錄</>}
            </button>
          </div>
        </div>
      )}

      {!anyModal && <BottomNav />}
    </div>
  );
}
