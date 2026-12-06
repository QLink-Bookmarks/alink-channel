import * as React from "react";
import { type LayoutChangeEvent, Pressable, type TextInput } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

import { TopbarSearchField } from "./topbar-search-field";

import { Search } from "lucide-react-native/icons";

function ListSearchField({
  value,
  variant = "list",
  onChange,
  placeholder,
  inputRef,
  onClose,
  hideIcon = false,
  onIconLayout,
}: {
  value: string;
  variant?: "list" | "wide-list" | "sidebar-list";
  onChange: (value: string) => void;
  placeholder: string;
  inputRef?: React.Ref<TextInput>;
  onClose?: () => void;
  hideIcon?: boolean;
  onIconLayout?: (event: LayoutChangeEvent) => void;
}) {
  return (
    <TopbarSearchField
      variant={variant}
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
        onClose ? (
          <Pressable
            accessibilityRole="button"
            className="p-2"
            onPress={onClose}
          >
            <Text>닫기</Text>
          </Pressable>
        ) : null
      }
    />
  );
}

export { ListSearchField };
