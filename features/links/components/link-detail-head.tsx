import * as React from "react";
import { Pressable, View } from "react-native";

import { ActivityIndicator } from "@/components/ui/activity-indicator";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { formatLinkStatus, getDomainFromUrl } from "@/features/home/lib/link-card-mapper";
import { AI_FAILURE_STATUS_TEXT_CLASSES } from "@/features/links/lib/ai-failure-reason";
import { isPreviewableUrl } from "@/features/links/lib/link-preview/link-preview-result";
import { openLinkUrl } from "@/features/links/lib/open-link-url";
import type { LinkDetail } from "@/features/links/types";
import { cn } from "@/lib/utils";

import { FOCUS_RING_CLASS_NAME, HoverLabel } from "./link-detail-parts";
import { LinkThumbnail } from "./link-thumbnail/link-thumbnail";

import { ExternalLink } from "lucide-react-native/icons";

type LinkDetailHeadProps = {
  mode: "panel" | "screen";
  url: string;
  title: string;
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  isVideo?: boolean;
  status?: LinkDetail["status"];
  aiFailure?: LinkDetail["aiFailure"];
  workModel?: string | null;
  readOnly?: boolean;
  onOpenOriginal?: () => void;
};

const SOURCE_HIT_SLOP = { top: 12, bottom: 12, left: 4, right: 4 };

// What the link is: the representative image (a low domain fallback without one), the
// title, and one meta line with the source and the AI status.
function LinkDetailHeadBase({
  mode,
  url,
  title,
  thumbnailUrl,
  faviconUrl,
  isVideo,
  status,
  aiFailure,
  workModel,
  readOnly = false,
  onOpenOriginal,
}: LinkDetailHeadProps) {
  const domain = React.useMemo(() => getDomainFromUrl(url), [url]);
  const statusMeta = formatLinkStatus(status, aiFailure?.reason);
  const failureColor =
    statusMeta.variant === "warning" || statusMeta.variant === "error"
      ? AI_FAILURE_STATUS_TEXT_CLASSES[statusMeta.variant]
      : null;
  const hasImage = Boolean(thumbnailUrl);
  const canOpenOriginal = !readOnly || isPreviewableUrl(url);
  const handleOpenOriginal = React.useCallback(() => {
    if (!canOpenOriginal) return;
    openLinkUrl(url);
    onOpenOriginal?.();
  }, [canOpenOriginal, onOpenOriginal, url]);

  return (
    <>
      <HoverLabel label="원본 열기">
        <Pressable
          accessibilityLabel="원본 열기"
          accessibilityRole="link"
          disabled={!canOpenOriginal}
          className={cn(
            "overflow-hidden rounded-[14px] border border-border-soft",
            "web:transition-colors web:hover:border-primary",
            FOCUS_RING_CLASS_NAME,
          )}
          testID="link-detail-image"
          onPress={handleOpenOriginal}
        >
          <LinkThumbnail
            className={cn(hasImage ? "max-h-[240px]" : "aspect-auto h-[120px] bg-surface-elevated")}
            domain={domain}
            fallback="favicon"
            faviconUrl={faviconUrl}
            fit="auto"
            isVideo={isVideo}
            showHint={hasImage}
            testID="link-detail-thumbnail"
            thumbnailUrl={thumbnailUrl}
          />
        </Pressable>
      </HoverLabel>

      <View className="gap-1.5">
        <Text
          aria-level={1}
          className={cn(
            "font-bold text-foreground",
            mode === "panel" ? "text-2xl leading-[27px]" : "text-xl leading-[24.3px]",
          )}
          role="heading"
          testID="link-detail-title"
        >
          {title}
        </Text>
        <View
          className="flex-row flex-wrap items-center gap-1.5"
          testID="link-detail-meta"
        >
          <Pressable
            accessibilityLabel={`원본 열기, ${domain}`}
            accessibilityRole="link"
            disabled={!canOpenOriginal}
            className={cn(
              "group min-w-0 shrink flex-row items-center gap-1.5 rounded-sm",
              FOCUS_RING_CLASS_NAME,
            )}
            hitSlop={SOURCE_HIT_SLOP}
            testID="link-detail-source"
            onPress={handleOpenOriginal}
          >
            <LinkThumbnail
              className="size-4 rounded"
              domain={domain}
              faviconUrl={faviconUrl}
              size="small"
              testID="link-detail-favicon"
            />
            <Text
              className="min-w-0 shrink text-xs font-medium text-muted-foreground web:group-hover:text-foreground web:group-hover:underline"
              numberOfLines={1}
            >
              {domain}
            </Text>
            <Icon
              as={ExternalLink}
              size={12}
              className="text-muted-foreground"
            />
          </Pressable>
          {statusMeta.variant === "progress" ? (
            <>
              <Text className="text-xs text-muted-foreground opacity-60">·</Text>
              <View
                className="flex-row items-center gap-1.5"
                testID="link-detail-status"
              >
                <ActivityIndicator size="small" />
                <Text className="text-xs font-semibold text-primary">{statusMeta.label}</Text>
              </View>
            </>
          ) : null}
          {failureColor ? (
            <View
              className="w-full min-w-0 gap-0.5"
              testID="link-detail-status"
            >
              {workModel ? (
                <Text className="text-xs font-medium text-muted-foreground">{workModel}</Text>
              ) : null}
              <Text
                className={cn("text-xs font-semibold", failureColor)}
                testID="link-detail-failure-reason"
              >
                {statusMeta.label}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </>
  );
}

const LinkDetailHead = React.memo(LinkDetailHeadBase);

export { LinkDetailHead };
