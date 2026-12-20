import type { UserEntryScreen } from "@/features/account/types";
import { DeviceStorage } from "@/lib/device-storage";

import { create } from "zustand";

type EntryScreenState = {
  savedEntryScreen: UserEntryScreen | null;
  pendingEntryScreen: UserEntryScreen | null;
  hasHydrated: boolean;
};

const ENTRY_SCREEN_STORAGE_KEY = "qlink-entry-screen";
const DEFAULT_ENTRY_SCREEN = "HOME";

function normalizeEntryScreen(value: unknown): UserEntryScreen | null {
  return value === "HOME" || value === "LINKS" ? value : null;
}

const useEntryScreenStore = create<EntryScreenState>()(() => ({
  savedEntryScreen: null,
  pendingEntryScreen: null,
  hasHydrated: false,
}));

function applyStoredEntryScreen(value: string | null) {
  if (useEntryScreenStore.getState().hasHydrated) return;
  useEntryScreenStore.setState((state) => ({
    savedEntryScreen: state.savedEntryScreen ?? normalizeEntryScreen(value),
    hasHydrated: true,
  }));
}

const stored = DeviceStorage.getItem(ENTRY_SCREEN_STORAGE_KEY);
if (stored instanceof Promise) {
  void stored.catch(() => null).then(applyStoredEntryScreen);
} else {
  applyStoredEntryScreen(stored);
}

useEntryScreenStore.subscribe((state, previous) => {
  if (state.savedEntryScreen && state.savedEntryScreen !== previous.savedEntryScreen) {
    void DeviceStorage.setItem(ENTRY_SCREEN_STORAGE_KEY, state.savedEntryScreen);
  }
});

function clearEntryScreen() {
  useEntryScreenStore.setState({
    savedEntryScreen: null,
    pendingEntryScreen: null,
    hasHydrated: true,
  });
  void DeviceStorage.removeItem(ENTRY_SCREEN_STORAGE_KEY);
}

export {
  DEFAULT_ENTRY_SCREEN,
  ENTRY_SCREEN_STORAGE_KEY,
  clearEntryScreen,
  normalizeEntryScreen,
  useEntryScreenStore,
};
