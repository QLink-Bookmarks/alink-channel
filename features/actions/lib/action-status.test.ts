import type { ActionListItem } from "../types";
import {
  applyToggleToCounts,
  deriveActionStatus,
  getActionAppliedLabel,
  getActionPill,
  getActionSortCriteria,
  getDefaultActionSort,
  groupActionsByStatus,
  isDefaultActionSort,
  isInStatusFilter,
  readActionSort,
  readActionStatusFilter,
  resolveActionSortOnStatusChange,
  toActionListParams,
} from "./action-status";

const NOW = new Date("2026-11-07T12:00:00Z").getTime();
const PAST = "2026-11-06T09:00:00Z";
const FUTURE = "2026-11-08T09:00:00Z";

function action(id: number, overrides: Partial<ActionListItem> = {}): ActionListItem {
  return {
    id,
    title: `액션 ${id}`,
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00Z",
    linkId: 1,
    linkUrl: "https://example.com",
    linkTitle: "링크",
    linkThumbnailUrl: null,
    linkFaviconUrl: null,
    ...overrides,
  };
}

describe("getActionSortCriteria", () => {
  it("shows 완료일 only under 완료", () => {
    const keys = (status: Parameters<typeof getActionSortCriteria>[0]) =>
      getActionSortCriteria(status).map((criterion) => criterion.key);
    expect(keys("completed")).toEqual(["reminder_at", "created_at", "completed_at"]);
    expect(keys("all")).toEqual(["reminder_at", "created_at"]);
    expect(keys("active")).toEqual(["reminder_at", "created_at"]);
    expect(keys("overdue")).toEqual(["reminder_at", "created_at"]);
  });

  it("starts 알림일 soonest first, 만든 날 and 완료일 newest first", () => {
    expect(
      getActionSortCriteria("completed").map((criterion) => [
        criterion.label,
        criterion.firstDirection,
      ]),
    ).toEqual([
      ["알림일", "asc"],
      ["만든 날", "desc"],
      ["완료일", "desc"],
    ]);
  });
});

describe("getDefaultActionSort", () => {
  it("is 완료일 ↓ under 완료 and 알림일 ↑ elsewhere", () => {
    expect(getDefaultActionSort("completed")).toEqual({ key: "completed_at", direction: "desc" });
    expect(getDefaultActionSort("all")).toEqual({ key: "reminder_at", direction: "asc" });
    expect(getDefaultActionSort("active")).toEqual({ key: "reminder_at", direction: "asc" });
  });

  it("is the default of its own status only", () => {
    expect(isDefaultActionSort("completed", { key: "completed_at", direction: "desc" })).toBe(true);
    expect(isDefaultActionSort("active", { key: "reminder_at", direction: "asc" })).toBe(true);
    expect(isDefaultActionSort("completed", { key: "reminder_at", direction: "asc" })).toBe(false);
    expect(isDefaultActionSort("all", { key: "reminder_at", direction: "desc" })).toBe(false);
  });
});

describe("resolveActionSortOnStatusChange", () => {
  it("goes back to 알림일 ↑ when 완료일 is not there", () => {
    expect(
      resolveActionSortOnStatusChange("completed", "active", {
        key: "completed_at",
        direction: "desc",
      }),
    ).toEqual({ key: "reminder_at", direction: "asc" });
  });

  it("moves a default sort to the new status's default", () => {
    expect(
      resolveActionSortOnStatusChange("all", "completed", { key: "reminder_at", direction: "asc" }),
    ).toEqual({ key: "completed_at", direction: "desc" });
    expect(
      resolveActionSortOnStatusChange("completed", "all", {
        key: "completed_at",
        direction: "desc",
      }),
    ).toEqual({ key: "reminder_at", direction: "asc" });
  });

  it("keeps a chosen criterion the new status has, with its direction", () => {
    expect(
      resolveActionSortOnStatusChange("all", "overdue", { key: "created_at", direction: "desc" }),
    ).toEqual({ key: "created_at", direction: "desc" });
    expect(
      resolveActionSortOnStatusChange("all", "completed", {
        key: "reminder_at",
        direction: "desc",
      }),
    ).toEqual({ key: "reminder_at", direction: "desc" });
  });
});

describe("toActionListParams", () => {
  it("leaves status out for 전체", () => {
    expect(toActionListParams("all", { key: "reminder_at", direction: "asc" })).toEqual({
      orderKey: "reminder_at",
      order: "asc",
    });
  });

  it("sends the status and the sort", () => {
    expect(toActionListParams("completed", { key: "completed_at", direction: "desc" })).toEqual({
      status: "completed",
      orderKey: "completed_at",
      order: "desc",
    });
  });
});

