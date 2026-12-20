import { Pressable, View } from "react-native";

import {
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import * as AlertDialog from "@rn-primitives/alert-dialog";
import * as Checkbox from "@rn-primitives/checkbox";

import { Check } from "lucide-react-native/icons";

const BUTTON_CLASS_NAME = "native:px-3 !h-11 flex-1 justify-center shadow-none sm:flex-none";

function ForgottenExclusionConfirm({
  open,
  isExcluding,
  skipNext,
  onSkipNextChange,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  open: boolean;
  isExcluding: boolean;
  skipNext: boolean;
  onSkipNextChange: (checked: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
  onCloseAutoFocus: () => void;
}) {
  const content = (
    <AlertDialog.Content
      className="z-50 flex w-full max-w-[calc(100%-2rem)] flex-col gap-4 rounded-lg border border-border bg-background p-6 sm:max-w-lg"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        onCloseAutoFocus();
      }}
    >
      <AlertDialogHeader>
        <AlertDialog.Title className="text-lg font-semibold text-foreground">
          잊고 있던 링크에서 제외할까요?
        </AlertDialog.Title>
        <AlertDialog.Description className="text-sm text-muted-foreground">
          이 링크는 잊고 있던 링크에 다시 나오지 않아요
        </AlertDialog.Description>
      </AlertDialogHeader>
      <Checkbox.Root
        checked={skipNext}
        disabled={isExcluding}
        onCheckedChange={onSkipNextChange}
        accessibilityLabel="다음부터 묻지 않기"
        className={cn(
          "min-h-11 flex-row items-center gap-2 rounded-md web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-ring",
          isExcluding && "opacity-50",
        )}
      >
        <View
          aria-hidden
          className={cn(
            "size-4 items-center justify-center rounded border border-muted-foreground",
            skipNext && "border-primary bg-primary",
          )}
        >
          <Checkbox.Indicator className="items-center justify-center">
            <Icon
              as={Check}
              size={12}
              className="text-primary-foreground"
            />
          </Checkbox.Indicator>
        </View>
        <Text className="text-sm">다음부터 묻지 않기</Text>
      </Checkbox.Root>
      <AlertDialogFooter className="flex-row justify-center sm:justify-end">
        <AlertDialog.Cancel
          asChild
          disabled={isExcluding}
        >
          <Button
            className={BUTTON_CLASS_NAME}
            variant="outline"
          >
            <Text className="text-center">취소</Text>
          </Button>
        </AlertDialog.Cancel>
        <Button
          className={BUTTON_CLASS_NAME}
          disabled={isExcluding}
          onPress={onConfirm}
        >
          <Text className="text-center">{isExcluding ? "제외 중..." : "제외"}</Text>
        </Button>
      </AlertDialogFooter>
    </AlertDialog.Content>
  );

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => !next && onCancel()}
    >
      <AlertDialog.Portal>
        {process.env.EXPO_OS === "web" ? (
          <AlertDialog.Overlay
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 animate-in fade-in-0"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) onCancel();
            }}
          >
            {content}
          </AlertDialog.Overlay>
        ) : (
          <AlertDialogOverlay>
            <Pressable
              accessible={false}
              className="absolute inset-0"
              disabled={isExcluding}
              onPress={onCancel}
            />
            {content}
          </AlertDialogOverlay>
        )}
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export { ForgottenExclusionConfirm };
