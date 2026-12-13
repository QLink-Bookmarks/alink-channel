import type { ComponentProps, ComponentType } from "react";
import { Pressable, View } from "react-native";

import { AppStoreBadge } from "@/components/ui/app-store-badge";
import { ChromeExtensionBadge } from "@/components/ui/chrome-extension-badge";
import { LinearGradient } from "@/components/ui/linear-gradient";
import { Text } from "@/components/ui/text";
import { SessionStorage } from "@/lib/session-storage";
import { cn } from "@/lib/utils";

import { Link } from "expo-router";

export const LANDING_FRAME = "mx-auto w-full max-w-[1280px]";
export const LANDING_GUTTER = "px-4 min-[360px]:px-[22px] md:px-6";
export const LANDING_SCROLL_ID = "landing-scroll";
export const LANDING_COLOR_VARS = {
  "--landing-header-surface": "#F4EDF6",
  "--landing-hero-foreground": "#292536",
  "--landing-hero-muted": "#595165",
  "--landing-hero-surface": "#FAF6F1",
  "--landing-hero-rose": "#F5DCE5",
  "--landing-hero-lavender": "#EDE4FC",
};

export const LANDING_FOCUS =
  "web:focus-visible:[outline-style:solid] web:focus-visible:outline-2 web:focus-visible:outline-offset-2 web:focus-visible:outline-foreground";

export const LandingAnchor = Pressable as ComponentType<
  ComponentProps<typeof Pressable> & {
    href?: string;
    hrefAttrs?: { target: "_blank"; rel: string };
  }
>;

const landingPositionKey = (id: string) => `qlink-landing-scroll:${id}`;

export async function getSavedLandingPosition(id: string) {
  const value = await SessionStorage.getItem(landingPositionKey(id));
  return value !== null && Number.isFinite(Number(value)) ? Number(value) : undefined;
}

export function saveLandingPosition() {
  const landingScrollTop = document.getElementById(LANDING_SCROLL_ID)?.scrollTop;
  const id = window.history.state?.id;
  if (landingScrollTop !== undefined && typeof id === "string") {
    void SessionStorage.setItem(landingPositionKey(id), String(landingScrollTop));
  }
}

export function StartButton({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <Link
      href="/home"
      asChild
      onPress={saveLandingPosition}
    >
      <Pressable
        className={cn(
          "relative items-center justify-center active:opacity-95 web:transition-transform web:hover:scale-105",
          compact
            ? "h-11 min-w-11 shrink-0 rounded-xl px-2.5 md:h-12"
            : "h-12 overflow-hidden rounded-2xl px-8",
          LANDING_FOCUS,
        )}
      >
        <LinearGradient
          accent="pink"
          mode="light"
          className={cn(
            "absolute inset-x-0",
            compact ? "inset-y-1.5 rounded-xl md:inset-y-2" : "inset-y-0",
          )}
          pointerEvents="none"
        />
        <Text
          className={cn("font-semibold text-primary-foreground", compact ? "text-sm" : "text-base")}
        >
          {label}
        </Text>
      </Pressable>
    </Link>
  );
}

export function LandingActions() {
  return (
    <View className="items-center gap-4 md:flex-row md:gap-3">
      <View className="flex-row items-center justify-center gap-2 min-[360px]:gap-3">
        <ChromeExtensionBadge />
        <AppStoreBadge />
      </View>
      <StartButton label="웹으로 시작하기" />
    </View>
  );
}

export function SectionBackdrop({ color }: { color: string }) {
  return (
    <View
      aria-hidden
      pointerEvents="none"
      className="absolute inset-0"
    >
      <View
        className="absolute -left-24 top-12 size-[220px] rounded-full opacity-[0.16] md:size-72"
        style={{ backgroundColor: color }}
      />
      <View
        className="absolute -right-24 bottom-8 size-[260px] rounded-full opacity-[0.12] md:size-96"
        style={{ backgroundColor: color }}
      />
    </View>
  );
}
