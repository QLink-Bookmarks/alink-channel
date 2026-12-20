import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";

import { Favicon } from "@/components/ui/favicon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import type { LinkListItem } from "@/features/links/types";
import { cn } from "@/lib/utils";

import { getDomainFromUrl } from "../lib/link-card-mapper";
import { PAGE_LIMIT } from "./card-pager";

import { Image } from "expo-image";
import { type Href, Link, useRouter } from "expo-router";

const isWeb = process.env.EXPO_OS === "web";
const isIOS = process.env.EXPO_OS === "ios";
const cardClassName =
  "min-w-0 flex-1 rounded-xl border border-border bg-card web:min-[1121px]:rounded-[14px]";
const previewClassName =
  "aspect-[2/1] rounded-t-[11px] web:min-[1121px]:aspect-[1.55] web:min-[1121px]:rounded-[10px]";

type HomeLinkCardProps = {
  link: LinkListItem;
  reason: string;
  summary?: string | null;
  href: Href;
  isActive: boolean;
  previewActions?: React.ReactNode;
  onFocusTarget?: (focus: (() => void) | null) => void;
};

function HomeLinkCard({
  link,
  reason,
  summary,
  href,
  isActive,
  previewActions,
  onFocusTarget,
}: HomeLinkCardProps) {
  const router = useRouter();
  const [failedThumbnail, setFailedThumbnail] = React.useState<string | null>(null);
  const { url, title, thumbnailUrl, faviconUrl } = link;
  const domain = getDomainFromUrl(url);
  const accessibilityLabel = `${title}, ${reason}`;

  function handleOpen() {
    router.push(href);
  }

  const card = (
    <Pressable
      ref={
        !isIOS && onFocusTarget
          ? (node) => {
              onFocusTarget(
                node &&
                  (() => {
                    if (isWeb) node.focus();
                    else AccessibilityInfo.sendAccessibilityEvent(node, "focus");
                  }),
              );
            }
          : undefined
      }
      accessible={!isIOS && isActive}
      accessibilityRole={isActive ? "link" : "none"}
      accessibilityLabel={isIOS ? undefined : accessibilityLabel}
      tabIndex={isWeb ? (isActive ? 0 : -1) : undefined}
      onPress={isWeb ? undefined : handleOpen}
      className="native:grow min-w-0 rounded-xl active:bg-muted web:flex-1 web:hover:bg-muted web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-offset-[-2px] web:focus-visible:outline-ring web:min-[1121px]:gap-3 web:min-[1121px]:rounded-[13px] web:min-[1121px]:p-3"
    >
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        className={cn("items-center justify-center overflow-hidden bg-accent", previewClassName)}
        testID="home-link-preview"
      >
        {thumbnailUrl && failedThumbnail !== thumbnailUrl ? (
          <Image
            className="absolute inset-0"
            contentFit="cover"
            source={thumbnailUrl}
            onError={() => setFailedThumbnail(thumbnailUrl)}
          />
        ) : (
          <View className="min-w-0 flex-row items-center gap-2 px-3 web:min-[1121px]:flex-col">
            <Favicon
              url={faviconUrl ?? undefined}
              fallback={domain[0]?.toUpperCase()}
              size="sm"
              className="web:min-[1121px]:size-10 web:min-[1121px]:rounded-xl web:min-[1121px]:bg-card"
            />
            <Text
              className="shrink text-sm font-medium text-accent-foreground"
              numberOfLines={1}
            >
              {domain}
            </Text>
          </View>
        )}
      </View>
      <View className="min-w-0 grow gap-1 p-3 web:min-[1121px]:gap-0 web:min-[1121px]:p-0">
        <Text
          aria-hidden={isIOS}
          className="text-xs font-semibold text-primary web:min-[1121px]:mb-1.5 web:min-[1121px]:text-[12.5px] web:min-[1121px]:leading-[18.75px] web:min-[1121px]:text-muted-foreground"
          numberOfLines={1}
        >
          {reason}
        </Text>
        <Text
          ref={
            isIOS && onFocusTarget
              ? (node) => {
                  onFocusTarget(
                    node &&
                      (() =>
                        AccessibilityInfo.sendAccessibilityEvent(node as unknown as View, "focus")),
                  );
                }
              : undefined
          }
          accessible={isIOS && isActive ? true : undefined}
          accessibilityRole={isIOS && isActive ? "link" : undefined}
          accessibilityLabel={isIOS && isActive ? accessibilityLabel : undefined}
          onPress={isIOS ? handleOpen : undefined}
          className="text-base font-semibold leading-snug web:min-[1121px]:text-balance web:min-[1121px]:text-[17px] web:min-[1121px]:font-bold web:min-[1121px]:leading-[23.8px]"
          numberOfLines={2}
        >
          {title}
        </Text>
        {summary?.trim() ? (
          <Text
            aria-hidden={isIOS}
            className="text-sm leading-snug text-muted-foreground web:min-[1121px]:mt-1.5 web:min-[1121px]:text-md web:min-[1121px]:leading-[23.1px]"
            numberOfLines={2}
          >
            {summary}
          </Text>
        ) : null}
        <Text
          aria-hidden={isIOS}
          className="text-xs text-muted-foreground web:min-[1121px]:mt-auto web:min-[1121px]:pt-3 web:min-[1121px]:text-[12.5px] web:min-[1121px]:leading-[18.75px]"
          numberOfLines={1}
        >
          {domain}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View
      className={cn("relative", cardClassName)}
      testID="home-link-card"
    >
      {isWeb ? (
        <Link
          asChild
          href={href}
        >
          {card}
        </Link>
      ) : (
        card
      )}
      {previewActions}
    </View>
  );
}

function HomeLinkCardsSkeleton({ isWide, testID }: { isWide: boolean; testID?: string }) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row gap-3 web:min-[1121px]:gap-[18px]"
      testID={testID}
    >
      {Array.from({ length: isWide ? PAGE_LIMIT : 1 }, (_, index) => (
        <View
          className={cn("web:min-[1121px]:gap-2.5 web:min-[1121px]:p-3", cardClassName)}
          key={index}
        >
          <Skeleton
            className={previewClassName}
            testID="home-link-preview-skeleton"
          />
          <View className="gap-2 p-3 web:min-[1121px]:gap-2.5 web:min-[1121px]:p-0">
            <Skeleton
              shape="text"
              className="h-3 w-1/2"
            />
            <Skeleton
              shape="text"
              className="w-4/5"
            />
            <Skeleton
              shape="text"
              className="h-3 w-1/3"
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export { HomeLinkCard, HomeLinkCardsSkeleton };
