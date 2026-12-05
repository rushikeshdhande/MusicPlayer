import { create } from "zustand";
import type { RadioStation } from "../services/radio/radioApi";

type RadioState = {
  station: RadioStation | null;
  /** player queue reference when radio started (MiniPlayer uses it to leave radio mode) */
  baseQueue: any[] | null;
  setStation: (station: RadioStation, baseQueue: any[]) => void;
  clear: () => void;
};

export const useRadioStore = create<RadioState>((set) => ({
  station: null,
  baseQueue: null,
  setStation: (station, baseQueue) => set({ station, baseQueue }),
  clear: () => set({ station: null, baseQueue: null }),
}));