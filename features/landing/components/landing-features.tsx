import { View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { APP_STORE_URL, CHROME_EXTENSION_URL } from "@/lib/download-urls";
import { cn } from "@/lib/utils";

import {
  LANDING_FOCUS,
  LANDING_FRAME,
  LANDING_GUTTER,
  LandingAnchor,
  SectionBackdrop,
  saveLandingPosition,
} from "./landing-chrome";

import { Link } from "expo-router";
import {
  BookmarkPlus,
  Download,
  Globe,
  Puzzle,
  Search,
  Smartphone,
  Sparkles,
} from "lucide-react-native/icons";

const PLATFORMS = [
  { name: "iOS", icon: Smartphone, href: APP_STORE_URL, external: true },
  { name: "Web", icon: Globe, href: "/home", external: false },
  { name: "Chrome Extension", icon: Puzzle, href: CHROME_EXTENSION_URL, external: true },
] as const;

const FEATURES = [
  {
    title: "어디서든 저장",
    description: "데스크탑 PC, 모바일 어디에서든 보던 페이지에서 바로 저장해요",
    icon: BookmarkPlus,
  },
  {
    title: "AI 정리",
    description: "요약도, 태그도, 폴더도 고민할 필요 없이 AI가 정해줘요",
    icon: Sparkles,
  },
  {
    title: "간편한 검색",
    description:
      "예전에 저장한 링크, 갑자기 찾으려고 하는데 기억이 안난다면? 요약, 태그, 본문 등 얼핏 기억나는 키워드로 검색해보세요",
    icon: Search,
  },
  {
    title: "북마크 가져오기",
    description: "이미 브라우저에 쌓인 북마크도 옮길 수 있어요",
    icon: Download,
  },
];

function LandingFeatures() {
  return (
    <View
      nativeID="landing-features"
      role="region"
      aria-labelledby="landing-features-title"
      className={cn("relative w-full overflow-hidden bg-[#E1EDFC] py-16 md:py-24", LANDING_GUTTER)}
    >
      <SectionBackdrop color="#9CC4F2" />
      <View
        testID="landing-frame"
        className={cn(LANDING_FRAME, "items-center")}
      >
        <Text
          nativeID="landing-features-title"
          variant="h2"
          className="border-0 p-0 text-center text-[28px] font-extrabold leading-tight tracking-[-0.03em] md:text-[40px]"
        >
          반복되는 저장도, 갑작스러운 검색도 더욱 간편하게
        </Text>
        <View
          role="group"
          aria-label="지원 플랫폼"
          className="flex-row flex-wrap items-center justify-center gap-2.5 pb-11 pt-6"
        >
          {PLATFORMS.map(({ name, icon, href, external }) =>
            href ? (
              <Link
                key={name}
                href={href as `/${string}` | `https://${string}`}
                asChild
                onPress={external ? undefined : saveLandingPosition}
              >
                <LandingAnchor
                  hrefAttrs={
                    external ? { target: "_blank", rel: "noopener noreferrer" } : undefined
                  }
                  className={cn(
                    "min-h-11 flex-row items-center gap-2 rounded-full border border-border bg-card/70 pl-3.5 pr-[18px] web:hover:bg-card",
                    LANDING_FOCUS,
                  )}
                >
                  <Icon
                    as={icon}
                    aria-hidden
                    size={18}
                  />
                  <Text className="text-[15px] font-semibold">{name}</Text>
                </LandingAnchor>
              </Link>
            ) : null,
          )}
        </View>
        <View className="w-full max-w-[960px] gap-4 web:grid web:grid-cols-1 md:web:grid-cols-2">
          {FEATURES.map(({ title, description, icon }) => (
            <View
              key={title}
              className="gap-2.5 rounded-[20px] border border-border-soft bg-card/70 p-[22px] md:p-7"
            >
              <View className="flex-row items-center gap-3">
                <View className="size-10 shrink-0 items-center justify-center rounded-xl border border-border-soft bg-[#E1EDFC]">
                  <Icon
                    as={icon}
                    aria-hidden
                    size={20}
                    className="text-[#2F5A9E]"
                  />
                </View>
                <Text
                  variant="h3"
                  className="text-xl font-bold tracking-normal"
                >
                  {title}
                </Text>
              </View>
              <Text className="leading-[1.65] text-muted-foreground md:pl-[52px]">
                {description}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export { LandingFeatures };
