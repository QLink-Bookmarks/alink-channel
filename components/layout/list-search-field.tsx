import * as React from "react";
import { type LayoutChangeEvent, Pressable, type TextInput, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

import { TopbarSearchField } from "./topbar-search-field";

import { Search, X } from "lucide-react-native/icons";

function ListSearchField({
  value,
  onChange,
  placeholder,
  inputRef,
  onClose,
  hideIcon = false,
  onIconLayout,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputRef?: React.Ref<TextInput>;
  onClose?: () => void;
  hideIcon?: boolean;
  onIconLayout?: (event: LayoutChangeEvent) => void;
}) {
  return (
    <TopbarSearchField
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      inputRef={inputRef}
      onLeftSlotLayout={onIconLayout}
      leftSlot={
        <Icon
          as={Search}
          className={hideIcon ? "size-4 opacity-0" : "size-4 text-muted-foreground"}
        />
      }
      rightSlot={
        <View className="flex-row items-center">
          {value ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="검색어 지우기"
              className="p-2"
              onPress={() => onChange("")}
            >
              <Icon
                as={X}
                className="size-4 text-muted-foreground"
              />
            </Pressable>
          ) : null}
          {onClose ? (
            <Pressable
              accessibilityRole="button"
              className="p-2"
              onPress={onClose}
            >
              <Text>닫기</Text>
            </Pressable>
          ) : null}
        </View>
      }
    />
  );
}

export { ListSearchField };
