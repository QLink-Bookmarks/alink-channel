import * as React from "react";

import { updateMySettings } from "@/features/account/api";
import { useUpdateMySettingsMutation } from "@/features/account/mutations";
import { accountQueryKeys, useMySettingsQuery } from "@/features/account/queries";
import type {
  GetMySettingsResponseData,
  UpdateMySettingsRequest,
  UserEntryScreen,
} from "@/features/account/types";
import { isSignOutTransition } from "@/lib/session-tokens";
import { useAuthStore } from "@/stores/auth";
import { useDisplaySettings } from "@/stores/display-settings";
import { DEFAULT_ENTRY_SCREEN, useEntryScreenStore } from "@/stores/entry-screen";
import { useForgottenExclusionConfirmStore } from "@/stores/forgotten-exclusion-confirm";
import { useToastStore } from "@/stores/toast-store";
import { useMutation, useQueryClient } from "@tanstack/react-query";

type SettingsPayloadKey = keyof UpdateMySettingsRequest;

function buildPayload(state: {
  display: { theme: string; accent: string };
  behavior: { allowsReminderNotification: boolean };
  ai: { defaultProvider: { id: number | null }; defaultModel: { id: number | null } };
}): UpdateMySettingsRequest {
  return {
    theme: state.display.theme,
    accent: state.display.accent,
    allowsReminder: state.behavior.allowsReminderNotification,
    defaultProviderId: state.ai.defaultProvider.id,
    defaultModelId: state.ai.defaultModel.id,
  };
}

function shallowDiff(
  a: UpdateMySettingsRequest,
  b: UpdateMySettingsRequest,
): UpdateMySettingsRequest {
  const next: UpdateMySettingsRequest = {};
  (Object.keys(b) as SettingsPayloadKey[]).forEach((key) => {
    if (a[key] !== b[key]) {
      (next as Record<string, unknown>)[key] = b[key];
    }
  });
  return next;
}

const DEBOUNCE_MS = 500;

function useSettingsAutosave() {
  const mutation = useUpdateMySettingsMutation();
  const mutate = mutation.mutate;
  const hasHydrated = useDisplaySettings((state) => state.hasHydratedFromServer);

  const display = useDisplaySettings((state) => state.display);
  const behavior = useDisplaySettings((state) => state.behavior);
  const ai = useDisplaySettings((state) => state.ai);

  const lastSentRef = React.useRef<UpdateMySettingsRequest | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Seed the baseline from the first hydration so we don't immediately re-send.
  React.useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    if (lastSentRef.current === null) {
      lastSentRef.current = buildPayload({ display, behavior, ai });
    }
  }, [ai, behavior, display, hasHydrated]);

  React.useEffect(() => {
    if (!hasHydrated || lastSentRef.current === null) {
      return;
    }

    const next = buildPayload({ display, behavior, ai });
    const diff = shallowDiff(lastSentRef.current, next);
    if (Object.keys(diff).length === 0) {
      return;
    }

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      lastSentRef.current = next;
      mutate(diff);
    }, DEBOUNCE_MS);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [ai, behavior, display, hasHydrated, mutate]);
}

