import {
  type ListSort,
  SORT_DIRECTION_WORDS,
  type SortCriterion,
  type SortDirection,
  isSameListSort,
} from "@/lib/list-sort";

import type {
  ActionCounts,
  ActionListItem,
  ActionOrderKey,
  ActionStatus,
  GetActionsParams,
} from "../types";

type ActionStatusFilter = "all" | "active" | "overdue" | "completed";

type ActionSort = ListSort<ActionOrderKey>;

type ActionStatusSection = {
  status: ActionStatus;
  emoji: string;
  label: string;
  actions: ActionListItem[];
};

const ACTION_STATUS_FILTERS: { value: ActionStatusFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "active", label: "진행 중" },
  { value: "overdue", label: "기간지남" },
  { value: "completed", label: "완료" },
];

const ACTION_SORT_CRITERIA: SortCriterion<ActionOrderKey>[] = [
  { key: "reminder_at", label: "알림일", firstDirection: "asc" },
  { key: "created_at", label: "만든 날", firstDirection: "desc" },
  { key: "completed_at", label: "완료일", firstDirection: "desc" },
];

const STATUS_SECTIONS: Omit<ActionStatusSection, "actions">[] = [
  { status: "OVERDUE", emoji: "🔥", label: "기간지남" },
  { status: "ACTIVE", emoji: "⏳", label: "진행 중" },
  { status: "COMPLETED", emoji: "✓", label: "완료" },
];

const STATUS_FILTER_OF: Record<ActionStatus, Exclude<ActionStatusFilter, "all">> = {
  ACTIVE: "active",
  OVERDUE: "overdue",
  COMPLETED: "completed",
};

function isActionStatusFilter(value: unknown): value is ActionStatusFilter {
  return ACTION_STATUS_FILTERS.some((filter) => filter.value === value);
}

/** The criteria the cover shows: 완료일 only under 완료. */
function getActionSortCriteria(status: ActionStatusFilter) {
  return status === "completed"
    ? ACTION_SORT_CRITERIA
    : ACTION_SORT_CRITERIA.filter((criterion) => criterion.key !== "completed_at");
}

function getDefaultActionSort(status: ActionStatusFilter): ActionSort {
  return status === "completed"
    ? { key: "completed_at", direction: "desc" }
    : { key: "reminder_at", direction: "asc" };
}

function isDefaultActionSort(status: ActionStatusFilter, sort: ActionSort) {
  return isSameListSort(sort, getDefaultActionSort(status));
}

/**
 * Changing the 1st chip: a sort left at the old status's default moves to the new status's default
 * (전체 알림일 ↑ → 완료 완료일 ↓). A chosen sort stays when the new status has its criterion, and
 * otherwise falls back to the new default.
 */
function resolveActionSortOnStatusChange(
  previousStatus: ActionStatusFilter,
  nextStatus: ActionStatusFilter,
  sort: ActionSort,
): ActionSort {
  if (isDefaultActionSort(previousStatus, sort)) {
    return getDefaultActionSort(nextStatus);
  }
  const hasCriterion = getActionSortCriteria(nextStatus).some(
    (criterion) => criterion.key === sort.key,
  );
  return hasCriterion ? sort : getDefaultActionSort(nextStatus);
}

function toActionListParams(status: ActionStatusFilter, sort: ActionSort): GetActionsParams {
  return {
    ...(status === "all" ? {} : { status }),
    orderKey: sort.key,
    order: sort.direction,
  };
}

/**
 * The state the screen shows for an action: the server's `status`, or the same rule worked out here
 * when the field is missing (a server that has not shipped it yet).
 */
function getActionStatus(
  action: Pick<ActionListItem, "status" | "completedAt" | "reminderAt">,
  nowMs: number,
) {
  return action.status ?? deriveActionStatus(action, nowMs);
}

/** The server's rule: done → COMPLETED, not done with a reminder already past → OVERDUE. */
function deriveActionStatus(
  action: Pick<ActionListItem, "completedAt" | "reminderAt">,
  nowMs: number,
): ActionStatus {
  if (action.completedAt) {
    return "COMPLETED";
  }
  const reminderMs = action.reminderAt ? new Date(action.reminderAt).getTime() : Number.NaN;
  return !Number.isNaN(reminderMs) && reminderMs < nowMs ? "OVERDUE" : "ACTIVE";
}

function isInStatusFilter(status: ActionStatus, filter: ActionStatusFilter) {
  return filter === "all" || STATUS_FILTER_OF[status] === filter;
}

/** 전체's sections in order (기간지남 → 진행 중 → 완료), empty ones left out; list order is kept. */
function groupActionsByStatus(actions: ActionListItem[], nowMs: number): ActionStatusSection[] {
  return STATUS_SECTIONS.map((section) => ({
    ...section,
    actions: actions.filter((action) => getActionStatus(action, nowMs) === section.status),
  })).filter((section) => section.actions.length > 0);
}

/** The counts after one action moved from `from` to `to`; 전체 stays the same. */
function applyToggleToCounts(
  counts: ActionCounts,
  from: ActionStatus,
  to: ActionStatus,
): ActionCounts {
  if (from === to) {
    return counts;
  }
  const fromKey = STATUS_FILTER_OF[from];
  const toKey = STATUS_FILTER_OF[to];
  return {
    ...counts,
    [fromKey]: Math.max(0, counts[fromKey] - 1),
    [toKey]: counts[toKey] + 1,
  };
}

function getActionSortLabel(key: ActionOrderKey) {
  return ACTION_SORT_CRITERIA.find((criterion) => criterion.key === key)?.label ?? "";
}

/** The collapsed button's sort piece; null at the status's default (icon only). */
function getActionPill(
  status: ActionStatusFilter,
  sort: ActionSort,
): { label: string; direction: SortDirection } | null {
  if (isDefaultActionSort(status, sort)) {
    return null;
  }
  return { label: getActionSortLabel(sort.key), direction: sort.direction };
}

/** The applied sort in words for the button's name, e.g. "만든 날 내림차순". */
function getActionAppliedLabel(status: ActionStatusFilter, sort: ActionSort) {
  if (isDefaultActionSort(status, sort)) {
    return null;
  }
  return `${getActionSortLabel(sort.key)} ${SORT_DIRECTION_WORDS[sort.direction]}`;
}

function readActionStatusFilter(stored: unknown): ActionStatusFilter {
  return isActionStatusFilter(stored) ? stored : "all";
}

/** A remembered sort that the status can show, or the status's default. */
function readActionSort(stored: unknown, status: ActionStatusFilter): ActionSort {
  if (typeof stored !== "object" || stored === null) {
    return getDefaultActionSort(status);
  }
  const { key, direction } = stored as { key?: unknown; direction?: unknown };
  const criterion = getActionSortCriteria(status).find((item) => item.key === key);
  if (!criterion || (direction !== "asc" && direction !== "desc")) {
    return getDefaultActionSort(status);
  }
  return { key: criterion.key, direction };
}

export {
  ACTION_SORT_CRITERIA,
  ACTION_STATUS_FILTERS,
  applyToggleToCounts,
  deriveActionStatus,
  getDefaultActionSort,
  getActionAppliedLabel,
  getActionPill,
  getActionSortCriteria,
  getActionStatus,
  groupActionsByStatus,
  isDefaultActionSort,
  isInStatusFilter,
  readActionSort,
  readActionStatusFilter,
  resolveActionSortOnStatusChange,
  toActionListParams,
};
export type { ActionSort, ActionStatusFilter, ActionStatusSection };
