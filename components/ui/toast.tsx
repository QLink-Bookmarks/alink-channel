import * as React from "react";
import { type GestureResponderEvent, type LayoutChangeEvent, Pressable, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { ToastVariant } from "@/stores/toast-store";

import { CircleCheck, CircleX, Info, X } from "lucide-react-native/icons";

const isStorybookVite = typeof process !== "undefined" && process.env.STORYBOOK_VITE === "true";
const isWeb = isStorybookVite || process.env.EXPO_OS === "web";
const tone = {
  success: {
    icon: CircleCheck,
    tint: "bg-success/10",
    border: "border-success/80 dark:border-success/[.65]",
    strip: "border-success",
    ink: "text-success",
    bar: "bg-[hsl(var(--success-text))]",
  },
  error: {
    icon: CircleX,
    tint: "bg-destructive/10",
    border: "border-destructive/80 dark:border-destructive/[.65]",
    strip: "border-destructive",
    ink: "text-destructive",
    bar: "bg-[hsl(var(--destructive-text))]",
  },
  info: {
    icon: Info,
    tint: "bg-primary/10",
    border: "border-primary/80 dark:border-primary/[.65]",
    strip: "border-primary",
    ink: "text-accent-foreground",
    bar: "bg-accent-foreground",
  },
};

type ToastPressable = React.ComponentRef<typeof Pressable>;
type ToastProps = React.ComponentProps<typeof View> & {
  variant?: ToastVariant;
  title: string;
  description?: string;
  dismissible?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: (event: GestureResponderEvent) => void;
  closeRef?: React.Ref<ToastPressable>;
  onContentLayout?: (event: LayoutChangeEvent) => void;
  onBodyPress?: (event: GestureResponderEvent) => void;
  onExpand?: () => void;
  expandLabel?: string;
  behindHeight?: number;
  remainingMs?: number;
  deadline?: number | null;
  durationMs?: number;
};

function ToastProgress({
  className,
  remainingMs,
  deadline,
  durationMs,
}: {
  className: string;
  remainingMs: number;
  deadline: number | null;
  durationMs: number;
}) {
  const progress = useSharedValue(1);

  React.useEffect(() => {
    const timeLeft = deadline === null ? remainingMs : Math.max(0, deadline - Date.now());
    progress.set(Math.min(1, timeLeft / durationMs));
    if (deadline !== null) {
      progress.set(
        withTiming(0, {
          duration: timeLeft,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        }),
      );
    }
    return () => cancelAnimation(progress);
  }, [deadline, durationMs, progress, remainingMs]);

  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.get() }] }));

  return (
    <View
      className="absolute inset-x-0 bottom-0 h-[3px]"
      pointerEvents="none"
    >
      <Animated.View
        style={[{ height: "100%", transformOrigin: "left center" }, style]}
        testID="toast-time-remaining"
      >
        <View className={cn("h-full", className)} />
      </Animated.View>
    </View>
  );
}

function Toast({
  className,
  variant = "info",
  title,
  description,
  dismissible = true,
  actionLabel,
  onAction,
  onDismiss,
  closeRef,
  onContentLayout,
  onBodyPress,
  onExpand,
  expandLabel,
  behindHeight,
  remainingMs = 1,
  deadline = null,
  durationMs = 1,
  style,
  ...props
}: ToastProps) {
  const colors = tone[variant];
  const behind = behindHeight !== undefined;
  const action =
    actionLabel && onAction ? (
      <Pressable
        accessibilityRole="button"
        className="ml-auto min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-1.5 web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-ring"
        tabIndex={behind ? -1 : undefined}
        onPress={onAction}
      >
        <Text className="text-md font-bold underline web:select-none">{actionLabel}</Text>
      </Pressable>
    ) : null;

  return (
    <View
      className={cn(
        "relative w-full max-w-sm overflow-hidden rounded-[16px] border bg-card web:[touch-action:none]",
        behind ? colors.strip : colors.border,
        className,
      )}
      style={[style, behind && { height: behindHeight }]}
      pointerEvents="auto"
      {...props}
    >
      <View
        className={cn("absolute inset-0", colors.tint)}
        pointerEvents="none"
      />
      <View
        aria-hidden={behind || undefined}
        accessibilityElementsHidden={behind}
        importantForAccessibility={behind ? "no-hide-descendants" : "auto"}
        className={cn("shrink-0", behind && "opacity-0")}
        pointerEvents={behind ? "none" : "box-none"}
        onLayout={onContentLayout}
      >
        {onBodyPress && !behind ? (
          <Pressable
            accessible={false}
            className="absolute inset-0"
            tabIndex={-1}
            onPress={onBodyPress}
          />
        ) : null}
        <View
          className={cn(
            "min-h-11 flex-row items-start gap-2.5 pl-3.5",
            dismissible && onDismiss ? "pr-11" : "pr-3.5",
          )}
          pointerEvents="box-none"
        >
          <View
            className="h-11 justify-center"
            pointerEvents="none"
          >
            <Icon
              as={colors.icon}
              className={colors.ink}
              size={19}
            />
          </View>
          <View
            className={cn("min-w-0 flex-1", !description && "flex-row flex-wrap items-center")}
            pointerEvents="box-none"
          >
            <View
              className={cn(
                "max-w-full shrink-0 justify-center",
                description ? "gap-0.5 py-3" : "min-h-11 py-2.5",
              )}
              pointerEvents="none"
            >
              <Text
                className="text-md font-semibold leading-[22px] web:select-none web:break-keep"
                numberOfLines={description ? 2 : 4}
                accessibilityActions={
                  !isWeb && expandLabel ? [{ name: expandLabel, label: expandLabel }] : undefined
                }
                onAccessibilityAction={
                  onExpand
                    ? (event) => {
                        if (event.nativeEvent.actionName === expandLabel) onExpand();
                      }
                    : undefined
                }
              >
                {title}
              </Text>
              {description ? (
                <Text
                  className="text-md leading-5 text-muted-foreground web:select-none web:break-keep"
                  numberOfLines={3}
                >
                  {description}
                </Text>
              ) : null}
            </View>
            {action}
          </View>
        </View>
        {dismissible && onDismiss ? (
          <Pressable
            ref={closeRef}
            accessibilityRole="button"
            accessibilityLabel="닫기"
            tabIndex={behind ? -1 : undefined}
            className="absolute right-0 top-0 size-11 items-center justify-center rounded-lg web:hover:bg-foreground/5 web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:-outline-offset-2 web:focus-visible:outline-ring"
            onPress={onDismiss}
          >
            <Icon
              as={X}
              className="text-muted-foreground"
              size={16}
            />
          </Pressable>
        ) : null}
        {isWeb && expandLabel && onExpand ? (
          <Pressable
            accessibilityRole="button"
            className="sr-only web:focus-visible:not-sr-only web:focus-visible:absolute web:focus-visible:inset-x-2 web:focus-visible:bottom-1 web:focus-visible:z-10 web:focus-visible:rounded-md web:focus-visible:border-2 web:focus-visible:border-ring web:focus-visible:bg-card web:focus-visible:p-2"
            testID="toast-expand"
            onPress={onExpand}
          >
            <Text className="font-semibold">{expandLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      {!behind ? (
        <ToastProgress
          className={colors.bar}
          deadline={deadline}
          durationMs={durationMs}
          remainingMs={remainingMs}
        />
      ) : null}
    </View>
  );
}

export { Toast };
export type { ToastPressable };
