import type { TodoDraftEditorItem } from "@/features/todos/components/todo-draft-list-editor";
import type { WeekdayValue } from "@/features/todos/components/todo-editor/todo-editor";
import {
  DEFAULT_WEEKDAYS,
  type TodoScheduleApiFields,
  buildScheduleApiFields,
  readScheduleFromTodo,
} from "@/features/todos/lib/todo-schedule";

import type { LinkTodo, PatchLinkTodosRequest } from "../types";

type TodoId = TodoDraftEditorItem["id"];

type SavedTodoDraft = TodoDraftEditorItem & { savedSchedule: TodoScheduleApiFields };

type TodoSavePlan = {
  batch: PatchLinkTodosRequest;
  createDraftIds: TodoId[];
  updateDraftIds: TodoId[];
};

function getLinkTodoTitle(todo: LinkTodo): string {
  return todo.title ?? todo.content ?? "액션";
}

function isLinkTodoDone(todo: LinkTodo): boolean {
  return todo.done ?? todo.completed ?? Boolean(todo.completedAt);
}

// A saved action as an editor row. It may keep a past reminder until it is changed.
function buildSavedTodoDrafts(todos: LinkTodo[]): SavedTodoDraft[] {
  return todos.map((todo) => {
    const schedule = readScheduleFromTodo({
      reminderAt: todo.reminderAt,
      dueAt: todo.dueAt,
      repeatUntil: todo.repeatUntil,
      repeatDays: todo.repeatDays ?? null,
      repeatTime: todo.repeatTime,
    });
    return {
      id: todo.id,
      title: getLinkTodoTitle(todo),
      mode: schedule.mode,
      date: schedule.date,
      time: schedule.time,
      selectedWeekdays: schedule.selectedWeekdays.length
        ? schedule.selectedWeekdays
        : DEFAULT_WEEKDAYS,
      done: isLinkTodoDone(todo),
      allowPast: true,
      savedSchedule: {
        reminderAt: todo.reminderAt ?? todo.dueAt ?? null,
        repeatUntil: todo.repeatUntil ?? null,
        repeatDays: todo.repeatDays ?? null,
        repeatTime: todo.repeatTime ?? null,
        repeatTimezone: todo.repeatTimezone ?? null,
      },
    };
  });
}

