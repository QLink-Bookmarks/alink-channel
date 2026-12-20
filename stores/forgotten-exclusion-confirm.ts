import { DeviceStorage } from "@/lib/device-storage";

import { create } from "zustand";

type PendingPreference = { value: boolean; showSaveError: boolean };

type ForgottenExclusionConfirmState = {
  saved: boolean | null;
  pending: PendingPreference | null;
  hasHydrated: boolean;
};

const STORAGE_KEY = "qlink-forgotten-exclusion-confirm-skipped";

const useForgottenExclusionConfirmStore = create<ForgottenExclusionConfirmState>()(() => ({
  saved: null,
  pending: null,
  hasHydrated: false,
}));

function applyStoredPreference(value: string | null) {
  if (useForgottenExclusionConfirmStore.getState().hasHydrated) return;
  const saved = value === "true" ? true : value === "false" ? false : null;
  useForgottenExclusionConfirmStore.setState((state) => ({
    saved: state.saved ?? saved,
    hasHydrated: true,
  }));
}

const stored = DeviceStorage.getItem(STORAGE_KEY);
if (stored instanceof Promise) {
  void stored.catch(() => null).then(applyStoredPreference);
} else {
  applyStoredPreference(stored);
}

useForgottenExclusionConfirmStore.subscribe((state, previous) => {
  if (state.saved !== null && state.saved !== previous.saved) {
    void DeviceStorage.setItem(STORAGE_KEY, String(state.saved));
  }
});

function clearForgottenExclusionConfirm() {
  useForgottenExclusionConfirmStore.setState({ saved: null, pending: null, hasHydrated: true });
  void DeviceStorage.removeItem(STORAGE_KEY);
}

export { clearForgottenExclusionConfirm, useForgottenExclusionConfirmStore };
