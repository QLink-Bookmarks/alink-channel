import { type LayoutChangeEvent, Pressable, TextInput, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import { useShareTheme } from "./share-theme";

import { Check } from "lucide-react-native/icons";

const FOLDER_NAME_LIMIT = 100;
const FOLDER_NAME_PLACEHOLDER = "새 폴더 이름";

type ShareFolderInputProps = {
  name: string;
  error: string | null;
  isCreating: boolean;
  onChangeName: (name: string) => void;
  onSubmit: (name?: string) => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

function limitFolderName(name: string) {
  return name.length <= FOLDER_NAME_LIMIT
    ? name
    : name.slice(0, FOLDER_NAME_LIMIT).replace(/[\uD800-\uDBFF]$/, "");
}

function ShareFolderInput({
  name,
  error,
  isCreating,
  onChangeName,
  onSubmit,
  onLayout,
}: ShareFolderInputProps) {
  const { tokens } = useShareTheme();
  const isDisabled = isCreating || !name.trim();

  return (
    <View
      className="gap-1"
      onLayout={onLayout}
    >
      <View className="h-12 flex-row items-center">
        <TextInput
          accessibilityLabel={FOLDER_NAME_PLACEHOLDER}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          className="h-12 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-base text-foreground"
          placeholder={FOLDER_NAME_PLACEHOLDER}
          placeholderTextColor={tokens.mutedForeground}
          returnKeyType="done"
          style={{ textDecorationLine: "none" }}
          submitBehavior="submit"
          value={name}
          onChangeText={(text) => onChangeName(limitFolderName(text))}
          onSubmitEditing={({ nativeEvent }) => onSubmit(limitFolderName(nativeEvent.text))}
        />
        <Pressable
          accessibilityLabel="폴더 만들기"
          accessibilityRole="button"
          accessibilityState={{ busy: isCreating }}
          className={cn(
            "group size-12 shrink-0 items-center justify-center",
            isDisabled && "opacity-50",
          )}
          disabled={isDisabled}
          onPress={() => onSubmit()}
        >
          <View className="size-8 items-center justify-center rounded-full bg-muted group-active:bg-accent">
            <Icon
              as={Check}
              className="size-[18px] text-foreground"
            />
          </View>
        </Pressable>
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          className="px-1 text-sm text-destructive"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export { ShareFolderInput };
