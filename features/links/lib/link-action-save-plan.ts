import type { ActionDraftEditorItem } from "@/features/actions/components/action-draft-list-editor";
import type { WeekdayValue } from "@/features/actions/components/action-editor/action-editor";
import {
  type ActionScheduleApiFields,
  DEFAULT_WEEKDAYS,
  buildScheduleApiFields,
  readScheduleFromAction,
} from "@/features/actions/lib/action-schedule";

import type { LinkAction, PatchLinkActionsRequest } from "../types";

type ActionId = ActionDraftEditorItem["id"];

type SavedActionDraft = ActionDraftEditorItem & { savedSchedule: ActionScheduleApiFields };

type ActionSavePlan = {
  batch: PatchLinkActionsRequest;
  createDraftIds: ActionId[];
  updateDraftIds: ActionId[];
};

function getLinkActionTitle(action: LinkAction): string {
  return action.title ?? action.content ?? "액션";
}

function isLinkActionDone(action: LinkAction): boolean {
  return action.done ?? action.completed ?? Boolean(action.completedAt);
}

// A saved action as an editor row. It may keep a past reminder until it is changed.
function buildSavedActionDrafts(actions: LinkAction[]): SavedActionDraft[] {
  return actions.map((action) => {
    const schedule = readScheduleFromAction({
      reminderAt: action.reminderAt,
      dueAt: action.dueAt,
      repeatUntil: action.repeatUntil,
      repeatDays: action.repeatDays ?? null,
      repeatTime: action.repeatTime,
    });
    return {
      id: action.id,
      title: getLinkActionTitle(action),
      mode: schedule.mode,
      date: schedule.date,
      time: schedule.time,
      selectedWeekdays: schedule.selectedWeekdays.length
        ? schedule.selectedWeekdays
        : DEFAULT_WEEKDAYS,
      done: isLinkActionDone(action),
      allowPast: true,
      savedSchedule: {
        reminderAt: action.reminderAt ?? action.dueAt ?? null,
        repeatUntil: action.repeatUntil ?? null,
        repeatDays: action.repeatDays ?? null,
        repeatTime: action.repeatTime ?? null,
        repeatTimezone: action.repeatTimezone ?? null,
      },
    };
  });
}

function createEmptyActionDraft(): ActionDraftEditorItem {
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: "",
    mode: "none",
    date: null,
    time: null,
    selectedWeekdays: DEFAULT_WEEKDAYS,
    done: false,
  };
}

function sameWeekdays(left: WeekdayValue[], right: WeekdayValue[]): boolean {
  return left.length === right.length && left.every((day) => right.includes(day));
}

function sameValue<T extends object>(left: T | null, right: T | null): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isActionScheduleChanged(
  saved: ActionDraftEditorItem,
  draft: ActionDraftEditorItem,
): boolean {
  if (saved.mode !== draft.mode) return true;
  if (draft.mode === "none") return false;
  if (!sameValue(saved.date, draft.date) || !sameValue(saved.time, draft.time)) return true;
  return (
    draft.mode === "recurring" && !sameWeekdays(saved.selectedWeekdays, draft.selectedWeekdays)
  );
}

function isActionDraftChanged(saved: ActionDraftEditorItem, draft: ActionDraftEditorItem): boolean {
  return saved.title.trim() !== draft.title.trim() || isActionScheduleChanged(saved, draft);
}

function hasActionDraftContent(draft: ActionDraftEditorItem): boolean {
  return draft.title.trim().length > 0;
}

// True when leaving the editor would lose something: a saved action changed, checked or
// removed, or a new row that has a title or a schedule.
function hasUnsavedActionChanges(
  saved: ActionDraftEditorItem[],
  drafts: ActionDraftEditorItem[],
): boolean {
  const draftIds = new Set(drafts.map((draft) => String(draft.id)));
  if (saved.some((action) => !draftIds.has(String(action.id)))) return true;
  const savedById = new Map(saved.map((action) => [String(action.id), action]));
  return drafts.some((draft) => {
    const savedAction = savedById.get(String(draft.id));
    if (!savedAction) return hasActionDraftContent(draft) || draft.mode !== "none";
    return (
      isActionDraftChanged(savedAction, draft) ||
      (savedAction.done === true) !== (draft.done === true)
    );
  });
}

