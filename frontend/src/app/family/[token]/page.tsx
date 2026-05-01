"use client";
import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import MemberIcon from "@/components/ui/MemberIcon";

interface Member {
  id: string;
  role: string;
  display_name: string;
  avatar_emoji: string;
  patient_id: string | null;
  user_id: string | null;
}

export default function FamilySelectPage() {
  const router = useRouter();
  const { token } = useParams<{ token: string }>();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`/qr/${token}/members`)
      .then(r => setMembers(r.data))
      .catch(() => setError("無效的 QR Code 或連結已失效"))
      .finally(() => setLoading(false));
  }, [token]);

  function selectMember(member: Member) {
    sessionStorage.setItem("family_selected_member", JSON.stringify(member));
    router.push(`/family/${token}/pin`);
  }

  return (
    <div className="min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="relative z-10">
          <h1 className="text-2xl font-bold text-white">選擇成員</h1>
          <p className="text-sm mt-1.5" style={{ color: "#FFFFFFB3" }}>請選擇您的身份</p>
        </div>
      </div>

      <div className="px-5 -mt-6 relative z-10 space-y-3">
        {loading && (
          <div className="card flex justify-center py-10">
            <Loader2 size={28} className="animate-spin" style={{ color: "#2D4B7E" }} />
          </div>
        )}

        {error && (
          <div className="card text-center py-8">
            <p className="text-4xl mb-3">❌</p>
            <p className="text-sm text-gray-500">{error}</p>
          </div>
        )}

        {!loading && !error && members.map(member => (
          <button key={member.id} onClick={() => selectMember(member)}
            className="card w-full text-left flex items-center gap-4 hover:shadow-md transition-shadow active:scale-[0.98]">
            <MemberIcon role={member.role} size={24} boxSize={56} />
            <div>
              <p className="font-bold text-gray-800">{member.display_name}</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {member.role === "admin" ? "管理員" : member.role === "caregiver" ? "照護者" : "被照顧者"}
              </p>
            </div>
            <div className="ml-auto text-gray-300 text-lg">›</div>
          </button>
        ))}
      </div>
    </div>
  );
}
