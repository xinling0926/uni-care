import { create } from "zustand";
import { persist } from "zustand/middleware";

interface User {
  id: string;
  email: string;
  display_name: string;
  role: "caregiver" | "family" | "patient";
}

interface AuthStore {
  user: User | null;
  patientId: string | null;
  familyName: string | null;
  memberId: string | null;
  familyId: string | null;
  setUser: (user: User) => void;
  setPatientId: (id: string) => void;
  setFamilyName: (name: string) => void;
  setMemberId: (id: string) => void;
  setFamilyId: (id: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      patientId: null,
      familyName: null,
      memberId: null,
      familyId: null,
      setUser: (user) => set({ user }),
      setPatientId: (id) => set({ patientId: id }),
      setFamilyName: (name) => set({ familyName: name }),
      setMemberId: (id) => set({ memberId: id }),
      setFamilyId: (id) => set({ familyId: id }),
      logout: () => {
        set({ user: null, patientId: null, familyName: null, memberId: null, familyId: null });
        localStorage.clear();
      },
    }),
    {
      name: "uni-care-auth",
      partialize: (state) => ({
        user: state.user,
        patientId: state.patientId,
        familyName: state.familyName,
        memberId: state.memberId,
        familyId: state.familyId,
      }),
    }
  )
);
