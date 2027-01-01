import { create } from "zustand";

type GlobeState = {
  selectedId: string | null;
  hoverId: string | null;
  query: string;
  autoEnabled: boolean;
  focusNonce: number;
  select: (id: string) => void;
  clearSelection: () => void;
  setHover: (id: string | null) => void;
  setQuery: (query: string) => void;
  setAuto: (enabled: boolean) => void;
};

export const useGlobe = create<GlobeState>((set) => ({
  selectedId: null,
  hoverId: null,
  query: "",
  autoEnabled: true,
  focusNonce: 0,
  select: (id) => set((state) => ({ selectedId: id, focusNonce: state.focusNonce + 1 })),
  clearSelection: () => set({ selectedId: null }),
  setHover: (id) => set({ hoverId: id }),
  setQuery: (query) => set({ query }),
  setAuto: (enabled) => set({ autoEnabled: enabled }),
}));
