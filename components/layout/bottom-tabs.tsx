import * as React from "react";
import { type LayoutChangeEvent, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useToastScreenFocused } from "@/lib/hooks/use-toast-bottom-offset";
import { cn } from "@/lib/utils";
import { useChromeStore } from "@/stores/chrome";
import { notifyToastBottomControlPress } from "@/stores/toast-bottom-controls";

import type { LucideIcon } from "lucide-react-native";

// View scope: 모바일 전용. md >= 769px에서는 사용하지 않는다.

const isWeb = process.env.EXPO_OS === "web";

type BottomTabItem = {
  key: string;
  label: string;
  icon: LucideIcon;
};

function BottomTabs({
  className,
  value,
  items,
  onValueChange,
  style,
  ...props
}: React.ComponentProps<typeof View> & {
  value: string;
  items: readonly BottomTabItem[];
  onValueChange?: (value: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const isFocused = useToastScreenFocused();
  const height = React.useRef(0);
  const setBottomTabsHeight = useChromeStore((state) => state.setBottomTabsHeight);

  React.useLayoutEffect(() => {
    if (!isFocused) return;
    setBottomTabsHeight(height.current);
    return () => setBottomTabsHeight(0);
  }, [isFocused, setBottomTabsHeight]);

  const handleLayout = React.useCallback(
    (event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
      if (isFocused) setBottomTabsHeight(height.current);
    },
    [isFocused, setBottomTabsHeight],
  );

  const handleTabPress = (key: string) => {
    notifyToastBottomControlPress();
    onValueChange?.(key);
  };

  return (
    <View
      {...(isWeb ? { role: "navigation", "aria-label": "하단 내비게이션" } : {})}
      className={cn(
        "flex-row border-t border-border bg-background px-2 pb-2 pt-1 md:hidden",
        className,
      )}
      style={[
        {
          paddingBottom: insets.bottom + 8,
        },
        style,
      ]}
      onLayout={handleLayout}
      {...props}
    >
      {items.map((item) => {
        const active = item.key === value;

        return (
          <Pressable
            key={item.key}
            accessibilityRole={isWeb ? "button" : undefined}
            aria-current={isWeb && active ? "page" : undefined}
            className="flex-1 items-center gap-1 py-1"
            onPress={() => handleTabPress(item.key)}
          >
            <View className={cn("rounded-full p-2", active && "bg-primary/10")}>
              <Icon
                as={item.icon}
                className={cn("size-5", active ? "text-primary" : "text-muted-foreground")}
              />
            </View>
            <Text
              className={cn(
                "text-xs font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export { BottomTabs };
export type { BottomTabItem };
