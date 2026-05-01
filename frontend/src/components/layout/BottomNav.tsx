"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Home, Utensils, ShieldPlus, Heart, MessageCircleHeart, Users } from "lucide-react";
import { useAuthStore } from "@/lib/store";

const NAV_LEFT = [
  { href: "/food", Icon: Utensils,   label: "飲食" },
  { href: "/care",     Icon: ShieldPlus, label: "護理" },
];

const NAV_RIGHT_ADMIN  = [
  { href: "/health/new",  Icon: Heart,              label: "健康" },
  { href: "/echo",        Icon: MessageCircleHeart, label: "連結" },
];

const NAV_RIGHT_FAMILY = [
  { href: "/health/new",  Icon: Heart,              label: "健康" },
  { href: "/admin/family",Icon: Users,              label: "家庭" },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const isHome = pathname.startsWith("/dashboard");
  const navRight = user?.role === "family" || user?.role === "patient" ? NAV_RIGHT_FAMILY : NAV_RIGHT_ADMIN;

  const navItem = ({ href, Icon, label }: { href: string; Icon: any; label: string }) => {
    const active = pathname.startsWith(href);
    return (
      <Link key={href} href={href}
        className={clsx(
          "flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl transition-all duration-150",
          active ? "font-semibold" : "text-gray-400 hover:text-gray-600 hover:bg-gray-50"
        )}
        style={active ? { color: "#2D4B7E", background: "#2D4B7E15", opacity: 0.8 } : {}}>
        <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
        <span className="text-[11px]">{label}</span>
      </Link>
    );
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-lg border-t border-gray-100/80 z-50 safe-area-bottom">
      <div className="flex justify-around items-end pb-2 pt-1 max-w-lg mx-auto">
        {NAV_LEFT.map(item => navItem(item))}

        {/* Centre Home — raised */}
        <Link href="/dashboard" className="flex flex-col items-center gap-0.5 -mt-5">
          <div className="w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all duration-150"
            style={{ background: "#2D4B7E", opacity: isHome ? 0.8 : 0.4 }}>
            <Home size={28} strokeWidth={1.8} style={{ color: "#FFFFFF" }} />
          </div>
          <span className="text-[11px] transition-colors duration-150"
            style={{ color: isHome ? "#2D4B7E" : "#9CA3AF" }}>首頁</span>
        </Link>

        {navRight.map(item => navItem(item))}
      </div>
    </nav>
  );
}
