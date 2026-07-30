import { create } from "zustand";

export interface CpuSnapshot {
  time: number;
  total: number;
  cores: number[];
}

const MAX_HISTORY = 300;

interface CpuHistoryState {
  history: CpuSnapshot[];
  addSnapshot: (s: CpuSnapshot) => void;
  reset: () => void;
}

export const useCpuHistoryStore = create<CpuHistoryState>((set) => ({
  history: [],
  addSnapshot: (s) =>
    set((state) => ({
      history: [...state.history.slice(-(MAX_HISTORY - 1)), s],
    })),
  reset: () => set({ history: [] }),
}));