describe("deriveActionStatus", () => {
  it("follows the server rule", () => {
    expect(deriveActionStatus({ completedAt: PAST, reminderAt: PAST }, NOW)).toBe("COMPLETED");
    expect(deriveActionStatus({ completedAt: null, reminderAt: PAST }, NOW)).toBe("OVERDUE");
    expect(deriveActionStatus({ completedAt: null, reminderAt: FUTURE }, NOW)).toBe("ACTIVE");
    expect(deriveActionStatus({ completedAt: null, reminderAt: null }, NOW)).toBe("ACTIVE");
  });
});

describe("groupActionsByStatus", () => {
  it("orders 기간지남 → 진행 중 → 완료 by the server status and drops empty sections", () => {
    const sections = groupActionsByStatus(
      [
        action(1, { status: "ACTIVE" }),
        action(2, { status: "COMPLETED", completedAt: PAST }),
        // The server's status wins over the reminder time.
        action(3, { status: "OVERDUE", reminderAt: FUTURE }),
        action(4, { status: "ACTIVE" }),
      ],
      NOW,
    );
    expect(sections.map((section) => [section.label, section.actions.map((t) => t.id)])).toEqual([
      ["기간지남", [3]],
      ["진행 중", [1, 4]],
      ["완료", [2]],
    ]);
  });

  it("leaves out sections with no action", () => {
    const sections = groupActionsByStatus([action(1, { status: "ACTIVE" })], NOW);
    expect(sections.map((section) => section.status)).toEqual(["ACTIVE"]);
  });
});

describe("isInStatusFilter", () => {
  it("keeps everything under 전체 and only the matching status elsewhere", () => {
    expect(isInStatusFilter("COMPLETED", "all")).toBe(true);
    expect(isInStatusFilter("COMPLETED", "active")).toBe(false);
    expect(isInStatusFilter("OVERDUE", "overdue")).toBe(true);
  });
});

describe("applyToggleToCounts", () => {
  const counts = { all: 6, active: 3, overdue: 1, completed: 2 };

  it("moves one action between statuses and keeps 전체", () => {
    expect(applyToggleToCounts(counts, "ACTIVE", "COMPLETED")).toEqual({
      all: 6,
      active: 2,
      overdue: 1,
      completed: 3,
    });
    expect(applyToggleToCounts(counts, "COMPLETED", "OVERDUE")).toEqual({
      all: 6,
      active: 3,
      overdue: 2,
      completed: 1,
    });
  });

  it("changes nothing when the status stays", () => {
    expect(applyToggleToCounts(counts, "ACTIVE", "ACTIVE")).toBe(counts);
  });
});

describe("getActionPill / getActionAppliedLabel", () => {
  it("is empty at the status's default", () => {
    expect(getActionPill("completed", { key: "completed_at", direction: "desc" })).toBeNull();
    expect(getActionAppliedLabel("active", { key: "reminder_at", direction: "asc" })).toBeNull();
  });

  it("shows the sort otherwise", () => {
    expect(getActionPill("active", { key: "created_at", direction: "desc" })).toEqual({
      label: "만든 날",
      direction: "desc",
    });
    expect(getActionAppliedLabel("all", { key: "reminder_at", direction: "desc" })).toBe(
      "알림일 내림차순",
    );
  });
});

describe("readActionStatusFilter / readActionSort", () => {
  it("keeps valid remembered values", () => {
    expect(readActionStatusFilter("overdue")).toBe("overdue");
    expect(readActionSort({ key: "created_at", direction: "asc" }, "active")).toEqual({
      key: "created_at",
      direction: "asc",
    });
  });

  it("falls back to the defaults", () => {
    expect(readActionStatusFilter("incomplete")).toBe("all");
    expect(readActionStatusFilter(undefined)).toBe("all");
    expect(readActionSort(undefined, "completed")).toEqual({
      key: "completed_at",
      direction: "desc",
    });
    expect(readActionSort({ key: "completed_at", direction: "desc" }, "active")).toEqual({
      key: "reminder_at",
      direction: "asc",
    });
    expect(readActionSort({ key: "created_at", direction: "sideways" }, "all")).toEqual({
      key: "reminder_at",
      direction: "asc",
    });
  });
});
