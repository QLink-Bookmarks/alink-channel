import * as React from "react";
import { AccessibilityInfo, View } from "react-native";

import { ActivityIndicator } from "@/components/ui/activity-indicator";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { ActionDraftListEditor } from "@/features/actions/components/action-draft-list-editor";
import { ActionErrorSummary } from "@/features/actions/components/action-error-summary";
import { formatActionSchedule } from "@/features/actions/lib/action-schedule-label";
import { cn } from "@/lib/utils";
import { type LeaveGuard, requestLeave, useLeaveGuard } from "@/stores/leave-guard";

import { useLinkActionEdit } from "../hooks/use-link-action-edit";
import { getLinkActionTitle, isLinkActionDone } from "../lib/link-action-save-plan";
import type { LinkAction } from "../types";
import { LinkDetailActionList, LinkDetailActionSection } from "./link-detail-action-list";
import { DetailRow, DetailRowAddButton } from "./link-detail-parts";
import { UnsavedChangesDialog } from "./unsaved-changes-dialog";

import { CircleAlert } from "lucide-react-native/icons";

const SAVE_FAILED_MESSAGE = "액션을 저장하지 못했어요. 잠시 후 다시 시도해주세요.";
const SAVE_REJECTED_MESSAGE = "액션을 확인해주세요.";

type LinkDetailActionsSectionProps = {
  linkId: number;
  actions: LinkAction[];
  mode: "panel" | "screen";
  /** Tells the detail when editing starts and ends, to turn the other commands off. */
  onEditingChange: (editing: boolean) => void;
};

