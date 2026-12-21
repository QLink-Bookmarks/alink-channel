import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import {
  LANDING_FOCUS,
  LANDING_FRAME,
  LANDING_GUTTER,
  LandingActions,
  LandingAnchor,
  saveLandingPosition,
} from "./landing-chrome";

import { Link } from "expo-router";

const SUPPORT_EMAIL = "qlinkk1004@gmail.com";
const FOOTER_LINK = cn("min-h-11 items-center justify-center rounded-lg px-2", LANDING_FOCUS);

function LandingFinal() {
  return (
    <View
      nativeID="landing-final"
      role="region"
      aria-labelledby="landing-final-title"
      className={cn(
        "relative w-full overflow-hidden bg-[#FBE4EF] py-[88px] md:py-[120px]",
        LANDING_GUTTER,
      )}
    >
      <View
        aria-hidden
        pointerEvents="none"
        className="absolute inset-0"
      >
        <View className="absolute -left-24 top-16 size-[220px] rounded-full bg-[#F1A8CE] opacity-[0.18] md:size-80" />
        <View className="absolute -right-20 bottom-20 size-[260px] rounded-full bg-[#E0A9EE] opacity-[0.16] md:size-96" />
      </View>
      <View
        testID="landing-frame"
        className={cn(LANDING_FRAME, "items-center gap-7")}
      >
        <Text
          nativeID="landing-final-title"
          variant="h2"
          className="border-0 p-0 text-center text-[32px] font-extrabold leading-[1.2] tracking-[-0.03em] md:text-5xl"
        >
          흩어진 북마크, 하나로 Archive
        </Text>
        <LandingActions />
      </View>
    </View>
  );
}

function LandingFooter() {
  return (
    <View
      role="contentinfo"
      className={cn("w-full border-t border-border bg-background py-8", LANDING_GUTTER)}
    >
      <View
        testID="landing-frame"
        className={cn(LANDING_FRAME, "items-center")}
      >
        <Text className="text-sm font-semibold text-muted-foreground">아카링키 ArcaLinki</Text>
        <LandingAnchor
          href={`mailto:${SUPPORT_EMAIL}`}
          accessibilityRole="link"
          className={FOOTER_LINK}
        >
          <Text className="text-[13px] text-muted-foreground web:hover:text-foreground">
            문의 ·{" "}
            <Text className="text-[13px] text-muted-foreground underline">{SUPPORT_EMAIL}</Text>
          </Text>
        </LandingAnchor>
        <Link
          href="/privacy"
          asChild
          onPress={saveLandingPosition}
        >
          <Pressable className={FOOTER_LINK}>
            <Text className="text-[13px] text-muted-foreground underline web:hover:text-foreground">
              개인정보처리방침
            </Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

export { LandingFinal, LandingFooter };
