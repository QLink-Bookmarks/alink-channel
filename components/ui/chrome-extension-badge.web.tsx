import type * as React from "react";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { CHROME_EXTENSION_URL } from "@/lib/download-urls";
import { cn } from "@/lib/utils";

import { Puzzle, Star } from "lucide-react-native/icons";

type ChromeExtensionBadgeProps = {
  className?: string;
};

type LinkPressableProps = React.ComponentProps<typeof Pressable> & {
  href: string;
  hrefAttrs: { target: string; rel: string };
};

const LinkPressable = Pressable as React.ComponentType<LinkPressableProps>;

const CHROME_LETTERS = [
  ["C", "#1967D2"],
  ["h", "#C5221F"],
  ["r", "#B06000"],
  ["o", "#1967D2"],
  ["m", "#188038"],
  ["e", "#C5221F"],
];

function ChromeExtensionBadge({ className }: ChromeExtensionBadgeProps) {
  return (
    <LinkPressable
      accessibilityRole="link"
      accessibilityLabel="Chrome Extension 다운로드 하기 (새 탭)"
      href={CHROME_EXTENSION_URL}
      hrefAttrs={{ target: "_blank", rel: "noopener noreferrer" }}
      className={cn(
        "h-11 shrink-0 justify-center rounded-lg active:opacity-70 web:cursor-pointer web:transition-opacity web:hover:opacity-80 web:focus-visible:outline-2 web:focus-visible:outline-offset-2 web:focus-visible:outline-foreground web:focus-visible:[outline-style:solid]",
        className,
      )}
    >
      <View className="relative h-10 flex-row items-center gap-1.5 rounded-lg border border-[#747775] bg-white pl-2 pr-2.5 web:min-[360px]:gap-2 web:min-[360px]:pl-2.5 web:min-[360px]:pr-3.5">
        <Icon
          as={Puzzle}
          aria-hidden
          size={20}
          className="text-[#444746]"
        />
        <View className="gap-px">
          <Text className="text-xs font-bold leading-none text-[#1F1F1F] web:whitespace-nowrap web:min-[360px]:text-sm web:min-[360px]:leading-none">
            {CHROME_LETTERS.map(([letter, color]) => (
              <Text
                key={letter}
                className="text-[length:inherit] font-bold leading-none"
                style={{ color }}
              >
                {letter}
              </Text>
            ))}
            {" Extension"}
          </Text>
          <Text className="text-[10.5px] font-medium leading-none text-[#444746]">
            다운로드 하기
          </Text>
        </View>
        <View
          className="pointer-events-none absolute -right-2 -top-2"
          testID="chrome-extension-recommendation"
        >
          <Icon
            as={Star}
            aria-hidden
            size={22}
            fill="#FFE03D"
            strokeWidth={1.5}
            className="text-[#1F1F1F]"
          />
        </View>
      </View>
    </LinkPressable>
  );
}

export { ChromeExtensionBadge };
export type { ChromeExtensionBadgeProps };