function buildChangedSchedule(
  draft: ActionDraftEditorItem,
  nowMs: number,
): ActionScheduleApiFields {
  const schedule = buildScheduleApiFields(draft);
  if (draft.done && schedule.reminderAt && Date.parse(schedule.reminderAt) <= nowMs) {
    return { ...schedule, reminderAt: null };
  }
  return schedule;
}

function planActionSave(
  saved: SavedActionDraft[],
  drafts: ActionDraftEditorItem[],
  nowMs = Date.now(),
): ActionSavePlan {
  const savedById = new Map(saved.map((action) => [String(action.id), action]));
  const draftIds = new Set(drafts.map((draft) => String(draft.id)));
  const batch: PatchLinkActionsRequest = {
    actionsToCreate: [],
    actionsToUpdate: [],
    actionIdsToDelete: saved
      .filter((action) => !draftIds.has(String(action.id)))
      .map((action) => Number(action.id)),
  };
  const createDraftIds: ActionId[] = [];
  const updateDraftIds: ActionId[] = [];

  for (const draft of drafts) {
    const savedAction = savedById.get(String(draft.id));
    const title = draft.title.trim();
    if (!savedAction) {
      if (hasActionDraftContent(draft)) {
        batch.actionsToCreate.push({ title, ...buildChangedSchedule(draft, nowMs) });
        createDraftIds.push(draft.id);
      }
      continue;
    }
    if (isActionDraftChanged(savedAction, draft)) {
      const schedule = isActionScheduleChanged(savedAction, draft)
        ? buildChangedSchedule(draft, nowMs)
        : savedAction.savedSchedule;
      batch.actionsToUpdate.push({
        id: Number(draft.id),
        title,
        ...schedule,
        repeatTimezone:
          draft.mode === "recurring"
            ? (savedAction.savedSchedule.repeatTimezone ?? schedule.repeatTimezone)
            : schedule.repeatTimezone,
      });
      updateDraftIds.push(draft.id);
    }
  }

  return { batch, createDraftIds, updateDraftIds };
}

function getRejectedActionDraftId(plan: ActionSavePlan, target: string | null | undefined) {
  const match = /^(?:todos|actions)(ToCreate|ToUpdate)\[(0|[1-9]\d*)\]$/.exec(target ?? "");
  if (!match) return undefined;
  const ids = match[1] === "ToCreate" ? plan.createDraftIds : plan.updateDraftIds;
  return ids[Number(match[2])];
}

function applySavedBatch(
  saved: SavedActionDraft[],
  drafts: ActionDraftEditorItem[],
  plan: ActionSavePlan,
  actions: LinkAction[],
) {
  const { batch, createDraftIds } = plan;
  // The response is sorted by ID, and inserts follow the order of actionsToCreate.
  const created = createDraftIds.length ? actions.slice(-createDraftIds.length) : [];
  const createdIds = new Map(createDraftIds.map((draftId, index) => [draftId, created[index].id]));
  const updatedIds = new Set(plan.updateDraftIds);
  const savedById = new Map(saved.map((action) => [action.id, action]));
  const idsToDelete = new Set(batch.actionIdsToDelete);
  const savedSchedules = new Map(
    buildSavedActionDrafts(actions).map((action) => [Number(action.id), action.savedSchedule]),
  );
  const nextSaved = saved.filter(
    (action) => !idsToDelete.has(Number(action.id)) && !updatedIds.has(action.id),
  );
  const nextDrafts = drafts.map((draft) => {
    const id = createdIds.get(draft.id) ?? draft.id;
    if (id === draft.id && !updatedIds.has(id)) return draft;
    const next = { ...draft, id, allowPast: true };
    const savedSchedule = savedSchedules.get(Number(id));
    if (savedSchedule) {
      nextSaved.push({ ...next, savedSchedule, done: savedById.get(id)?.done ?? false });
    }
    return next;
  });
  return { createdIds, nextDrafts, nextSaved };
}

export {
  applySavedBatch,
  buildSavedActionDrafts,
  createEmptyActionDraft,
  getLinkActionTitle,
  getRejectedActionDraftId,
  hasUnsavedActionChanges,
  isLinkActionDone,
  isActionScheduleChanged,
  planActionSave,
};
export type { SavedActionDraft };
