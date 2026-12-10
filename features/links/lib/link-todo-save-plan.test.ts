import type { TodoDraftEditorItem } from "@/features/todos/components/todo-draft-list-editor";

import type { LinkTodo } from "../types";
import {
  applySavedBatch,
  buildSavedTodoDrafts,
  createEmptyTodoDraft,
  getRejectedTodoDraftId,
  hasUnsavedTodoChanges,
  isTodoScheduleChanged,
  planTodoSave,
} from "./link-todo-save-plan";

const savedTodos: LinkTodo[] = [
  { id: 1, title: "렌터카 예약 확인", reminderAt: "2020-11-20T00:00:00.000Z", completed: false },
  {
    id: 2,
    title: "항공권 가격 확인",
    repeatDays: ["MON", "THU"],
    repeatTime: "08:00",
    repeatTimezone: "America/Los_Angeles",
    repeatUntil: "2099-12-31T14:59:59.999Z",
    completed: false,
  },
  { id: 3, title: "숙소 2박 결제", completedAt: "2026-11-01T00:00:00.000Z" },
];

function editTitle(draft: TodoDraftEditorItem, title: string): TodoDraftEditorItem {
  return { ...draft, title };
}

describe("buildSavedTodoDrafts", () => {
  it("reads each saved action as a row that may keep its past reminder", () => {
    const drafts = buildSavedTodoDrafts(savedTodos);

    expect(drafts.map((draft) => [draft.id, draft.mode, draft.done, draft.allowPast])).toEqual([
      [1, "time", false, true],
      [2, "recurring", false, true],
      [3, "none", true, true],
    ]);
    expect(drafts[1].selectedWeekdays).toEqual(["mon", "thu"]);
  });
});

describe("isTodoScheduleChanged", () => {
  const [once, repeat] = buildSavedTodoDrafts(savedTodos);

  it("ignores the title and done state", () => {
    expect(isTodoScheduleChanged(once, { ...once, title: " 렌터카 예약 확인 ", done: true })).toBe(
      false,
    );
  });

  it("sees a new mode, time or weekday", () => {
    expect(isTodoScheduleChanged(once, { ...once, mode: "none" })).toBe(true);
    expect(isTodoScheduleChanged(once, { ...once, time: { hour: 10, minute: 0 } })).toBe(true);
    expect(isTodoScheduleChanged(repeat, { ...repeat, selectedWeekdays: ["mon"] })).toBe(true);
  });

  it("does not look at the weekdays of a one-time reminder", () => {
    expect(isTodoScheduleChanged(once, { ...once, selectedWeekdays: ["sun"] })).toBe(false);
  });
});

describe("hasUnsavedTodoChanges", () => {
  const saved = buildSavedTodoDrafts(savedTodos);

  it("is false for the saved rows as they are and for a blank new row", () => {
    expect(hasUnsavedTodoChanges(saved, saved)).toBe(false);
    expect(hasUnsavedTodoChanges(saved, [...saved, createEmptyTodoDraft()])).toBe(false);
  });

  it("sees a changed title, a done change and a removed row", () => {
    expect(
      hasUnsavedTodoChanges(saved, [editTitle(saved[0], "렌터카 반납"), ...saved.slice(1)]),
    ).toBe(true);
    expect(hasUnsavedTodoChanges(saved, [{ ...saved[0], done: true }, ...saved.slice(1)])).toBe(
      true,
    );
    expect(hasUnsavedTodoChanges(saved, saved.slice(1))).toBe(true);
  });

  it("sees a new row with a title or with only a schedule", () => {
    const empty = createEmptyTodoDraft();
    expect(hasUnsavedTodoChanges(saved, [...saved, { ...empty, title: "새 액션" }])).toBe(true);
    expect(hasUnsavedTodoChanges(saved, [...saved, { ...empty, mode: "time" }])).toBe(true);
  });
});