function createEmptyTodoDraft(): TodoDraftEditorItem {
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

function isTodoScheduleChanged(saved: TodoDraftEditorItem, draft: TodoDraftEditorItem): boolean {
  if (saved.mode !== draft.mode) return true;
  if (draft.mode === "none") return false;
  if (!sameValue(saved.date, draft.date) || !sameValue(saved.time, draft.time)) return true;
  return (
    draft.mode === "recurring" && !sameWeekdays(saved.selectedWeekdays, draft.selectedWeekdays)
  );
}

function isTodoDraftChanged(saved: TodoDraftEditorItem, draft: TodoDraftEditorItem): boolean {
  return saved.title.trim() !== draft.title.trim() || isTodoScheduleChanged(saved, draft);
}

function hasTodoDraftContent(draft: TodoDraftEditorItem): boolean {
  return draft.title.trim().length > 0;
}

// True when leaving the editor would lose something: a saved action changed, checked or
// removed, or a new row that has a title or a schedule.
function hasUnsavedTodoChanges(
  saved: TodoDraftEditorItem[],
  drafts: TodoDraftEditorItem[],
): boolean {
  const draftIds = new Set(drafts.map((draft) => String(draft.id)));
  if (saved.some((todo) => !draftIds.has(String(todo.id)))) return true;
  const savedById = new Map(saved.map((todo) => [String(todo.id), todo]));
  return drafts.some((draft) => {
    const savedTodo = savedById.get(String(draft.id));
    if (!savedTodo) return hasTodoDraftContent(draft) || draft.mode !== "none";
    return (
      isTodoDraftChanged(savedTodo, draft) || (savedTodo.done === true) !== (draft.done === true)
    );
  });
}

function buildChangedSchedule(draft: TodoDraftEditorItem, nowMs: number): TodoScheduleApiFields {
  const schedule = buildScheduleApiFields(draft);
  if (draft.done && schedule.reminderAt && Date.parse(schedule.reminderAt) <= nowMs) {
    return { ...schedule, reminderAt: null };
  }
  return schedule;
}

function planTodoSave(
  saved: SavedTodoDraft[],
  drafts: TodoDraftEditorItem[],
  nowMs = Date.now(),
): TodoSavePlan {
  const savedById = new Map(saved.map((todo) => [String(todo.id), todo]));
  const draftIds = new Set(drafts.map((draft) => String(draft.id)));
  const batch: PatchLinkTodosRequest = {
    todosToCreate: [],
    todosToUpdate: [],
    todoIdsToDelete: saved
      .filter((todo) => !draftIds.has(String(todo.id)))
      .map((todo) => Number(todo.id)),
  };
  const createDraftIds: TodoId[] = [];
  const updateDraftIds: TodoId[] = [];

  for (const draft of drafts) {
    const savedTodo = savedById.get(String(draft.id));
    const title = draft.title.trim();
    if (!savedTodo) {
      if (hasTodoDraftContent(draft)) {
        batch.todosToCreate.push({ title, ...buildChangedSchedule(draft, nowMs) });
        createDraftIds.push(draft.id);
      }
      continue;
    }
    if (isTodoDraftChanged(savedTodo, draft)) {
      const schedule = isTodoScheduleChanged(savedTodo, draft)
        ? buildChangedSchedule(draft, nowMs)
        : savedTodo.savedSchedule;
      batch.todosToUpdate.push({
        id: Number(draft.id),
        title,
        ...schedule,
        repeatTimezone:
          draft.mode === "recurring"
            ? (savedTodo.savedSchedule.repeatTimezone ?? schedule.repeatTimezone)
            : schedule.repeatTimezone,
      });
      updateDraftIds.push(draft.id);
    }
  }

  return { batch, createDraftIds, updateDraftIds };
}

function getRejectedTodoDraftId(plan: TodoSavePlan, target: string | null | undefined) {
  const match = /^(todosToCreate|todosToUpdate)\[(0|[1-9]\d*)\]$/.exec(target ?? "");
  if (!match) return undefined;
  const ids = match[1] === "todosToCreate" ? plan.createDraftIds : plan.updateDraftIds;
  return ids[Number(match[2])];
}

function applySavedBatch(
  saved: SavedTodoDraft[],
  drafts: TodoDraftEditorItem[],
  plan: TodoSavePlan,
  todos: LinkTodo[],
) {
  const { batch, createDraftIds } = plan;
  // The response is sorted by ID, and inserts follow the order of todosToCreate.
  const created = createDraftIds.length ? todos.slice(-createDraftIds.length) : [];
  const createdIds = new Map(createDraftIds.map((draftId, index) => [draftId, created[index].id]));
  const updatedIds = new Set(plan.updateDraftIds);
  const savedById = new Map(saved.map((todo) => [todo.id, todo]));
  const idsToDelete = new Set(batch.todoIdsToDelete);
  const savedSchedules = new Map(
    buildSavedTodoDrafts(todos).map((todo) => [Number(todo.id), todo.savedSchedule]),
  );
  const nextSaved = saved.filter(
    (todo) => !idsToDelete.has(Number(todo.id)) && !updatedIds.has(todo.id),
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
  buildSavedTodoDrafts,
  createEmptyTodoDraft,
  getLinkTodoTitle,
  getRejectedTodoDraftId,
  hasUnsavedTodoChanges,
  isLinkTodoDone,
  isTodoScheduleChanged,
  planTodoSave,
};
export type { SavedTodoDraft };
