import * as React from "react";
import { type LayoutChangeEvent, Pressable, type TextInput, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react-native";
import { X } from "lucide-react-native/icons";

type TopbarSearchAction = {
  label?: string;
  icon?: LucideIcon;
  onPress?: () => void;
};

function TopbarSearchField({
  className,
  variant = "search",
  value,
  placeholder = "검색",
  leftSlot,
  onLeftSlotLayout,
  rightSlot,
  action,
  readOnly,
  inputRef,
  onPress,
  onChange,
  onSubmit,
}: React.ComponentProps<typeof View> & {
  variant?: "default" | "search" | "list" | "wide-list" | "sidebar-list" | "emoji";
  value?: string;
  placeholder?: string;
  leftSlot?: React.ReactNode;
  onLeftSlotLayout?: (event: LayoutChangeEvent) => void;
  rightSlot?: React.ReactNode;
  action?: TopbarSearchAction;
  readOnly?: boolean;
  /** Forwarded ref onto the underlying Input so callers can imperatively focus the field. */
  inputRef?: React.Ref<TextInput>;
  onPress?: () => void;
  onChange?: (value: string) => void;
  onSubmit?: () => void;
}) {
  const SearchContainer = readOnly ? Pressable : View;
  const [isFocused, setIsFocused] = React.useState(false);
  const searchInputRef = React.useRef<TextInput>(null);
  const isComposing = React.useRef(false);
  const [hasCompositionText, setHasCompositionText] = React.useState(false);
  const isCompact = variant === "wide-list" || variant === "sidebar-list";
  const canClear = !readOnly && Boolean(onChange);
  const showClear = canClear && (Boolean(value) || hasCompositionText);
  const isWeb = process.env.EXPO_OS === "web";

  React.useImperativeHandle(inputRef, () => searchInputRef.current!, []);

  React.useEffect(() => {
    if (process.env.EXPO_OS !== "web" || readOnly) return;
    const input = searchInputRef.current as unknown as HTMLInputElement;
    function handleCompositionStart() {
      isComposing.current = true;
    }
    function handleCompositionEnd() {
      isComposing.current = false;
      setHasCompositionText(false);
    }
    function handleInput() {
      if (isComposing.current) setHasCompositionText(Boolean(input.value));
    }
    input.addEventListener("compositionstart", handleCompositionStart);
    input.addEventListener("compositionend", handleCompositionEnd);
    input.addEventListener("input", handleInput);
    return () => {
      input.removeEventListener("compositionstart", handleCompositionStart);
      input.removeEventListener("compositionend", handleCompositionEnd);
      input.removeEventListener("input", handleInput);
    };
  }, [readOnly]);

  function handleClear() {
    const input = searchInputRef.current;
    if (!input) return;

    if (process.env.EXPO_OS === "web" && isComposing.current) {
      input.blur();
      input.clear();
      (input as unknown as HTMLInputElement).dispatchEvent(new CompositionEvent("compositionend"));
    } else {
      input.clear();
      onChange?.("");
    }
    input.focus();
  }

  return (
    <SearchContainer
      className={cn(
        "flex-row items-center gap-2",
        variant === "emoji" ? "h-11 pl-3" : "border border-input bg-card px-3",
        !isCompact && variant !== "emoji" && "shadow-sm shadow-black/5",
        variant === "default" && "rounded-2xl py-1",
        variant === "search" && (showClear ? "rounded-full" : "rounded-full py-1"),
        variant === "list" && "rounded-full py-1",
        isCompact && "h-8 rounded-full pl-[11px] pr-0",
        variant === "wide-list" && "border-border",
        variant === "sidebar-list" && "border-sidebar-border bg-transparent",
        readOnly && "web:cursor-pointer web:hover:border-primary",
        isFocused &&
          variant !== "emoji" &&
          (isCompact ? "border-primary" : "border-2 border-primary"),
        className,
      )}
      onPress={readOnly ? onPress : undefined}
    >
      {variant === "emoji" ? (
        <View
          pointerEvents="none"
          className={cn(
            "absolute inset-x-0 top-1 h-9 rounded-xl border border-input bg-card shadow-sm shadow-black/5",
            isFocused && "border-ring",
          )}
        />
      ) : null}
      {leftSlot ? (
        <View
          className="shrink-0"
          onLayout={onLeftSlotLayout}
          testID="topbar-search-left-slot"
        >
          {leftSlot}
        </View>
      ) : null}
      <Input
        ref={searchInputRef}
        editable={!readOnly}
        pointerEvents={readOnly ? "none" : undefined}
        variant="inline"
        className={cn(
          "h-7 min-w-0 flex-1 border-none px-0 py-0",
          variant === "default" ? "text-base" : "text-sm",
          variant === "emoji" && "web:relative web:z-10",
          variant === "emoji" && !showClear && "pr-3",
          readOnly && "web:pointer-events-none",
        )}
        placeholder={placeholder}
        accessibilityLabel={readOnly ? undefined : placeholder}
        value={value}
        onChangeText={onChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onSubmitEditing={onSubmit}
      />
      {canClear && (showClear || !isWeb) ? (
        <Pressable
          accessible={showClear}
          accessibilityElementsHidden={!showClear}
          importantForAccessibility={showClear ? "auto" : "no-hide-descendants"}
          accessibilityRole={showClear ? "button" : "none"}
          accessibilityLabel="검색어 지우기"
          pointerEvents={showClear ? "auto" : "none"}
          className={cn(
            "shrink-0 items-center justify-center rounded-full web:outline-none web:focus-visible:ring-2 web:focus-visible:ring-inset web:focus-visible:ring-ring",
            isWeb && "group/clear-search",
            showClear ? (isCompact ? "size-8" : "size-11") : "absolute right-0 size-0 opacity-0",
            showClear && variant === "list" && "-my-1.5",
          )}
          {...(isWeb && {
            onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
          })}
          onPress={handleClear}
        >
          <Icon
            aria-hidden
            accessibilityElementsHidden
            as={X}
            className="size-4 text-muted-foreground web:group-hover/clear-search:text-foreground"
          />
        </Pressable>
      ) : null}
      {rightSlot ? <View className="shrink-0">{rightSlot}</View> : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-9 min-w-9 flex-row items-center justify-center gap-1 rounded-full bg-accent px-3"
          onPress={action.onPress}
        >
          {action.icon ? (
            <Icon
              as={action.icon}
              className="size-4 text-accent-foreground"
            />
          ) : null}
          {action.label ? (
            <Text className="text-xs font-medium text-accent-foreground">{action.label}</Text>
          ) : null}
        </Pressable>
      ) : null}
    </SearchContainer>
  );
}

export { TopbarSearchField };
export type { TopbarSearchAction };
