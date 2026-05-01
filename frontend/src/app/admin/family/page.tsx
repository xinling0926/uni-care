"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, RefreshCw, Trash2, UserPlus, KeyRound, Pencil } from "lucide-react";
import QRCode from "react-qr-code";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import BottomNav from "@/components/layout/BottomNav";
import MemberIcon from "@/components/ui/MemberIcon";

interface FamilyMember {
  id: string;
  role: string;
  display_name: string;
  avatar_emoji: string;
  patient_id: string | null;
  user_id: string | null;
}

interface Patient {
  id: string;
  display_name: string;
  birth_year: number | null;
  qr_token: string | null;
  family_id: string | null;
}

const ROLE_LABELS: Record<string, string> = { admin: "管理員", caregiver: "照護者", patient: "被照顧者" };

export default function AdminFamilyPage() {
  const router = useRouter();
  const { user, memberId, familyId } = useAuthStore();
  const isAdmin = user?.role === "caregiver";

  const [patients, setPatients] = useState<Patient[]>([]);
  const [selected, setSelected] = useState<Patient | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [membersLoading, setMembersLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Admin modals
  const [showCreate, setShowCreate] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showChangePin, setShowChangePin] = useState(false);
  const [createForm, setCreateForm] = useState({ display_name: "", birth_year: "", pin: "", pin2: "" });
  const [memberForm, setMemberForm] = useState({ role: "caregiver", display_name: "" });
  const [pinForm, setPinForm] = useState({ pin: "", pin2: "" });
  const [createError, setCreateError] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinSaving, setPinSaving] = useState(false);

  // QR user: edit own name
  const [showEditName, setShowEditName] = useState(false);
  const [editName, setEditName] = useState("");
  const [editNameSaving, setEditNameSaving] = useState(false);
  const [editNameError, setEditNameError] = useState("");
  const [qrDone, setQrDone] = useState(false);

  const effectiveFamilyId = selected?.family_id ?? familyId;
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL
    ?? (typeof window !== "undefined" ? window.location.origin : "");
  const qrUrl = selected?.qr_token ? `${appOrigin}/family/${selected.qr_token}` : "";

  useEffect(() => {
    if (isAdmin) {
      api.get("/patients/mine")
        .then(r => {
          setPatients(r.data);
          if (r.data.length > 0) selectPatient(r.data[0]);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    } else {
      // QR login: load family by familyId from store
      if (!familyId) { setLoading(false); return; }
      setLoading(false);
      loadMembers(familyId);
    }
  }, []);

  function selectPatient(p: Patient) {
    setSelected(p);
    setMembers([]);
    if (!p.family_id) return;
    loadMembers(p.family_id);
  }

  function loadMembers(fid: string) {
    setMembersLoading(true);
    api.get(`/families/${fid}/members`)
      .then(r => setMembers(r.data))
      .finally(() => setMembersLoading(false));
  }

  async function createPatient() {
    if (createForm.pin !== createForm.pin2) { setCreateError("兩次 PIN 不一致"); return; }
    setSaving(true); setCreateError("");
    try {
      const { data } = await api.post("/patients", {
        display_name: createForm.display_name,
        birth_year: createForm.birth_year ? Number(createForm.birth_year) : null,
        pin: createForm.pin,
      });
      setPatients(prev => [...prev, data]);
      selectPatient(data);
      setShowCreate(false);
      setCreateForm({ display_name: "", birth_year: "", pin: "", pin2: "" });
    } catch (e: any) {
      setCreateError(e.response?.data?.detail ?? "建立失敗");
    } finally { setSaving(false); }
  }

  async function addMember() {
    if (!effectiveFamilyId) return;
    setSaving(true);
    try {
      const { data } = await api.post(`/families/${effectiveFamilyId}/members`, {
        role: memberForm.role,
        display_name: memberForm.display_name,
        avatar_emoji: "",
      });
      setMembers(prev => [...prev, data]);
      setShowAddMember(false);
      setMemberForm({ role: "caregiver", display_name: "" });
    } finally { setSaving(false); }
  }

  async function removeMember(memberId: string) {
    if (!effectiveFamilyId || !confirm("確定移除此成員？")) return;
    await api.delete(`/families/${effectiveFamilyId}/members/${memberId}`);
    setMembers(prev => prev.filter(m => m.id !== memberId));
  }

  async function changePin() {
    if (pinForm.pin !== pinForm.pin2) { setPinError("兩次 PIN 不一致"); return; }
    if (!effectiveFamilyId) return;
    setPinSaving(true); setPinError("");
    try {
      await api.put(`/families/${effectiveFamilyId}/pin`, { new_pin: pinForm.pin });
      setShowChangePin(false);
      setPinForm({ pin: "", pin2: "" });
    } catch (e: any) {
      const detail = e.response?.data?.detail;
      setPinError(Array.isArray(detail) ? detail[0]?.msg : (detail ?? "修改失敗"));
    } finally { setPinSaving(false); }
  }

  async function regenerateQr() {
    if (!effectiveFamilyId || !confirm("重新產生 QR Code 後，舊連結將立即失效，確定嗎？")) return;
    const { data } = await api.post(`/families/${effectiveFamilyId}/regenerate-qr`);
    const updated = { ...selected!, qr_token: data.qr_token };
    setSelected(updated);
    setPatients(prev => prev.map(p => p.id === selected!.id ? updated : p));
    setQrDone(true);
    setTimeout(() => setQrDone(false), 3000);
  }

  async function saveEditName() {
    if (!effectiveFamilyId || !memberId) return;
    setEditNameSaving(true); setEditNameError("");
    try {
      const { data } = await api.patch(`/families/${effectiveFamilyId}/members/${memberId}`, { display_name: editName });
      setMembers(prev => prev.map(m => m.id === memberId ? { ...m, display_name: data.display_name } : m));
      setShowEditName(false);
    } catch (e: any) {
      setEditNameError(e.response?.data?.detail ?? "修改失敗");
    } finally { setEditNameSaving(false); }
  }

  const anyModalOpen = showCreate || showAddMember || showChangePin || showEditName;

  return (
    <div className="pb-28 min-h-screen max-w-lg mx-auto" style={{ background: "#F0EDE8" }}>

      {/* Header */}
      <div className="relative overflow-hidden px-5 pt-12 pb-16" style={{ background: "rgba(45,75,126,0.8)" }}>
        <div className="absolute -top-8 -right-8 w-44 h-44 rounded-full" style={{ background: "#FFFFFF08" }} />
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push(isAdmin ? "/admin" : "/dashboard")}
              className="p-2.5 rounded-2xl" style={{ background: "#FFFFFF15" }}>
              <ArrowLeft size={18} className="text-white" />
            </button>
            <h1 className="text-2xl font-bold text-white">
              {isAdmin ? "被照顧者管理" : "照護家庭"}
            </h1>
          </div>
          {isAdmin && (
            <button onClick={() => { setShowCreate(true); setCreateError(""); }}
              className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-2xl"
              style={{ background: "#FFFFFF20", color: "white" }}>
              <Plus size={15} /> 新增
            </button>
          )}
        </div>
      </div>

      <div className="px-5 -mt-6 relative z-10 space-y-4">

        {loading && (
          <div className="card flex justify-center py-10">
            <Loader2 size={28} className="animate-spin" style={{ color: "#2D4B7E" }} />
          </div>
        )}

        {/* 管理員：尚無被照顧者 */}
        {isAdmin && !loading && patients.length === 0 && (
          <div className="card text-center py-10 space-y-4">
            <UserPlus size={48} strokeWidth={1.5} style={{ color: "#2D4B7E" }} className="mx-auto" />
            <p className="text-sm text-gray-500">尚未建立被照顧者</p>
            <button className="btn-primary px-6" onClick={() => setShowCreate(true)}>新增被照顧者</button>
          </div>
        )}

        {/* 管理員：切換 tab */}
        {isAdmin && patients.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {patients.map(p => (
              <button key={p.id} onClick={() => selectPatient(p)}
                className="flex-shrink-0 px-4 py-2 rounded-2xl text-sm font-semibold transition-colors"
                style={selected?.id === p.id
                  ? { background: "#E8735A", color: "white" }
                  : { background: "white", color: "#6B7280" }}>
                {p.display_name}
              </button>
            ))}
          </div>
        )}

        {/* QR Code */}
        {(selected || !isAdmin) && (
          <div className="card flex flex-col items-center gap-4">
            <div className="flex justify-between items-center w-full">
              <div>
                <h2 className="text-sm font-bold text-gray-700">
                  {isAdmin ? selected?.display_name : (members.find(m => m.id === memberId)?.display_name ?? "照護家庭")}
                </h2>
                {isAdmin && selected?.birth_year && (
                  <p className="text-xs text-gray-400 mt-0.5">{selected.birth_year} 年出生</p>
                )}
              </div>
              {isAdmin && (
                <div className="flex items-center gap-2">
                  <button onClick={() => { setShowChangePin(true); setPinError(""); setPinForm({ pin: "", pin2: "" }); }}
                    className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-2xl"
                    style={{ background: "#2D4B7E1A", color: "#2D4B7E" }}>
                    <KeyRound size={12} /> 修改 PIN
                  </button>
                  <button onClick={regenerateQr}
                    className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-2xl"
                    style={{ background: "#E8735A1A", color: "#E8735A" }}>
                    <RefreshCw size={12} /> {qrDone ? "✓ 已更換" : "更換 QR"}
                  </button>
                </div>
              )}
            </div>

            {qrUrl ? (
              <>
                <div className="bg-white p-4 rounded-2xl border border-gray-100">
                  <QRCode value={qrUrl} size={180} />
                </div>
                <p className="text-xs text-gray-400 text-center">
                  {isAdmin ? "家人掃描此 QR Code 選擇成員並輸入 PIN 碼加入照護群組" : "掃描加入照護群組"}
                </p>
              </>
            ) : (
              <p className="text-xs text-gray-400">QR Code 尚未產生</p>
            )}
          </div>
        )}

        {/* 成員列表 */}
        {(selected || !isAdmin) && (
          <div className="card space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-bold text-gray-700">照護成員</h2>
              {isAdmin && (
                <button onClick={() => setShowAddMember(true)}
                  className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-2xl text-white"
                  style={{ background: "#2D4B7E" }}>
                  <Plus size={12} /> 新增成員
                </button>
              )}
            </div>

            {membersLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 size={20} className="animate-spin text-gray-300" />
              </div>
            ) : members.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-3">尚無成員</p>
            ) : (
              members.map(m => (
                <div key={m.id} className="flex items-center gap-3 bg-gray-50 rounded-2xl px-4 py-3">
                  <MemberIcon role={m.role} size={20} boxSize={40} />
                  <div className="flex-1">
                    <p className="font-semibold text-sm text-gray-800">{m.display_name}</p>
                    <p className="text-xs text-gray-400">{ROLE_LABELS[m.role]}</p>
                  </div>
                  {/* QR user: edit own name */}
                  {!isAdmin && m.id === memberId && (
                    <button onClick={() => { setEditName(m.display_name); setShowEditName(true); setEditNameError(""); }}
                      className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700">
                      <Pencil size={15} />
                    </button>
                  )}
                  {/* Admin: remove member */}
                  {isAdmin && m.role !== "admin" && (
                    <button onClick={() => removeMember(m.id)} className="p-1.5 rounded-xl text-gray-400 hover:text-red-500">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Modal: 新增被照顧者（管理員） */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowCreate(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-3 overflow-y-auto max-h-[90vh]"
            style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom, 2.5rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-2" />
            <h3 className="font-bold text-gray-900 text-lg">新增被照顧者</h3>
            <input className="input" placeholder="姓名（如：爸爸、王奶奶）"
              value={createForm.display_name}
              onChange={e => setCreateForm(f => ({ ...f, display_name: e.target.value }))} />
            <input className="input" type="number" placeholder="出生年份（選填，如：1945）"
              value={createForm.birth_year}
              onChange={e => setCreateForm(f => ({ ...f, birth_year: e.target.value }))} />
            <input className="input" type="password" inputMode="numeric"
              placeholder="設定 PIN 碼（4-8 位數字）"
              value={createForm.pin}
              onChange={e => setCreateForm(f => ({ ...f, pin: e.target.value }))} />
            <input className="input" type="password" inputMode="numeric" placeholder="再次確認 PIN 碼"
              value={createForm.pin2}
              onChange={e => setCreateForm(f => ({ ...f, pin2: e.target.value }))} />
            {createError && <p className="text-sm" style={{ color: "#E8735A" }}>{createError}</p>}
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={createPatient} disabled={saving || !createForm.display_name || !createForm.pin}>
              {saving ? <><Loader2 size={16} className="animate-spin" />建立中...</> : "建立"}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 新增照護成員（管理員） */}
      {showAddMember && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowAddMember(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-3 overflow-y-auto max-h-[90vh]"
            style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom, 2.5rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-2" />
            <h3 className="font-bold text-gray-900 text-lg">新增照護成員</h3>
            <div>
              <label className="label">角色</label>
              <div className="flex gap-2">
                {["caregiver", "patient"].map(r => (
                  <button key={r} onClick={() => setMemberForm(f => ({ ...f, role: r }))}
                    className="flex-1 py-2.5 rounded-2xl text-sm font-semibold transition-colors"
                    style={memberForm.role === r
                      ? { background: "#2D4B7E", color: "white" }
                      : { background: "#F3F4F6", color: "#6B7280" }}>
                    {r === "caregiver" ? "照護者" : "被照顧者"}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3 bg-gray-50 rounded-2xl px-4 py-3">
              <MemberIcon role={memberForm.role} size={20} boxSize={40} />
              <p className="text-sm text-gray-500">圖示依角色自動套用</p>
            </div>
            <input className="input" placeholder="顯示名稱（如：大女兒）"
              value={memberForm.display_name}
              onChange={e => setMemberForm(f => ({ ...f, display_name: e.target.value }))} />
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={addMember} disabled={saving || !memberForm.display_name}>
              {saving ? <><Loader2 size={16} className="animate-spin" />新增中...</> : "新增成員"}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 修改 PIN 碼（管理員） */}
      {showChangePin && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowChangePin(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-3"
            style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom, 2.5rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-2" />
            <h3 className="font-bold text-gray-900 text-lg">修改 PIN 碼</h3>
            <p className="text-xs text-gray-400">修改後，所有家庭成員下次掃碼登入時須輸入新 PIN</p>
            <input className="input" type="password" inputMode="numeric"
              placeholder="新 PIN 碼（4-8 位數字）"
              value={pinForm.pin}
              onChange={e => setPinForm(f => ({ ...f, pin: e.target.value }))} />
            <input className="input" type="password" inputMode="numeric" placeholder="再次確認新 PIN 碼"
              value={pinForm.pin2}
              onChange={e => setPinForm(f => ({ ...f, pin2: e.target.value }))} />
            {pinError && <p className="text-sm" style={{ color: "#E8735A" }}>{pinError}</p>}
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={changePin} disabled={pinSaving || !pinForm.pin || !pinForm.pin2}>
              {pinSaving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "確認修改"}
            </button>
          </div>
        </div>
      )}

      {/* Modal: 修改自己名稱（QR 登入者） */}
      {showEditName && (
        <div className="fixed inset-0 bg-black/40 flex items-end z-50" onClick={() => setShowEditName(false)}>
          <div className="bg-white rounded-t-3xl p-5 w-full max-w-lg mx-auto space-y-3"
            style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom, 2.5rem))" }}
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-2" />
            <h3 className="font-bold text-gray-900 text-lg">修改顯示名稱</h3>
            <input className="input" placeholder="顯示名稱"
              value={editName}
              onChange={e => setEditName(e.target.value)} />
            {editNameError && <p className="text-sm" style={{ color: "#E8735A" }}>{editNameError}</p>}
            <button className="btn-primary w-full flex items-center justify-center gap-2"
              onClick={saveEditName} disabled={editNameSaving || !editName}>
              {editNameSaving ? <><Loader2 size={16} className="animate-spin" />儲存中...</> : "確認修改"}
            </button>
          </div>
        </div>
      )}

      {!anyModalOpen && <BottomNav />}
    </div>
  );
}
