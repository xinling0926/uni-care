"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft, Users, Gauge, ChevronRight } from "lucide-react";
import BottomNav from "@/components/layout/BottomNav";

const ADMIN_ITEMS = [
  {
    href: "/admin/family",
    Icon: Users,
    label: "被照顧者管理",
    sub: "新增被照顧者、QR Code、照護成員",
    color: "#2D4B7E",
  },
  {
    href: "/patient/settings",
    Icon: Gauge,
    label: "營養限額設定",
    sub: "每日鈉、鉀、磷、水分、熱量上限及健康警示",
    color: "#E8735A",
  },
];

export default function AdminPage() {
  const router = useRouter();

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center gap-3 relative z-10">
          <button onClick={() => router.push("/dashboard")}
            className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
            <ArrowLeft size={18} className="text-white" />
          </button>
          <h1 className="text-2xl font-bold text-white">設定</h1>
        </div>
      </div>

      <div className="px-5 -mt-6 relative z-10 space-y-3">
        {ADMIN_ITEMS.map(({ href, Icon, label, sub, color }) => (
          <button key={href} onClick={() => router.push(href)}
            className="card w-full flex items-center gap-4 hover:shadow-md transition-shadow active:scale-[0.98]">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ background: `${color}15` }}>
              <Icon size={22} style={{ color }} />
            </div>
            <div className="flex-1 text-left">
              <p className="font-bold text-gray-800 text-sm">{label}</p>
              <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
            </div>
            <ChevronRight size={18} className="text-gray-300 flex-shrink-0" />
          </button>
        ))}
      </div>

      <BottomNav />
    </div>
  );
}
