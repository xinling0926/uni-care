"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";

const FIELDS: [string, string, string][] = [
  ["熱量", "calories_kcal", "kcal"],
  ["鈉",   "sodium_mg",     "mg"],
  ["鉀",   "potassium_mg",  "mg"],
  ["磷",   "phosphorus_mg", "mg"],
  ["蛋白質","protein_g",    "g"],
  ["脂肪", "fat_g",         "g"],
  ["碳水化合物","carbs_g",  "g"],
];

export default function OcrPage() {
  const router = useRouter();
  const { patientId } = useAuthStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setResult(null);
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file || !patientId) return;
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("image", file);
      const { data } = await api.post(`/patients/${patientId}/ocr/nutrition-label`, form, { headers: { "Content-Type": "multipart/form-data" } });
      setResult(data);
    } catch (e: any) {
      setError(e.response?.status === 429 ? "本月 OCR 額度已用盡，下月 1 日重置" : "辨識失敗，請重試");
    } finally {
      setLoading(false);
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
          <h1 className="text-2xl font-bold text-white">掃描營養標示</h1>
        </div>
      </div>

      <div className="px-5 -mt-6 space-y-4 relative z-10">
        <div className="card">
          <p className="text-sm text-gray-500 mb-3">拍攝或上傳包裝背面的「營養成分表」</p>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
          <button className="btn-secondary w-full mb-3" onClick={() => fileRef.current?.click()}>
            📷 選擇圖片
          </button>
          {preview && <img src={preview} className="rounded-2xl w-full object-contain max-h-48 mb-3" alt="preview" />}
          {preview && (
            <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={handleUpload} disabled={loading}>
              {loading ? <><Loader2 size={16} className="animate-spin" />辨識中...</> : "開始辨識"}
            </button>
          )}
          {error && <p className="text-sm mt-2" style={{ color: "#E8735A" }}>{error}</p>}
        </div>

        {result && (
          <div className="card space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-gray-900">辨識結果</h2>
              <span className={`chip ${result.confidence === "low" ? "chip-rose" : "chip-green"}`}>
                {result.confidence === "low" ? "信心低，請確認" : "信心高"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FIELDS.map(([label, key, unit]) =>
                result[key] != null ? (
                  <div key={key} className="bg-gray-50 rounded-2xl p-3">
                    <p className="text-xs text-gray-400">{label}</p>
                    <p className="font-semibold text-gray-800">{result[key]} {unit}</p>
                  </div>
                ) : null
              )}
            </div>
            <p className="text-xs text-gray-400">每份 {result.serving_size_g ? `${result.serving_size_g}g` : "—"}</p>
            <button className="btn-primary w-full" onClick={() => router.push("/food/new")}>
              使用此數據建立紀錄
            </button>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
