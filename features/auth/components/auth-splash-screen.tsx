import * as React from "react";

import { useMySettingsQuery } from "@/features/account/queries";
import { useAgreementStatus } from "@/features/agreements/hooks/use-agreement-status";
import { OnboardingGate } from "@/features/onboarding/components/onboarding-gate";
import { normalizeEntryScreen, useEntryScreenStore } from "@/stores/entry-screen";
import { useOnboardingStore } from "@/stores/onboarding";

import { AgreementRetryScreen, CheckingScreen } from "./access-status-screen";
import { LoginPrompt } from "./login-prompt";

import { Redirect } from "expo-router";

const SETTINGS_WAIT_MS = 1500;

function DefaultEntryRedirect() {
  const settings = useMySettingsQuery();
  const serverEntryScreen = normalizeEntryScreen(settings.data?.behavior?.entryScreen);
  const savedEntryScreen = useEntryScreenStore((state) => state.savedEntryScreen);
  const hasHydrated = useEntryScreenStore((state) => state.hasHydrated);
  const [hasWaited, setHasWaited] = React.useState(false);
  const useSavedEntryScreen = settings.isFetched || settings.failureCount > 0 || hasWaited;

  React.useEffect(() => {
    if (useSavedEntryScreen) return;
    const timer = setTimeout(() => setHasWaited(true), SETTINGS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [useSavedEntryScreen]);

  if (!serverEntryScreen && (!useSavedEntryScreen || !hasHydrated)) return <CheckingScreen />;
  const entryScreen = serverEntryScreen ?? savedEntryScreen;
  return <Redirect href={entryScreen === "LINKS" ? "/links" : "/home"} />;
}

function AppEntryScreen({ nativeRoot = false }: { nativeRoot?: boolean }) {
  const onboardingReady = useOnboardingStore((state) => state.hasHydrated);
  const onboardingCompleted = useOnboardingStore((state) => state.completed);
  const completeOnboarding = useOnboardingStore((state) => state.complete);
  const { hasHydrated, hasResolved, isAuthenticated, isError, needsAgreement, retry } =
    useAgreementStatus();
  const canEnter = !nativeRoot || (onboardingReady && onboardingCompleted);

  if (nativeRoot && !onboardingReady) return <CheckingScreen />;
  if (!canEnter) return <OnboardingGate onDone={completeOnboarding} />;
  if (!hasHydrated) return <CheckingScreen />;
  if (!isAuthenticated) return nativeRoot ? <LoginPrompt /> : <Redirect href="/login" />;
  if (isError) return <AgreementRetryScreen onRetry={retry} />;
  if (hasResolved)
    return needsAgreement ? <Redirect href="/agreements" /> : <DefaultEntryRedirect />;
  return <CheckingScreen />;
}

export { AppEntryScreen };
