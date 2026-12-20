import * as React from "react";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  usePopoverContext,
} from "@/components/ui/popover";
import { Text } from "@/components/ui/text";
import {
  FolderPickerList,
  type FolderPickerSelection,
} from "@/features/folders/components/folder-picker-list";
import { cn } from "@/lib/utils";

import { ChevronDown, ChevronRight, FolderOpen } from "lucide-react-native/icons";

const TITLE_MAX_LENGTH = 300;
const URL_PLACEHOLDER = "https://www.example.com";
const URL_REQUIRED_ERROR = "URL을 입력해주세요.";
const POPOVER_FOLDER_LIST_MAX_HEIGHT = 200;

function LinkTitleInput({
  className,
  error,
  isMobile,
  ...props
}: React.ComponentProps<typeof Input> & { error?: string; isMobile: boolean }) {
  return (
    <Input
      accessibilityLabel="제목"
      aria-invalid={Boolean(error)}
      className={cn(
        "rounded-xl px-3.5",
        isMobile ? "h-11 text-base" : "h-10 text-sm",
        className,
        error && "border-destructive/70",
      )}
      maxLength={TITLE_MAX_LENGTH}
      placeholder="링크 제목"
      {...props}
    />
  );
}

function LinkFolderField({
  disabled,
  help,
  isMobile,
  label,
  selectedFolderId,
  onOpenPicker,
  onSelect,
}: {
  disabled: boolean;
  help?: string | null;
  isMobile: boolean;
  label: string;
  selectedFolderId: number | null;
  onOpenPicker: () => void;
  onSelect: (selection: FolderPickerSelection) => void;
}) {
  return (
    <LinkFormField
      help={help}
      label="폴더"
    >
      {isMobile ? (
        <FolderTrigger
          disabled={disabled}
          isMobile
          label={label}
          onPress={onOpenPicker}
        />
      ) : (
        <Popover>
          <PopoverTrigger asChild>
            <FolderTrigger
              disabled={disabled}
              isMobile={false}
              label={label}
            />
          </PopoverTrigger>
          <FolderPickerPopoverContent
            selectedFolderId={selectedFolderId}
            onSelect={onSelect}
          />
        </Popover>
      )}
    </LinkFormField>
  );
}

function LinkFormField({
  children,
  error,
  help,
  label,
  labelTail,
}: {
  children: React.ReactNode;
  error?: string;
  help?: string | null;
  label: string;
  labelTail?: string;
}) {
  return (
    <View className="min-w-0 gap-1.5">
      <View className="flex-row items-center gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">{label}</Text>
        {labelTail ? (
          <Text className="text-xs font-medium text-muted-foreground">{labelTail}</Text>
        ) : null}
      </View>
      {children}
      {error ? (
        <Text className="text-xs font-medium leading-[17px] text-destructive">{error}</Text>
      ) : help ? (
        <Text className="text-xs leading-[17px] text-muted-foreground">{help}</Text>
      ) : null}
    </View>
  );
}

const FolderTrigger = React.forwardRef<
  View,
  { isMobile: boolean; label: string } & Omit<React.ComponentProps<typeof Pressable>, "children">
>(function FolderTrigger({ isMobile, label, ...props }, ref) {
  return (
    <Pressable
      ref={ref}
      accessibilityLabel={`폴더, ${label}`}
      accessibilityRole="button"
      className={cn(
        "flex-row items-center gap-2 rounded-xl border border-input bg-background px-3.5 active:bg-accent web:hover:border-primary",
        isMobile ? "h-11" : "h-10",
      )}
      {...props}
    >
      <Icon
        as={FolderOpen}
        size={isMobile ? 18 : 16}
        className="shrink-0 text-foreground"
      />
      <Text
        className={cn("min-w-0 flex-1 text-foreground", isMobile ? "text-base" : "text-sm")}
        numberOfLines={1}
      >
        {label}
      </Text>
      <Icon
        as={isMobile ? ChevronRight : ChevronDown}
        size={14}
        className="shrink-0 text-muted-foreground"
      />
    </Pressable>
  );
});

function FolderPickerPopoverContent({
  selectedFolderId,
  onSelect,
}: {
  selectedFolderId: number | null;
  onSelect: (selection: FolderPickerSelection) => void;
}) {
  const popoverContext = usePopoverContext();
  const isAddingFolderRef = React.useRef(false);

  const handleAddDialogOpenChange = React.useCallback((open: boolean) => {
    isAddingFolderRef.current = open;
  }, []);

  const handleInteractOutside = React.useCallback((event: { preventDefault: () => void }) => {
    if (isAddingFolderRef.current) {
      event.preventDefault();
    }
  }, []);

  return (
    <PopoverContent
      align="start"
      side="bottom"
      className="w-80 p-3 web:max-h-[calc(var(--radix-popover-content-available-height)-16px)]"
      onInteractOutside={handleInteractOutside}
    >
      <FolderPickerList
        className="min-h-0 shrink"
        listMaxHeight={POPOVER_FOLDER_LIST_MAX_HEIGHT}
        selectedFolderId={selectedFolderId}
        onAddDialogOpenChange={handleAddDialogOpenChange}
        onSelect={(selection) => {
          onSelect(selection);
          popoverContext.onOpenChange(false);
        }}
      />
    </PopoverContent>
  );
}

export {
  LinkFolderField,
  LinkFormField,
  LinkTitleInput,
  TITLE_MAX_LENGTH,
  URL_PLACEHOLDER,
  URL_REQUIRED_ERROR,
};
