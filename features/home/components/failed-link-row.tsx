import * as React from "react";
import { Pressable, View } from "react-native";

import { Favicon } from "@/components/ui/favicon";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  AI_FAILURE_STATUS_TEXT_CLASSES,
  getAiFailureStatus,
} from "@/features/links/lib/ai-failure-reason";
import type { LinkListItem } from "@/features/links/types";
import { useWideView } from "@/lib/hooks/use-wide-view";
import { cn } from "@/lib/utils";

import { getDomainFromUrl } from "../lib/link-card-mapper";

import { ChevronRight } from "lucide-react-native/icons";

function FailedLinkRow({
  link,
  ref,
  onPress,
}: {
  link: LinkListItem;
  ref: React.Ref<View>;
  onPress: () => void;
}) {
  const isWideView = useWideView();
  const failure = getAiFailureStatus(link.aiFailure?.reason);
  const domain = getDomainFromUrl(link.url);
  let address = domain;
  try {
    const { pathname } = new URL(link.url);
    if (pathname !== "/") address += pathname;
  } catch {
    address = link.url;
  }

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={`${link.title}, ${failure.label}, 수정해서 다시 정리`}
      className="min-h-11 min-w-0 flex-row items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 active:bg-muted web:hover:bg-muted web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-ring"
      onPress={onPress}
    >
      <Favicon
        aria-hidden
        size="sm"
        className="shrink-0"
        url={link.faviconUrl ?? undefined}
        fallback={domain.charAt(0).toUpperCase()}
      />
      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          numberOfLines={1}
          className="text-[13px] font-semibold"
        >
          {link.title}
        </Text>
        <Text
          numberOfLines={1}
          className="text-xs text-muted-foreground"
        >
          {address}
        </Text>
        <Text
          className={cn("text-xs", AI_FAILURE_STATUS_TEXT_CLASSES[failure.variant])}
          numberOfLines={isWideView ? 1 : 2}
          testID="home-failed-link-reason"
        >
          {failure.label}
        </Text>
      </View>
      <Icon
        aria-hidden
        as={ChevronRight}
        size={16}
        className="shrink-0 text-muted-foreground"
      />
    </Pressable>
  );
}

export { FailedLinkRow };
