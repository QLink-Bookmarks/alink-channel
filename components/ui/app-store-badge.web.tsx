import type * as React from "react";
import { Pressable } from "react-native";

import { APP_STORE_URL } from "@/lib/download-urls";
import { cn } from "@/lib/utils";

import { Image } from "expo-image";

const BADGE_SOURCE = "/app-store-badge-ko.svg";
// Matches the badge artwork ratio (129.7 x 40) so nothing is letterboxed.
const BADGE_WIDTH = 130;
const BADGE_HEIGHT = 40;

type AppStoreBadgeProps = {
  className?: string;
  storeUrl?: string;
};

type LinkPressableProps = React.ComponentProps<typeof Pressable> & {
  href: string;
  hrefAttrs: { target: string; rel: string };
};

const LinkPressable = Pressable as React.ComponentType<LinkPressableProps>;

// Apple's official "Download on the App Store" badge. Hidden when no store URL
// is configured so it never links nowhere.
function AppStoreBadge({ className, storeUrl = APP_STORE_URL }: AppStoreBadgeProps) {
  if (!storeUrl) {
    return null;
  }

  return (
    <LinkPressable
      accessibilityRole="link"
      accessibilityLabel="App Store에서 아카링키 다운로드"
      href={storeUrl}
      hrefAttrs={{ target: "_blank", rel: "noopener noreferrer" }}
      className={cn(
        "h-11 shrink-0 justify-center rounded-lg active:opacity-70 web:cursor-pointer web:transition-opacity web:hover:opacity-80 web:focus-visible:outline-2 web:focus-visible:outline-offset-2 web:focus-visible:outline-foreground web:focus-visible:[outline-style:solid]",
        className,
      )}
    >
      <Image
        source={BADGE_SOURCE}
        style={{ width: BADGE_WIDTH, height: BADGE_HEIGHT }}
        contentFit="contain"
        alt="App Store에서 다운로드"
      />
    </LinkPressable>
  );
}

export { AppStoreBadge };
export type { AppStoreBadgeProps };
