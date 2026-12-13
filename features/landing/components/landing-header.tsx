import { Pressable, View } from "react-native";

import { BrandHeader } from "@/components/layout/brand-header";
import { Text } from "@/components/ui/text";
import { useMyProfileQuery } from "@/features/account/queries";
import { SidebarProfileButton } from "@/features/navigation/components/sidebar-profile-button";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";

import {
  LANDING_FOCUS,
  LANDING_FRAME,
  LANDING_GUTTER,
  LANDING_SCROLL_ID,
  StartButton,
  saveLandingPosition,
} from "./landing-chrome";

import { Link, useRouter } from "expo-router";

function LoginLink() {
  return (
    <Link
      href="/login"
      asChild
      onPress={saveLandingPosition}
    >
      <Pressable className={cn("h-11 shrink-0 justify-center rounded-xl px-2", LANDING_FOCUS)}>
        <Text className="text-sm font-semibold">로그인</Text>
      </Pressable>
    </Link>
  );
}

function LandingProfile() {
  const router = useRouter();
  const { data: profile } = useMyProfileQuery();

  function handleOpenSettings() {
    saveLandingPosition();
    router.push("/settings");
  }

  if (!profile) return <LoginLink />;

  return (
    <View className="min-w-0 max-w-60 shrink">
      <SidebarProfileButton
        className={cn(
          "min-h-11 flex-none gap-2 self-stretch rounded-full border border-border bg-sidebar px-2 web:focus-visible:ring-0 md:gap-3 md:pl-5 md:pr-3",
          LANDING_FOCUS,
        )}
        onPress={handleOpenSettings}
      />
    </View>
  );
}

function LandingHeader() {
  const isMember = useAuthStore((state) => state.hasHydrated && state.accessToken !== null);

  function handleLogoPress() {
    const viewport = document.getElementById(LANDING_SCROLL_ID);
    if (viewport) viewport.scrollTop = 0;
  }

  return (
    <View
      role="banner"
      className={cn("z-10 shrink-0 bg-[color:var(--landing-header-surface)]", LANDING_GUTTER)}
    >
      <View
        testID="landing-frame"
        className={cn(LANDING_FRAME, "h-14 flex-row items-center justify-between gap-2 md:h-16")}
      >
        <Link
          href="/"
          asChild
          onPress={handleLogoPress}
        >
          <Pressable className={cn("min-h-11 shrink-0 justify-center rounded-xl", LANDING_FOCUS)}>
            <BrandHeader
              accent="gray"
              mode="light"
              className="p-0"
            />
          </Pressable>
        </Link>
        <View className="min-w-0 shrink flex-row items-center justify-end gap-2">
          {isMember ? <LandingProfile /> : <LoginLink />}
          <StartButton
            label="시작하기"
            compact
          />
        </View>
      </View>
    </View>
  );
}

export { LandingHeader };