function useSaveEntryScreen() {
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation({
    mutationFn: (entryScreen: UserEntryScreen) => updateMySettings({ entryScreen }),
  });

  async function handleEntryScreenChange(entryScreen: UserEntryScreen) {
    const { pendingEntryScreen, savedEntryScreen } = useEntryScreenStore.getState();
    if (entryScreen === (pendingEntryScreen ?? savedEntryScreen ?? DEFAULT_ENTRY_SCREEN)) return;

    useEntryScreenStore.setState({ pendingEntryScreen: entryScreen });
    if (pendingEntryScreen) return;

    let signedOut = false;
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      if (previous.accessToken && !state.accessToken) {
        signedOut = true;
        useEntryScreenStore.setState({ pendingEntryScreen: null });
      }
    });

    try {
      let next: UserEntryScreen | null = entryScreen;
      let didSave = false;
      while (next) {
        const current: UserEntryScreen = next;
        try {
          const response = await mutateAsync(current);
          if (!response.success) throw new Error("Unable to save the entry screen");
          if (signedOut) return;
          useEntryScreenStore.setState({ savedEntryScreen: current });
          didSave = true;
        } catch {
          if (signedOut) return;
          if (useEntryScreenStore.getState().pendingEntryScreen === current) {
            useToastStore.getState().showToast({
              title: "설정을 저장하지 못했어요.",
              variant: "error",
            });
            break;
          }
        }

        const state = useEntryScreenStore.getState();
        next =
          state.pendingEntryScreen === (state.savedEntryScreen ?? DEFAULT_ENTRY_SCREEN)
            ? null
            : state.pendingEntryScreen;
      }
      if (didSave) void queryClient.invalidateQueries({ queryKey: accountQueryKeys.mySettings() });
      useEntryScreenStore.setState({ pendingEntryScreen: null });
    } finally {
      unsubscribe();
    }
  }

  return handleEntryScreenChange;
}

function useForgottenExclusionConfirmSkipped() {
  const { data, dataUpdatedAt } = useMySettingsQuery();
  const hasPendingSave = useForgottenExclusionConfirmStore((state) => state.pending !== null);
  const isSkipped = useForgottenExclusionConfirmStore(
    (state) => state.pending?.value ?? state.saved ?? false,
  );

  React.useEffect(() => {
    if (data && useAuthStore.getState().accessToken && !hasPendingSave) {
      useForgottenExclusionConfirmStore.setState({
        saved: data.behavior?.isForgottenExclusionConfirmSkipped === true,
      });
    }
  }, [data, dataUpdatedAt, hasPendingSave]);

  return isSkipped;
}

function useSaveForgottenExclusionConfirmSkipped() {
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation({
    mutationFn: (isForgottenExclusionConfirmSkipped: boolean) =>
      updateMySettings({ isForgottenExclusionConfirmSkipped }),
  });

  async function save(isSkipped: boolean, showSaveError: boolean) {
    const store = useForgottenExclusionConfirmStore;
    const { pending, saved } = store.getState();
    if (!useAuthStore.getState().accessToken || isSkipped === (pending?.value ?? saved ?? false)) {
      return;
    }

    const preference = { value: isSkipped, showSaveError };
    store.setState({ pending: preference });
    if (pending) return;

    let signedOut = false;
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      if (isSignOutTransition(state, previous)) signedOut = true;
    });

    try {
      let request: typeof pending | typeof preference = preference;
      let didSave = false;

      while (request) {
        try {
          const response = await mutateAsync(request.value);
          if (!response.success)
            throw new Error("Unable to save exclusion confirmation preference");
          if (signedOut) return;
          store.setState({ saved: request.value });
          didSave = true;
        } catch {
          if (signedOut) return;
          const latest = store.getState().pending;
          if (latest?.value === request.value) {
            if (latest.showSaveError) {
              useToastStore.getState().showToast({
                title: "설정을 저장하지 못했어요.",
                variant: "error",
              });
            }
            break;
          }
        }

        const latest = store.getState();
        request = latest.pending?.value === (latest.saved ?? false) ? null : latest.pending;
      }

      if (didSave) {
        const queryKey = accountQueryKeys.mySettings();
        void queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<GetMySettingsResponseData>(
          queryKey,
          (data) =>
            data && {
              ...data,
              behavior: {
                ...data.behavior,
                isForgottenExclusionConfirmSkipped: store.getState().saved ?? false,
              },
            },
        );
        void queryClient.invalidateQueries({ queryKey });
      }
      store.setState({ pending: null });
    } finally {
      unsubscribe();
    }
  }

  return {
    saveForgottenExclusionConfirmSkipped: (isSkipped: boolean) => save(isSkipped, true),
    enableForgottenExclusionConfirmSkipped: () => save(true, false),
  };
}

export {
  useForgottenExclusionConfirmSkipped,
  useSaveEntryScreen,
  useSaveForgottenExclusionConfirmSkipped,
  useSettingsAutosave,
};
