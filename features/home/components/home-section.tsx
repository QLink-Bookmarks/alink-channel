import * as React from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import { sectionErrorLine } from "../lib/section-error-line";

import { ChevronRight } from "lucide-react-native/icons";

type HomeSectionProps = {
  title: string;
  titleRef?: React.Ref<React.ComponentRef<typeof Text>>;
  count?: number;
  introduction?: React.ReactNode;
  moreLabel?: string;
  onMore?: () => void;
  headerActions?: React.ReactNode;
  inlineHeader?: boolean;
  isError?: boolean;
  showSeparator?: boolean;
  children?: React.ReactNode;
};

function HomeSection({
  title,
  titleRef,
  count,
  introduction,
  moreLabel = "더보기",
  onMore,
  headerActions,
  inlineHeader = false,
  isError,
  showSeparator = true,
  children,
}: HomeSectionProps) {
  const titleId = React.useId();
  return (
    <View
      role="region"
      aria-labelledby={titleId}
      className={cn(
        "min-w-0 gap-3",
        !inlineHeader && "web:min-[1121px]:flex-row web:min-[1121px]:gap-[3%]",
        showSeparator && "border-t border-border-soft pt-[26px] web:min-[769px]:pt-8",
      )}
    >
      <View
        className={cn(
          "min-w-0 flex-row flex-wrap items-center gap-x-2 gap-y-1.5",
          !inlineHeader &&
            "web:min-[1121px]:w-[22%] web:min-[1121px]:shrink-0 web:min-[1121px]:flex-col web:min-[1121px]:items-start",
        )}
      >
        <View
          className={cn(
            "min-w-0 flex-1 flex-row items-center gap-2",
            inlineHeader
              ? "web:min-[1121px]:min-h-11"
              : "web:min-[1121px]:w-full web:min-[1121px]:flex-none",
          )}
        >
          <Text
            ref={titleRef}
            nativeID={titleId}
            variant="h2"
            accessibilityRole="header"
            numberOfLines={1}
            className="min-w-0 shrink border-0 pb-0 text-[19px] font-bold leading-[25px] web:min-[769px]:text-2xl web:min-[769px]:leading-[26px]"
          >
            {title}
          </Text>
          {!isError && count !== undefined ? (
            <Text className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
              {count}개
            </Text>
          ) : null}
        </View>
        {!isError && (headerActions || onMore) ? (
          <View
            className={cn(
              "shrink-0 flex-row items-center gap-1",
              !inlineHeader && "web:min-[1121px]:order-last",
            )}
          >
            {headerActions}
            {onMore ? (
              <Button
                accessibilityLabel={`${title} 더보기`}
                variant="ghost"
                className={cn(
                  "min-h-11 !min-w-11 justify-end px-0",
                  !inlineHeader && "web:min-[1121px]:justify-start",
                )}
                onPress={onMore}
              >
                <View className="flex-row items-center gap-0.5">
                  <Text className="text-base font-semibold text-muted-foreground web:group-hover:text-foreground">
                    {moreLabel}
                  </Text>
                  <Icon
                    as={ChevronRight}
                    aria-hidden
                    importantForAccessibility="no"
                    className="size-3.5 text-muted-foreground web:group-hover:text-foreground"
                  />
                </View>
              </Button>
            ) : null}
          </View>
        ) : null}
        {!isError && introduction ? (
          <Text className="w-full text-sm text-muted-foreground">{introduction}</Text>
        ) : null}
      </View>
      <View className={cn("min-w-0", !inlineHeader && "web:min-[1121px]:flex-1")}>
        {isError ? (
          <Text className="text-sm text-muted-foreground">{sectionErrorLine(title)}</Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

export { HomeSection };
export type { HomeSectionProps };
