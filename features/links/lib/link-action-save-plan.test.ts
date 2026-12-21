import type { ActionDraftEditorItem } from "@/features/actions/components/action-draft-list-editor";

import type { LinkAction } from "../types";
import {
  applySavedBatch,
  buildSavedActionDrafts,
  createEmptyActionDraft,
  getRejectedActionDraftId,
  hasUnsavedActionChanges,
  isActionScheduleChanged,
  planActionSave,
} from "./link-action-save-plan";

const savedActions: LinkAction[] = [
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

function editTitle(draft: ActionDraftEditorItem, title: string): ActionDraftEditorItem {
  return { ...draft, title };
}

describe("buildSavedActionDrafts", () => {
  it("reads each saved action as a row that may keep its past reminder", () => {
    const drafts = buildSavedActionDrafts(savedActions);

    expect(drafts.map((draft) => [draft.id, draft.mode, draft.done, draft.allowPast])).toEqual([
      [1, "time", false, true],
      [2, "recurring", false, true],
      [3, "none", true, true],
    ]);
    expect(drafts[1].selectedWeekdays).toEqual(["mon", "thu"]);
  });
});

describe("isActionScheduleChanged", () => {
  const [once, repeat] = buildSavedActionDrafts(savedActions);

  it("ignores the title and done state", () => {
    expect(
      isActionScheduleChanged(once, { ...once, title: " 렌터카 예약 확인 ", done: true }),
    ).toBe(false);
  });

  it("sees a new mode, time or weekday", () => {
    expect(isActionScheduleChanged(once, { ...once, mode: "none" })).toBe(true);
    expect(isActionScheduleChanged(once, { ...once, time: { hour: 10, minute: 0 } })).toBe(true);
    expect(isActionScheduleChanged(repeat, { ...repeat, selectedWeekdays: ["mon"] })).toBe(true);
  });

  it("does not look at the weekdays of a one-time reminder", () => {
    expect(isActionScheduleChanged(once, { ...once, selectedWeekdays: ["sun"] })).toBe(false);
  });
});

describe("hasUnsavedActionChanges", () => {
  const saved = buildSavedActionDrafts(savedActions);

  it("is false for the saved rows as they are and for a blank new row", () => {
    expect(hasUnsavedActionChanges(saved, saved)).toBe(false);
    expect(hasUnsavedActionChanges(saved, [...saved, createEmptyActionDraft()])).toBe(false);
  });

  it("sees a changed title, a done change and a removed row", () => {
    expect(
      hasUnsavedActionChanges(saved, [editTitle(saved[0], "렌터카 반납"), ...saved.slice(1)]),
    ).toBe(true);
    expect(hasUnsavedActionChanges(saved, [{ ...saved[0], done: true }, ...saved.slice(1)])).toBe(
      true,
    );
    expect(hasUnsavedActionChanges(saved, saved.slice(1))).toBe(true);
  });

  it("sees a new row with a title or with only a schedule", () => {
    const empty = createEmptyActionDraft();
    expect(hasUnsavedActionChanges(saved, [...saved, { ...empty, title: "새 액션" }])).toBe(true);
    expect(hasUnsavedActionChanges(saved, [...saved, { ...empty, mode: "time" }])).toBe(true);
  });
});

describe("planActionSave", () => {
  const saved = buildSavedActionDrafts(savedActions);
  const unchanged = { actionsToCreate: [], actionsToUpdate: [], actionIdsToDelete: [] };

  it("leaves completion-only and unchanged rows out of the batch", () => {
    const drafts = [{ ...saved[0], done: true }, ...saved.slice(1)];
    expect(planActionSave(saved, drafts).batch).toEqual(unchanged);
  });

  it("builds one batch for added, edited and deleted rows", () => {
    const fresh = { ...createEmptyActionDraft(), title: "새 액션", done: true };
    const drafts = [saved[0], editTitle(saved[1], "항공권 최저가 확인"), fresh];

    const plan = planActionSave(saved, drafts);

    expect(plan.batch).toMatchObject({
      actionsToCreate: [{ title: "새 액션", reminderAt: null }],
      actionsToUpdate: [
        {
          id: 2,
          title: "항공권 최저가 확인",
          repeatDays: ["MON", "THU"],
          repeatTime: "08:00",
          repeatUntil: savedActions[1].repeatUntil,
          repeatTimezone: "America/Los_Angeles",
        },
      ],
      actionIdsToDelete: [3],
    });
    expect(getRejectedActionDraftId(plan, "todosToCreate[0]")).toBe(fresh.id);
    expect(getRejectedActionDraftId(plan, "todosToUpdate[0]")).toBe(2);
    expect(getRejectedActionDraftId(plan, "actionsToCreate[0]")).toBe(fresh.id);
    expect(getRejectedActionDraftId(plan, "actionsToUpdate[0]")).toBe(2);
    for (const target of [
      null,
      "todosToUpdate[2]",
      "actionsToUpdate[2]",
      "todosToUpdate[-1]",
      "todoIdsToDelete[0]",
      "actionIdsToDelete[0]",
    ]) {
      expect(getRejectedActionDraftId(plan, target)).toBeUndefined();
    }
  });

  it.each([true, false])("preserves the exact past reminder when done is %s", (done) => {
    const plan = planActionSave(saved, [
      { ...saved[0], title: "렌터카 반납", done },
      ...saved.slice(1),
    ]);

    expect(plan.batch.actionsToUpdate).toMatchObject([
      { id: 1, title: "렌터카 반납", reminderAt: savedActions[0].reminderAt },
    ]);
  });

  it("reuses a saved repeat timezone on edits to its schedule", () => {
    const drafts = [saved[0], { ...saved[1], time: { hour: 9, minute: 30 } }, saved[2]];
    expect(planActionSave(saved, drafts).batch.actionsToUpdate).toMatchObject([
      { id: 2, repeatTime: "09:30", repeatTimezone: "America/Los_Angeles" },
    ]);
  });

  it("omits a newly chosen past reminder when creating a completed action", () => {
    const draft = { ...saved[0], id: "new", title: "완료한 새 액션", done: true };

    expect(planActionSave(saved, [...saved, draft]).batch.actionsToCreate).toMatchObject([
      { title: draft.title, reminderAt: null },
    ]);
  });

  it("clears a completed action's reminder changed to a different past time", () => {
    const draft = { ...saved[0], date: { year: 2020, month: 10, day: 15 }, done: true };

    expect(planActionSave(saved, [draft, ...saved.slice(1)]).batch.actionsToUpdate).toMatchObject([
      { id: 1, reminderAt: null },
    ]);
  });

  it("keeps the acknowledged batch out of a completion retry and associates new rows with returned IDs", () => {
    const fresh = { ...createEmptyActionDraft(), title: "새 액션", done: true };
    const drafts = [editTitle(saved[0], "렌터카 반납"), saved[1], fresh];
    const plan = planActionSave(saved, drafts);
    const { createdIds, nextSaved, nextDrafts } = applySavedBatch(saved, drafts, plan, [
      { ...savedActions[0], title: "렌터카 반납" },
      savedActions[1],
      { id: 97, title: "다른 기기에서 추가한 액션" },
      { id: 99, title: fresh.title },
    ]);

    expect(createdIds.get(fresh.id)).toBe(99);
    expect(nextDrafts.at(-1)).toMatchObject({ id: 99, done: true });
    expect(nextSaved.at(-1)).toMatchObject({ id: 99, done: false });
    expect(planActionSave(nextSaved, nextDrafts).batch).toEqual(unchanged);
    expect(hasUnsavedActionChanges(nextSaved, nextDrafts)).toBe(true);
  });
});
