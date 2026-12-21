import * as React from "react";
import { Pressable, View } from "react-native";

import { type DateValue } from "@/components/ui/date-picker";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { type TimeValue } from "@/components/ui/time-picker";
import {
  ActionEditor,
  type ActionEditorId,
  type ActionEditorMode,
  type WeekdayValue,
} from "@/features/actions/components/action-editor/action-editor";
import type { ActionScheduleHost } from "@/features/actions/components/action-editor/action-schedule-panel";

import { Plus } from "lucide-react-native/icons";

type ActionDraftEditorItem = {
  id: ActionEditorId;
  title: string;
  mode: ActionEditorMode;
  selectedWeekdays: WeekdayValue[];
  date: DateValue | null;
  time: TimeValue | null;
  /** Done state, edited only where the list shows its checkboxes (`check`). */
  done?: boolean;
  /** Inline schedule error rendered by the editor when the user attempts save. */
  validationError?: string | null;
  /** Inline title error rendered by the editor when the user attempts save. */
  titleError?: string | null;
  saveError?: string | null;
  /** A saved action may keep a past reminder; only new or changed ones are refused. */
  allowPast?: boolean;
};

// The open row and the focused row follow the props when the parent passes them,
// and otherwise live here: a row added after the first render gets the focus.
function useOpenAndFocusedAction(
  actions: ActionDraftEditorItem[],
  openActionId: ActionEditorId | null | undefined,
  focusActionId: ActionEditorId | null | undefined,
  onOpenActionChange: ((actionId: ActionEditorId | null) => void) | undefined,
) {
  const [localOpenActionId, setLocalOpenActionId] = React.useState<ActionEditorId | null>(null);
  const [localFocusActionId, setLocalFocusActionId] = React.useState<ActionEditorId | null>(null);
  const knownIdsRef = React.useRef<Set<ActionEditorId>>(
    new Set(actions.map((action) => action.id)),
  );

  React.useEffect(() => {
    const knownIds = knownIdsRef.current;
    const addedAction = actions.findLast((action) => !knownIds.has(action.id));
    knownIdsRef.current = new Set(actions.map((action) => action.id));
    if (addedAction && focusActionId === undefined) {
      setLocalFocusActionId(addedAction.id);
    }
  }, [focusActionId, actions]);

  const isOpenControlled = openActionId !== undefined;
  const currentOpenActionId = isOpenControlled ? openActionId : localOpenActionId;
  // Read through a ref so the handler stays the same and opening one row does not
  // re-render the others.
  const toggleStateRef = React.useRef({
    currentOpenActionId,
    isOpenControlled,
    onOpenActionChange,
  });
  React.useLayoutEffect(() => {
    toggleStateRef.current = { currentOpenActionId, isOpenControlled, onOpenActionChange };
  });

  const handleToggleOpen = React.useCallback((actionId: ActionEditorId) => {
    const state = toggleStateRef.current;
    const next = state.currentOpenActionId === actionId ? null : actionId;
    if (!state.isOpenControlled) setLocalOpenActionId(next);
    state.onOpenActionChange?.(next);
  }, []);

  return {
    openActionId: currentOpenActionId,
    focusActionId: focusActionId === undefined ? localFocusActionId : focusActionId,
    handleToggleOpen,
  };
}

function ActionDraftListEditor({
  addLabel = "액션 추가",
  pickerMode = "wide",
  host,
  actions,
  check = false,
  showAddButton = true,
  disabled = false,
  openActionId,
  focusActionId,
  onOpenActionChange,
  onAddAction,
  onChangeActionMode,
  onChangeActionTitle,
  onChangeActionWeekdays,
  onChangeActionDate,
  onChangeActionTime,
  onChangeActionDone,
  onRemoveAction,
}: {
  addLabel?: string;
  /** Layout mode for date/time pickers — wide=Popover, mobile=Sheet. */
  pickerMode?: "wide" | "mobile";
  /** The colour right behind the list: the create dialog and sheets use `background`. */
  host?: ActionScheduleHost;
  actions: ActionDraftEditorItem[];
  /** Shows a done checkbox in front of each row (link detail only). */
  check?: boolean;
  /** Shows the `+ 액션 추가` text button under the list (create form only). */
  showAddButton?: boolean;
  /** Locks every row while the list is being saved. */
  disabled?: boolean;
  /** The row whose schedule panel is open. Leave it out to let the list keep it. */
  openActionId?: ActionEditorId | null;
  /** The row whose title gets the focus. Leave it out to focus each added row. */
  focusActionId?: ActionEditorId | null;
  onOpenActionChange?: (actionId: ActionEditorId | null) => void;
  onAddAction?: () => void;
  onChangeActionMode: (actionId: ActionEditorId, nextMode: ActionEditorMode) => void;
  onChangeActionTitle: (actionId: ActionEditorId, nextTitle: string) => void;
  onChangeActionWeekdays: (actionId: ActionEditorId, nextWeekdays: WeekdayValue[]) => void;
  onChangeActionDate: (actionId: ActionEditorId, next: DateValue) => void;
  onChangeActionTime: (actionId: ActionEditorId, next: TimeValue) => void;
  onChangeActionDone?: (actionId: ActionEditorId, next: boolean) => void;
  onRemoveAction: (actionId: ActionEditorId) => void;
}) {
  const open = useOpenAndFocusedAction(actions, openActionId, focusActionId, onOpenActionChange);
  const listHost = host ?? "background";

  return (
    <View className="gap-2">
      {actions.map((action) => (
        <ActionEditor
          key={action.id}
          id={action.id}
          value={action.title}
          mode={action.mode}
          selectedWeekdays={action.selectedWeekdays}
          date={action.date}
          time={action.time}
          validationError={action.validationError ?? null}
          titleError={action.titleError ?? null}
          saveError={action.saveError ?? null}
          allowPast={action.allowPast}
          check={check}
          done={check && action.done === true}
          open={open.openActionId === action.id}
          focusRequested={open.focusActionId === action.id}
          disabled={disabled}
          pickerMode={pickerMode}
          host={listHost}
          onChangeTitle={onChangeActionTitle}
          onChangeMode={onChangeActionMode}
          onChangeWeekdays={onChangeActionWeekdays}
          onChangeDate={onChangeActionDate}
          onChangeTime={onChangeActionTime}
          onChangeDone={onChangeActionDone}
          onToggleOpen={open.handleToggleOpen}
          onRemove={onRemoveAction}
        />
      ))}
      {showAddButton && onAddAction ? (
        <Pressable
          accessibilityRole="button"
          className="h-9 flex-row items-center gap-1.5 self-start rounded-lg px-1 web:hover:bg-accent"
          disabled={disabled}
          onPress={onAddAction}
        >
          <Icon
            as={Plus}
            size={14}
            className="text-muted-foreground"
          />
          <Text className="text-[13px] font-semibold text-muted-foreground">{addLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export { ActionDraftListEditor };
export type { ActionDraftEditorItem };
