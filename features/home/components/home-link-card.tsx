import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";

import { Favicon } from "@/components/ui/favicon";
import { Text } from "@/components/ui/text";
import type { LinkListItem } from "@/features/links/types";

import { getDomainFromUrl } from "../lib/link-card-mapper";

import { Image } from "expo-image";
import { type Href, Link, useRouter } from "expo-router";

const isWeb = process.env.EXPO_OS === "web";
const isIOS = process.env.EXPO_OS === "ios";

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
      className="native:grow min-w-0 rounded-xl active:bg-muted web:flex-1 web:hover:bg-muted web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-offset-[-2px] web:focus-visible:outline-ring"
    >
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        className="aspect-[2/1] items-center justify-center overflow-hidden rounded-t-[11px] bg-accent web:min-[769px]:aspect-auto web:min-[769px]:h-24"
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
          <View className="min-w-0 flex-row items-center gap-2 px-3">
            <Favicon
              url={faviconUrl ?? undefined}
              fallback={domain[0]?.toUpperCase()}
              size="sm"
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
      <View className="min-w-0 grow gap-1 p-3 web:min-[769px]:grow-0">
        <Text
          aria-hidden={isIOS}
          className="text-xs font-semibold text-primary"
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
          className="text-base font-semibold leading-snug"
          numberOfLines={2}
        >
          {title}
        </Text>
        {summary?.trim() ? (
          <Text
            aria-hidden={isIOS}
            className="text-sm leading-snug text-muted-foreground"
            numberOfLines={2}
          >
            {summary}
          </Text>
        ) : null}
        <Text
          aria-hidden={isIOS}
          className="text-xs text-muted-foreground"
          numberOfLines={1}
        >
          {domain}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View
      className="relative min-w-0 flex-1 rounded-xl border border-border bg-card"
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

export { HomeLinkCard };
