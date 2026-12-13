import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import { LANDING_FRAME, LANDING_GUTTER, LandingActions } from "./landing-chrome";

function LandingHero() {
  return (
    <View
      nativeID="landing-intro"
      role="region"
      aria-labelledby="landing-hero-title"
      className={cn("w-full bg-[color:var(--landing-hero-surface)]", LANDING_GUTTER)}
      style={
        {
          backgroundImage:
            "radial-gradient(ellipse at 92% 75%, var(--landing-hero-rose), transparent 54%), radial-gradient(ellipse at 5% 0%, var(--landing-hero-lavender), transparent 56%)",
        } as never
      }
    >
      <View
        testID="landing-frame"
        className={cn(
          LANDING_FRAME,
          "items-center gap-[18px] py-16 md:gap-[22px] md:pb-[72px] md:pt-[88px]",
        )}
      >
        <Text
          nativeID="landing-hero-title"
          variant="h1"
          className="text-center text-[clamp(28px,10.5vw,46px)] font-extrabold leading-[1.08] tracking-[-0.04em] text-[color:var(--landing-hero-foreground)] md:text-[clamp(40px,5.6vw,76px)]"
        >
          Archive Anywhere{"\n"}Ask Anytime
        </Text>
        <Text className="text-center text-base text-[color:var(--landing-hero-muted)] md:text-[clamp(16px,1.55vw,22px)]">
          한 곳에서 쉽게 찾는 북마크 아카이브
        </Text>
        <View className="pt-3.5">
          <LandingActions />
        </View>
      </View>
    </View>
  );
}

export { LandingHero };
