import * as React from "react";

import { updateMySettings } from "@/features/account/api";
import { useUpdateMySettingsMutation } from "@/features/account/mutations";
import { accountQueryKeys } from "@/features/account/queries";
import type { UpdateMySettingsRequest, UserEntryScreen } from "@/features/account/types";
import { useAuthStore } from "@/stores/auth";
import { useDisplaySettings } from "@/stores/display-settings";
import { DEFAULT_ENTRY_SCREEN, useEntryScreenStore } from "@/stores/entry-screen";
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

export { useSaveEntryScreen, useSettingsAutosave };