function SaveFailedAlert({ message }: { message: string }) {
  React.useEffect(() => {
    if (process.env.EXPO_OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      className="flex-row items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2.5"
      testID="link-detail-actions-save-failed"
    >
      <Icon
        as={CircleAlert}
        className="size-4 shrink-0 text-destructive"
      />
      <Text className="min-w-0 flex-1 text-[13px] font-medium text-foreground">{message}</Text>
    </View>
  );
}

// The 액션 row of `내 정리`. In view mode its cards open the editor right where they are;
// the checkbox only toggles done. In edit mode the same place holds the action editor
// with `취소`·`저장`.
function LinkDetailActionsSection({
  linkId,
  actions,
  mode,
  onEditingChange,
}: LinkDetailActionsSectionProps) {
  const edit = useLinkActionEdit({ linkId, actions });
  const isEditing = edit.mode === "edit";
  const isWide = mode === "panel";

  React.useEffect(() => {
    onEditingChange(isEditing);
  }, [isEditing, onEditingChange]);

  React.useEffect(() => () => onEditingChange(false), [onEditingChange]);

  const { cancel, isDirty, isSaving, save } = edit;
  // The leave waiting on the unsaved changes dialog.
  const pendingLeaveRef = React.useRef<(() => void) | null>(null);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = React.useState(false);
  const leaveGuard = React.useMemo<LeaveGuard | null>(
    () =>
      // A save on its way is not held: it finishes even if the detail closes.
      isEditing && isDirty && !isSaving
        ? (leave) => {
            pendingLeaveRef.current = leave;
            setIsLeaveConfirmOpen(true);
          }
        : null,
    [isDirty, isEditing, isSaving],
  );
  useLeaveGuard(leaveGuard);

  // The dialog lives in the editor; a leave asked for it never outlives the editor.
  React.useEffect(() => {
    if (isEditing) return;
    pendingLeaveRef.current = null;
    setIsLeaveConfirmOpen(false);
  }, [isEditing]);

  const handleLeaveConfirmOpenChange = React.useCallback((open: boolean) => {
    setIsLeaveConfirmOpen(open);
    if (!open) pendingLeaveRef.current = null;
  }, []);
  const handleDiscardAndLeave = React.useCallback(() => {
    const leave = pendingLeaveRef.current;
    pendingLeaveRef.current = null;
    setIsLeaveConfirmOpen(false);
    cancel();
    leave?.();
  }, [cancel]);
  const handleSaveAndLeave = React.useCallback(async () => {
    const leave = pendingLeaveRef.current;
    pendingLeaveRef.current = null;
    setIsLeaveConfirmOpen(false);
    if (await save()) leave?.();
  }, [save]);

  // Web: Esc leaves the editor (asking first when something changed) before the panel
  // sees it; a dialog or popover opened from the editor takes its own Esc.
  React.useEffect(() => {
    if (!isEditing || process.env.EXPO_OS !== "web" || typeof document === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      requestLeave(cancel);
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [cancel, isEditing]);

  const leaveConfirm = (
    <UnsavedChangesDialog
      open={isLeaveConfirmOpen}
      onDiscard={handleDiscardAndLeave}
      onOpenChange={handleLeaveConfirmOpenChange}
      onSave={() => void handleSaveAndLeave()}
    />
  );

  if (!isEditing && actions.length === 0) {
    return (
      <DetailRow
        label="액션"
        testID="link-detail-actions"
      >
        <DetailRowAddButton
          accessibilityLabel="액션 추가"
          testID="link-detail-actions-add"
          onPress={edit.startAdd}
        />
      </DetailRow>
    );
  }

  const nowMs = Date.now();

  return (
    <LinkDetailActionSection
      action={
        <DetailRowAddButton
          accessibilityLabel="액션 추가"
          align="end"
          disabled={edit.isSaving}
          testID="link-detail-actions-add"
          onPress={edit.startAdd}
        />
      }
    >
      {isEditing ? (
        <View
          className="gap-3"
          testID="link-detail-actions-editor"
        >
          <ActionDraftListEditor
            check
            disabled={edit.isSaving}
            focusActionId={edit.focusActionId}
            host={isWide ? "surface" : "background"}
            openActionId={edit.openActionId}
            pickerMode={isWide ? "wide" : "mobile"}
            showAddButton={false}
            actions={edit.drafts}
            onChangeActionDate={edit.handleChangeDate}
            onChangeActionDone={edit.handleChangeDone}
            onChangeActionMode={edit.handleChangeMode}
            onChangeActionTime={edit.handleChangeTime}
            onChangeActionTitle={edit.handleChangeTitle}
            onChangeActionWeekdays={edit.handleChangeWeekdays}
            onOpenActionChange={edit.setOpenActionId}
            onRemoveAction={edit.handleRemove}
          />
          {leaveConfirm}
          {edit.saveError ? (
            <SaveFailedAlert
              message={edit.saveError === "rejected" ? SAVE_REJECTED_MESSAGE : SAVE_FAILED_MESSAGE}
            />
          ) : null}
          {isWide ? null : <ActionErrorSummary count={edit.errorCount} />}
          <View className="flex-row items-center gap-3 pt-1">
            {isWide ? (
              <ActionErrorSummary
                className="min-w-0 flex-1"
                count={edit.errorCount}
              />
            ) : null}
            <View className="ml-auto flex-row gap-2">
              <Button
                className={cn("min-w-[72px] rounded-xl", isWide ? "h-10" : "h-11")}
                disabled={edit.isSaving}
                testID="link-detail-actions-cancel"
                variant="outline"
                onPress={edit.cancel}
              >
                <Text>취소</Text>
              </Button>
              <Button
                accessibilityState={{ busy: edit.isSaving }}
                className={cn("min-w-[72px] rounded-xl", isWide ? "h-10" : "h-11")}
                disabled={edit.isSaving}
                testID="link-detail-actions-save"
                variant="gradient"
                onPress={() => void edit.save()}
              >
                {edit.isSaving ? (
                  <ActivityIndicator
                    accessibilityLabel="저장 중"
                    tone="onPrimary"
                  />
                ) : (
                  <Text>저장</Text>
                )}
              </Button>
            </View>
          </View>
        </View>
      ) : (
        <LinkDetailActionList
          items={actions.map((action) => {
            const done = isLinkActionDone(action);
            const schedule = formatActionSchedule({ ...action, done }, nowMs);
            return {
              id: action.id,
              done,
              overdue: schedule.overdue,
              pressHint: "고치기",
              reminderLabel: schedule.label,
              scheduleKind: schedule.kind,
              text: getLinkActionTitle(action),
              onPress: () => edit.startEdit(action.id),
              onToggle: (next) => edit.toggleDone(action.id, next),
            };
          })}
        />
      )}
    </LinkDetailActionSection>
  );
}

export { LinkDetailActionsSection };
