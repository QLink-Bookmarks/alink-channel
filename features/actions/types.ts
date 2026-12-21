import type { SortDirection } from "@/lib/list-sort";

type RepeatDay = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

type ActionRequest = {
  linkId: number;
  title: string;
  reminderAt?: string | null;
  repeatUntil?: string | null;
  repeatDays?: RepeatDay[] | null;
  repeatTime?: string | null;
  repeatTimezone?: string | null;
};

type ActionListItem = {
  id: number;
  title: string;
  reminderAt?: string | null;
  repeatUntil?: string | null;
  repeatDays?: RepeatDay[] | null;
  repeatTime?: string | null;
  completedAt?: string | null;
  // The server's state of the action; a repeat uses its next reminder.
  status: ActionStatus;
  createdAt: string;
  linkId: number;
  linkUrl: string;
  linkTitle: string;
  linkThumbnailUrl: string | null;
  linkFaviconUrl: string | null;
};

type ActionStatus = "ACTIVE" | "OVERDUE" | "COMPLETED";

type ActionOrderKey = "reminder_at" | "created_at" | "completed_at";

type ActionListSortParams = { orderKey?: ActionOrderKey; order?: SortDirection };

type GetActionsParams = ActionListSortParams & {
  query?: string;
  // Never sent with `isCompleted` / `reminderAt`.
  status?: "active" | "overdue" | "completed";
  cursor?: string;
  size?: number;
  isCompleted?: boolean;
  reminderAt?: "overdue" | "upcoming" | "due";
};

type ActionCounts = {
  all: number;
  active: number;
  overdue: number;
  completed: number;
};

type GetActionCountsResponse = {
  success: boolean;
  data: ActionCounts;
  error: {
    code: string;
    message: string;
    cause?: string | null;
    causeMessage?: string | null;
  } | null;
};

type GetActionsResponse = {
  success: boolean;
  data: {
    isEmpty: boolean;
    contents: ActionListItem[];
    nextCursor: string | null;
    hasNext: boolean;
  };
  error: {
    code: string;
    message: string;
    cause?: string | null;
    causeMessage?: string | null;
  } | null;
};

type CreateActionRequest = ActionRequest;

type CompleteActionRequest = {
  isCompleted: boolean;
};

type CreateActionResponse = {
  success: boolean;
  data: {
    id: number;
  };
  error: {
    code: string;
    message: string;
    cause?: string | null;
    causeMessage?: string | null;
  } | null;
};

type DeleteActionResponse = {
  success: boolean;
  data: null;
  error: {
    code: string;
    message: string;
    cause?: string | null;
    causeMessage?: string | null;
  } | null;
};

type CompleteActionResponse = {
  success: boolean;
  data: {
    completedAt: string | null;
  } | null;
  error: {
    code: string;
    message: string;
    cause?: string | null;
    causeMessage?: string | null;
  } | null;
};

export type {
  CompleteActionRequest,
  CompleteActionResponse,
  CreateActionRequest,
  CreateActionResponse,
  DeleteActionResponse,
  GetActionCountsResponse,
  GetActionsParams,
  GetActionsResponse,
  ActionCounts,
  ActionListItem,
  ActionOrderKey,
  ActionRequest,
  ActionStatus,
};