describe("planTodoSave", () => {
  const saved = buildSavedTodoDrafts(savedTodos);
  const unchanged = { todosToCreate: [], todosToUpdate: [], todoIdsToDelete: [] };

  it("leaves completion-only and unchanged rows out of the batch", () => {
    const drafts = [{ ...saved[0], done: true }, ...saved.slice(1)];
    expect(planTodoSave(saved, drafts).batch).toEqual(unchanged);
  });

  it("builds one batch for added, edited and deleted rows", () => {
    const fresh = { ...createEmptyTodoDraft(), title: "새 액션", done: true };
    const drafts = [saved[0], editTitle(saved[1], "항공권 최저가 확인"), fresh];

    const plan = planTodoSave(saved, drafts);

    expect(plan.batch).toMatchObject({
      todosToCreate: [{ title: "새 액션", reminderAt: null }],
      todosToUpdate: [
        {
          id: 2,
          title: "항공권 최저가 확인",
          repeatDays: ["MON", "THU"],
          repeatTime: "08:00",
          repeatUntil: savedTodos[1].repeatUntil,
          repeatTimezone: "America/Los_Angeles",
        },
      ],
      todoIdsToDelete: [3],
    });
    expect(getRejectedTodoDraftId(plan, "todosToCreate[0]")).toBe(fresh.id);
    expect(getRejectedTodoDraftId(plan, "todosToUpdate[0]")).toBe(2);
    for (const target of [null, "todosToUpdate[2]", "todosToUpdate[-1]", "todoIdsToDelete[0]"]) {
      expect(getRejectedTodoDraftId(plan, target)).toBeUndefined();
    }
  });

  it.each([true, false])("preserves the exact past reminder when done is %s", (done) => {
    const plan = planTodoSave(saved, [
      { ...saved[0], title: "렌터카 반납", done },
      ...saved.slice(1),
    ]);

    expect(plan.batch.todosToUpdate).toMatchObject([
      { id: 1, title: "렌터카 반납", reminderAt: savedTodos[0].reminderAt },
    ]);
  });

  it("reuses a saved repeat timezone on edits to its schedule", () => {
    const drafts = [saved[0], { ...saved[1], time: { hour: 9, minute: 30 } }, saved[2]];
    expect(planTodoSave(saved, drafts).batch.todosToUpdate).toMatchObject([
      { id: 2, repeatTime: "09:30", repeatTimezone: "America/Los_Angeles" },
    ]);
  });

  it("omits a newly chosen past reminder when creating a completed action", () => {
    const draft = { ...saved[0], id: "new", title: "완료한 새 액션", done: true };

    expect(planTodoSave(saved, [...saved, draft]).batch.todosToCreate).toMatchObject([
      { title: draft.title, reminderAt: null },
    ]);
  });

  it("clears a completed action's reminder changed to a different past time", () => {
    const draft = { ...saved[0], date: { year: 2020, month: 10, day: 15 }, done: true };

    expect(planTodoSave(saved, [draft, ...saved.slice(1)]).batch.todosToUpdate).toMatchObject([
      { id: 1, reminderAt: null },
    ]);
  });

  it("keeps the acknowledged batch out of a completion retry and associates new rows with returned IDs", () => {
    const fresh = { ...createEmptyTodoDraft(), title: "새 액션", done: true };
    const drafts = [editTitle(saved[0], "렌터카 반납"), saved[1], fresh];
    const plan = planTodoSave(saved, drafts);
    const { createdIds, nextSaved, nextDrafts } = applySavedBatch(saved, drafts, plan, [
      { ...savedTodos[0], title: "렌터카 반납" },
      savedTodos[1],
      { id: 97, title: "다른 기기에서 추가한 액션" },
      { id: 99, title: fresh.title },
    ]);

    expect(createdIds.get(fresh.id)).toBe(99);
    expect(nextDrafts.at(-1)).toMatchObject({ id: 99, done: true });
    expect(nextSaved.at(-1)).toMatchObject({ id: 99, done: false });
    expect(planTodoSave(nextSaved, nextDrafts).batch).toEqual(unchanged);
    expect(hasUnsavedTodoChanges(nextSaved, nextDrafts)).toBe(true);
  });
});
