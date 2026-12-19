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
        "min-w-0 gap-3 web:min-[1121px]:flex-row web:min-[1121px]:gap-6",
        showSeparator && "border-t border-border-soft pt-6",
      )}
    >
      <View className="min-w-0 flex-row flex-wrap items-center gap-x-2 gap-y-1.5 web:min-[1121px]:w-[21%] web:min-[1121px]:shrink-0 web:min-[1121px]:flex-col web:min-[1121px]:items-start">
        <View className="min-w-0 flex-row flex-wrap items-center gap-x-2">
          <Text
            ref={titleRef}
            nativeID={titleId}
            variant="h2"
            accessibilityRole="header"
            className="shrink border-0 pb-0 text-xl font-bold"
          >
            {title}
          </Text>
          {!isError && count !== undefined ? (
            <Text className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
              {count}개
            </Text>
          ) : null}
        </View>
        {!isError ? headerActions : null}
        {!isError && onMore ? (
          <Button
            accessibilityLabel={`${title} 더보기`}
            variant="ghost"
            className="ml-auto min-h-11 min-w-11 px-2 web:min-[1121px]:order-last web:min-[1121px]:ml-0"
            onPress={onMore}
          >
            <View className="flex-row items-center gap-0.5">
              <Text className="text-xs font-semibold text-muted-foreground web:group-hover:text-foreground">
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
        {!isError && introduction ? (
          <Text className="w-full text-sm text-muted-foreground">{introduction}</Text>
        ) : null}
      </View>
      <View className="min-w-0 web:min-[1121px]:flex-1">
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
