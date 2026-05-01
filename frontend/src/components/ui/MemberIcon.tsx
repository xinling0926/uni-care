import { Crown, HeartHandshake, User } from "lucide-react";

const ROLE_ICON: Record<string, { Icon: any; color: string; bg: string }> = {
  admin:     { Icon: Crown,         color: "#E8735A", bg: "#E8735A15" },
  caregiver: { Icon: HeartHandshake, color: "#2D4B7E", bg: "#2D4B7E15" },
  patient:   { Icon: User,           color: "#0ABAB5", bg: "#0ABAB515" },
};

interface Props {
  role: string;
  size?: number;
  boxSize?: number;
}

export default function MemberIcon({ role, size = 22, boxSize = 48 }: Props) {
  const { Icon, color, bg } = ROLE_ICON[role] ?? ROLE_ICON.caregiver;
  return (
    <div
      className="rounded-2xl flex items-center justify-center flex-shrink-0"
      style={{ width: boxSize, height: boxSize, background: bg }}>
      <Icon size={size} strokeWidth={1.8} style={{ color }} />
    </div>
  );
}
