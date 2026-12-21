import * as React from "react";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import type { ShareModelOption } from "./share-options";
import { ShareProviderLogo } from "./share-provider-logo";
import { ShareToggleTrack } from "./share-toggle-track";

import { ChevronDown } from "lucide-react-native/icons";

const AI_OPTIONS_LABEL = "AI 정리 옵션";
const GENERATE_ACTION_LABEL = "액션 자동 추가";
const TOUCH_SLOP = { top: 6, bottom: 6 };

type ShareAiOptionsProps = {
  model: ShareModelOption | null;
  generateAction: boolean;
  isLoading: boolean;
  isDisabled: boolean;
  isProviderOpen: boolean;
  providerTriggerRef: React.RefObject<View | null>;
  onOpenProviders: () => void;
  onGenerateActionChange: (value: boolean) => void;
};

function ShareAiOptions({
  model,
  generateAction,
  isLoading,
  isDisabled,
  isProviderOpen,
  providerTriggerRef,
  onOpenProviders,
  onGenerateActionChange,
}: ShareAiOptionsProps) {
  const isPlaceholder = isLoading || !model;

  return (
    <View
      accessibilityLabel={AI_OPTIONS_LABEL}
      className={cn(
        "min-h-[52px] flex-row items-center gap-1 rounded-2xl bg-surface-elevated py-1.5 pl-3.5 pr-1.5",
        isDisabled && "opacity-[0.45]",
      )}
      role="group"
      testID="share-ai-options"
    >
      <Text className="mr-1 shrink-0 text-xs font-semibold text-muted-foreground">
        {AI_OPTIONS_LABEL}
      </Text>
      <Pressable
        ref={providerTriggerRef}
        accessibilityLabel={model ? `AI 제공자, ${model.label}` : "AI 제공자"}
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, expanded: isProviderOpen }}
        className={cn(
          "h-10 min-w-0 shrink flex-row items-center gap-2 rounded-xl px-2.5 active:bg-card",
          isProviderOpen && "bg-card",
        )}
        disabled={isDisabled}
        hitSlop={TOUCH_SLOP}
        testID="share-provider-trigger"
        onPress={onOpenProviders}
      >
        {isPlaceholder ? (
          <Skeleton className="h-3 w-[72px] rounded-full bg-border-soft" />
        ) : (
          <>
            <ShareProviderLogo
              size={18}
              type={model.providerType}
            />
            <Text
              className="min-w-0 shrink text-[13px] font-semibold text-foreground"
              numberOfLines={1}
            >
              {model.label}
            </Text>
          </>
        )}
        <Icon
          as={ChevronDown}
          className="shrink-0 text-muted-foreground"
          size={14}
        />
      </Pressable>
      <View className="min-w-0 flex-1" />
      <Pressable
        accessibilityLabel={GENERATE_ACTION_LABEL}
        accessibilityRole="switch"
        accessibilityState={{ checked: generateAction, disabled: isDisabled }}
        className="h-10 shrink-0 flex-row items-center gap-2 rounded-xl pl-2.5 pr-1"
        disabled={isDisabled}
        hitSlop={TOUCH_SLOP}
        onPress={() => onGenerateActionChange(!generateAction)}
      >
        <Text className="text-[13px] font-medium text-foreground">{GENERATE_ACTION_LABEL}</Text>
        <ShareToggleTrack checked={generateAction} />
      </Pressable>
    </View>
  );
}

export { AI_OPTIONS_LABEL, GENERATE_ACTION_LABEL, ShareAiOptions };
