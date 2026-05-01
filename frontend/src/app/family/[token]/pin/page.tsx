"use client";
import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { Delete, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import MemberIcon from "@/components/ui/MemberIcon";

const KEYS = ["1","2","3","4","5","6","7","8","9","","0","⌫"];

export default function FamilyPinPage() {
  const router = useRouter();
  const { token } = useParams<{ token: string }>();
  const { setUser, setPatientId, setFamilyName, setMemberId, setFamilyId } = useAuthStore();
  const [member, setMember] = useState<any>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const PIN_LENGTH = 4;

  useEffect(() => {
    const stored = sessionStorage.getItem("family_selected_member");
    if (!stored) { router.replace(`/family/${token}`); return; }
    setMember(JSON.parse(stored));
  }, [token]);

  async function submitPin(fullPin: string) {
    if (!member) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post(`/qr/${token}/verify`, {
        member_id: member.id,
        pin: fullPin,
      });
      localStorage.setItem("access_token", data.access_token);
      if (data.patient_id) setPatientId(data.patient_id);
      if (data.family_name) setFamilyName(data.family_name);
      if (data.family_id) setFamilyId(data.family_id);
      setMemberId(data.member.id);
      setUser({
        id: member.user_id ?? member.id,
        email: "",
        display_name: data.member.display_name,
        role: data.member.role === "patient" ? "patient" : "family",
      });
      sessionStorage.removeItem("family_selected_member");
      router.replace("/dashboard");
    } catch (e: any) {
      const detail = e.response?.data?.detail ?? "";
      if (detail.startsWith("PIN_LOCKED:")) {
        setError(`錯誤次數過多，請 ${detail.split(":")[1]} 分鐘後再試`);
      } else {
        setError("PIN 碼錯誤，請重試");
      }
      setPin("");
    } finally {
      setLoading(false);
    }
  }

  function pressKey(k: string) {
    if (loading) return;
    if (k === "⌫") { setPin(p => p.slice(0, -1)); setError(""); return; }
    if (k === "") return;
    const next = pin + k;
    if (next.length > PIN_LENGTH) return;
    setPin(next);
    if (next.length === PIN_LENGTH) submitPin(next);
  }

  if (!member) return null;

  return (
    <div className="min-h-screen max-w-lg mx-auto flex flex-col" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="relative z-10">
          <h1 className="text-2xl font-bold text-white">輸入 PIN 碼</h1>
          <p className="text-sm mt-1.5" style={{ color: "#FFFFFFB3" }}>歡迎，{member.display_name}</p>
        </div>
      </div>

      <div className="px-5 -mt-6 relative z-10 flex flex-col items-center gap-8">
        <div className="card w-full flex flex-col items-center gap-6">

          {/* Avatar */}
          <div className="mt-2">
            <MemberIcon role={member.role} size={28} boxSize={64} />
          </div>

          {/* PIN dots */}
          <div className="flex gap-4">
            {[...Array(PIN_LENGTH)].map((_, i) => (
              <div key={i} className="w-4 h-4 rounded-full transition-all duration-150"
                style={{ background: i < pin.length ? "#2D4B7E" : "#E5E7EB" }} />
            ))}
          </div>

          {error && <p className="text-sm text-center" style={{ color: "#E8735A" }}>{error}</p>}
          {loading && <Loader2 size={20} className="animate-spin" style={{ color: "#2D4B7E" }} />}

          {/* Numpad */}
          <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
            {KEYS.map((k, i) => (
              k === "" ? <div key={i} /> :
              <button key={i} onClick={() => pressKey(k)} disabled={loading}
                className="h-16 rounded-2xl text-xl font-semibold flex items-center justify-center transition-all duration-100 active:scale-95"
                style={{ background: k === "⌫" ? "#F3F4F6" : "#FFFFFF", color: "#2D4B7E", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                {k === "⌫" ? <Delete size={20} /> : k}
              </button>
            ))}
          </div>

          <button className="text-sm text-gray-400 pb-2"
            onClick={() => { router.back(); setPin(""); }}>
            ← 返回選擇成員
          </button>
        </div>
      </div>
    </div>
  );
}
