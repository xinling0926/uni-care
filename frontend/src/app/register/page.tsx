"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, User, Heart, AlertCircle, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";

const ROLES = [
  { value: "caregiver", label: "主要照護者", desc: "日常照護" },
  { value: "family",    label: "家庭成員",   desc: "關心支援" },
  { value: "patient",   label: "病人本人",   desc: "自我管理" },
];

export default function RegisterPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [form, setForm] = useState({ email: "", password: "", display_name: "", role: "caregiver" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/register", form);
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      if (data.user) setUser(data.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.response?.data?.detail === "DUPLICATE_RECORD" ? "此電子郵件已被使用" : "註冊失敗，請再試一次");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col pb-10" style={{ background: "#F0EDE8" }}>
      {/* Top colored section */}
      <div className="px-6 pt-16 pb-20 relative overflow-hidden" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="absolute bottom-0 right-12 w-28 h-28 rounded-full translate-y-1/2" style={{ background: "#E8735A33" }} />
        <div className="relative z-10">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5"
            style={{ background: "#FFFFFF20" }}>
            <Heart className="text-white" size={26} strokeWidth={2.5} />
          </div>
          <h1 className="text-3xl font-bold text-white">建立帳號</h1>
          <p className="text-sm mt-1.5" style={{ color: "#FFFFFFB3" }}>加入 Uni-Care 照護系統</p>
        </div>
      </div>

      {/* Form card pulled up */}
      <div className="px-5 -mt-10">
        <div className="card">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="label">姓名</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                <input className="input pl-10" placeholder="你的名字" value={form.display_name}
                  onChange={e => setForm(f => ({ ...f, display_name: e.target.value }))} required />
              </div>
            </div>
            <div>
              <label className="label">電子郵件</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                <input className="input pl-10" type="email" placeholder="your@email.com" value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
              </div>
            </div>
            <div>
              <label className="label">密碼</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                <input className="input pl-10" type="password" placeholder="至少 8 個字元" value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required minLength={8} />
              </div>
            </div>
            <div>
              <label className="label">身份</label>
              <div className="grid grid-cols-3 gap-2">
                {ROLES.map(r => (
                  <button type="button" key={r.value} onClick={() => setForm(f => ({ ...f, role: r.value }))}
                    className="p-3 rounded-2xl text-left transition-all duration-150"
                    style={form.role === r.value
                      ? { background: "#2D4B7E", color: "white" }
                      : { background: "#F3F4F6", color: "#4B5563" }}>
                    <p className="text-xs font-semibold">{r.label}</p>
                    <p className="text-[10px] mt-0.5" style={{ color: form.role === r.value ? "rgba(255,255,255,0.6)" : "#9CA3AF" }}>{r.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-2xl">
                <AlertCircle size={14} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2">
              <button className="btn-primary w-full flex items-center justify-center gap-2" type="submit" disabled={loading}>
                {loading ? <><Loader2 size={16} className="animate-spin" />建立中...</> : "建立帳號"}
              </button>
            </div>
          </form>

          <p className="text-center text-sm text-gray-400 mt-5">
            已有帳號？{" "}
            <a href="/login" className="font-semibold hover:underline" style={{ color: "#2D4B7E" }}>登入</a>
          </p>
        </div>
      </div>
    </div>
  );
}
