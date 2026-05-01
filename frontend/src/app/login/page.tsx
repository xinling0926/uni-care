"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, Heart, AlertCircle, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";

export default function LoginPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const setPatientId = useAuthStore((s) => s.setPatientId);
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/login", form);
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      setUser(data.user);

      // Restore patientId — pick the first linked patient
      try {
        const { data: patients } = await api.get("/patients/mine");
        if (patients.length > 0) setPatientId(patients[0].id);
      } catch {}

      router.push("/dashboard");
    } catch {
      setError("帳號或密碼錯誤");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="px-6 pt-12 pb-16 relative overflow-hidden" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="relative z-10">
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white">歡迎回來</h1>
              <p className="text-sm mt-1" style={{ color: "#FFFFFFB3" }}>登入 Uni-Care 有你照護系統</p>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-sm" style={{ color: "#FFFFFFB3" }}>因為「有你」在其中才有意義</p>
              <Heart size={22} fill="#E8735A" color="#E8735A" />
            </div>
          </div>
        </div>
      </div>

      {/* Form card */}
      <div className="px-5 -mt-6 relative z-10">
        <div className="card">
          <form onSubmit={handleSubmit} className="space-y-3">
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
                <input className="input pl-10" type="password" placeholder="••••••••" value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-2xl">
                <AlertCircle size={14} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2">
              <button className="btn-primary w-full flex items-center justify-center gap-2" type="submit"
                disabled={loading || !form.email || !form.password}>
                {loading ? <><Loader2 size={16} className="animate-spin" />登入中...</> : "登入"}
              </button>
            </div>
          </form>

          <p className="text-center text-sm text-gray-400 mt-5">
            還沒有帳號？{" "}
            <a href="/register" className="font-semibold hover:underline" style={{ color: "#2D4B7E" }}>建立帳號</a>
          </p>
        </div>
      </div>
    </div>
  );
}
