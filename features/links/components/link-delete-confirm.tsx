import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";

import {
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { reportError } from "@/lib/error-reporting";
import { useToastStore } from "@/stores/toast-store";
import * as AlertDialog from "@rn-primitives/alert-dialog";

const BUTTON_CLASS_NAME = "native:px-3 !h-11 flex-1 justify-center shadow-none sm:flex-none";
const isWeb = process.env.EXPO_OS === "web";

type LinkDeleteConfirmProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => Promise<unknown>;
  onDeleted?: () => void;
  onCloseAutoFocus?: () => void;
  triggerRef?: React.RefObject<View | null>;
};

function LinkDeleteConfirm({
  open,
  onOpenChange,
  onDelete,
  onDeleted,
  onCloseAutoFocus,
  triggerRef,
}: LinkDeleteConfirmProps) {
  const deleting = React.useRef(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const webTrigger = React.useRef<HTMLElement | null>(null);
  const restoreFocus = React.useRef(false);
  const showToast = useToastStore((state) => state.showToast);

  React.useEffect(() => {
    if (isWeb || open || !restoreFocus.current) return;
    restoreFocus.current = false;
    const trigger = triggerRef?.current;
    if (trigger) {
      const frame = requestAnimationFrame(() =>
        AccessibilityInfo.sendAccessibilityEvent(trigger, "focus"),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [open, triggerRef]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleting.current) return;
    restoreFocus.current = !nextOpen;
    onOpenChange(nextOpen);
  };

  const handleDelete = async () => {
    if (deleting.current) return;
    deleting.current = true;
    setIsDeleting(true);

    try {
      await onDelete();
    } catch (error: unknown) {
      reportError(error, { area: "link-delete-confirm" });
      restoreFocus.current = true;
      onOpenChange(false);
      showToast({ title: "삭제에 실패했어요.", variant: "error" });
      return;
    } finally {
      deleting.current = false;
      setIsDeleting(false);
    }

    restoreFocus.current = false;
    onOpenChange(false);
    onDeleted?.();
  };

  const content = (
    <AlertDialog.Content
      className="z-50 flex w-full max-w-[calc(100%-2rem)] flex-col gap-4 rounded-lg border border-border bg-background p-6 sm:max-w-lg"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (restoreFocus.current) {
          (triggerRef?.current ?? webTrigger.current)?.focus();
          restoreFocus.current = false;
        }
        webTrigger.current = null;
        onCloseAutoFocus?.();
      }}
      onOpenAutoFocus={() => {
        webTrigger.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }}
    >
      <AlertDialogHeader>
        <AlertDialog.Title className="text-lg font-semibold text-foreground">
          링크를 삭제할까요?
        </AlertDialog.Title>
        <AlertDialog.Description className="text-sm text-muted-foreground">
          삭제하면 이 링크를 다시 되돌릴 수 없습니다.
        </AlertDialog.Description>
      </AlertDialogHeader>
      <AlertDialogFooter className="flex-row justify-center sm:justify-end">
        <AlertDialog.Cancel
          asChild
          disabled={isDeleting}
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
          disabled={isDeleting}
          variant="destructive"
          onPress={handleDelete}
        >
          <Text className="text-center">{isDeleting ? "삭제 중..." : "삭제"}</Text>
        </Button>
      </AlertDialogFooter>
    </AlertDialog.Content>
  );

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={handleOpenChange}
    >
      <AlertDialog.Portal>
        {isWeb ? (
          <AlertDialog.Overlay
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 animate-in fade-in-0"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) handleOpenChange(false);
            }}
          >
            {content}
          </AlertDialog.Overlay>
        ) : (
          <AlertDialogOverlay>
            <Pressable
              accessible={false}
              className="absolute inset-0"
              disabled={isDeleting}
              onPress={() => handleOpenChange(false)}
            />
            {content}
          </AlertDialogOverlay>
        )}
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export { LinkDeleteConfirm };
