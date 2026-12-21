import { RefreshControl } from "react-native";

import { useListMemoryStore } from "@/stores/list-memory";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import type { ActionCounts, ActionListItem, GetActionsParams } from "../../types";
import { ActionsScreen } from "./actions-screen";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */

jest.mock("expo-router", () => ({
  usePathname: () => "/actions",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

type ActionsQueryState = {
  data: { contents: ActionListItem[] } | undefined;
  isError: boolean;
  isFetching: boolean;
  isLoading: boolean;
  refetch: jest.Mock;
};

type CountsQueryState = {
  data: ActionCounts | undefined;
  refetch: jest.Mock;
};

const mockActionsQuery: ActionsQueryState = {
  data: undefined,
  isError: false,
  isFetching: false,
  isLoading: false,
  refetch: jest.fn(),
};

const mockCountsQuery: CountsQueryState = {
  data: undefined,
  refetch: jest.fn(),
};

const mockUseActionsQuery = jest.fn((_params: GetActionsParams) => mockActionsQuery);

jest.mock("../../queries", () => ({
  actionQueryKeys: {
    lists: () => ["actions", "list"],
    list: (params: unknown) => ["actions", "list", params],
    counts: () => ["actions", "list", "counts"],
  },
  useActionPagesQuery: (params: GetActionsParams) => {
    const query = mockUseActionsQuery(params);
    return {
      ...query,
      data: query.data ? { pages: [query.data] } : undefined,
      fetchNextPage: jest.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetchNextPageError: false,
    };
  },
  useActionCountsQuery: () => mockCountsQuery,
}));

const mockToggleCompleted = jest.fn();

jest.mock("../../mutations", () => ({
  useToggleActionCompletedMutation: () => ({ mutateAsync: mockToggleCompleted }),
}));

const ACTION: ActionListItem = {
  id: 1,
  title: "지원서 작성",
  reminderAt: null,
  completedAt: null,
  status: "ACTIVE",
  createdAt: "2026-11-01T00:00:00Z",
  linkId: 10,
  linkUrl: "https://example.com/a",
  linkTitle: "채용 공고",
  linkThumbnailUrl: null,
  linkFaviconUrl: null,
};

function renderActions(mode: "mobile" | "wide" = "mobile", queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ActionsScreen mode={mode} />
    </QueryClientProvider>,
  );
}

function renderMobileActions() {
  return renderActions("mobile");
}

function resetQueries() {
  useListMemoryStore.getState().clear();
  mockActionsQuery.data = undefined;
  mockActionsQuery.isError = false;
  mockActionsQuery.isLoading = false;
  mockActionsQuery.isFetching = false;
  mockActionsQuery.refetch = jest.fn();
  mockCountsQuery.data = undefined;
  mockCountsQuery.refetch = jest.fn();
  mockUseActionsQuery.mockClear();
}

function refreshControl() {
  return screen.UNSAFE_getByType(RefreshControl);
}

describe("ActionsScreen pull to refresh", () => {
  beforeEach(() => {
    resetQueries();
    mockActionsQuery.data = { contents: [ACTION] };
  });

  it("shows no spinner while the list is refetched in the background", () => {
    mockActionsQuery.isFetching = true;
    renderMobileActions();

    expect(screen.getByText("지원서 작성")).toBeTruthy();
    expect(refreshControl().props.refreshing).toBe(false);
  });

  it("shows the spinner only while a pulled refresh runs", async () => {
    let finishRefetch!: () => void;
    mockActionsQuery.refetch = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finishRefetch = resolve;
        }),
    );
    renderMobileActions();
    expect(refreshControl().props.refreshing).toBe(false);

    act(() => {
      refreshControl().props.onRefresh();
    });
    expect(mockActionsQuery.refetch).toHaveBeenCalledTimes(1);
    expect(mockCountsQuery.refetch).toHaveBeenCalledTimes(1);
    expect(refreshControl().props.refreshing).toBe(true);

    await act(async () => {
      finishRefetch();
    });
    expect(refreshControl().props.refreshing).toBe(false);
  });
});

describe("ActionsScreen schedule line", () => {
  beforeEach(() => {
    resetQueries();
  });

  it("shows a one-time reminder as MM/DD HH:mm and a repeat as its summary", () => {
    mockActionsQuery.data = {
      contents: [
        {
          ...ACTION,
          id: 1,
          title: "한 번 알림",
          reminderAt: new Date(2099, 10, 20, 9, 0).toISOString(),
        },
        {
          ...ACTION,
          id: 2,
          title: "반복 알림",
          repeatDays: ["THU", "MON"],
          repeatTime: "08:00",
          repeatUntil: new Date(2099, 11, 31, 23, 59, 59, 999).toISOString(),
        },
      ],
    };
    renderMobileActions();

    expect(screen.getByText("11/20 09:00")).toBeOnTheScreen();
    expect(screen.getByText("매주 월·목 오전 8:00 · 12월 31일까지")).toBeOnTheScreen();
    expect(screen.getByTestId("action-item-reminder-repeat")).toBeOnTheScreen();
  });

  it("adds (지남) to a past reminder and hides the schedule once done", () => {
    mockActionsQuery.data = {
      contents: [
        {
          ...ACTION,
          id: 1,
          title: "지난 알림",
          status: "OVERDUE",
          reminderAt: new Date(2020, 0, 5, 9, 0).toISOString(),
        },
        {
          ...ACTION,
          id: 2,
          title: "끝낸 알림",
          status: "COMPLETED",
          reminderAt: new Date(2020, 0, 6, 9, 0).toISOString(),
          completedAt: new Date(2020, 0, 6, 10, 0).toISOString(),
        },
      ],
    };
    renderMobileActions();

    expect(screen.getByText("01/05 09:00 (지남)")).toBeOnTheScreen();
    expect(screen.queryByText(/01\/06 09:00/)).toBeNull();
  });

  it("marks a one-time reminder past its time as 지남 even when the server still says ACTIVE", () => {
    mockActionsQuery.data = {
      contents: [
        {
          ...ACTION,
          title: "막 지난 알림",
          status: "ACTIVE",
          reminderAt: new Date(2020, 0, 5, 9, 0).toISOString(),
        },
      ],
    };
    renderMobileActions();

    expect(screen.getByText("01/05 09:00 (지남)")).toBeOnTheScreen();
  });

  it("marks a repeat past its end date as 지남 like the detail, while the server says ACTIVE", () => {
    mockActionsQuery.data = {
      contents: [
        {
          ...ACTION,
          id: 1,
          title: "끝난 반복",
          status: "ACTIVE",
          repeatDays: ["MON"],
          repeatTime: "08:00",
          repeatUntil: new Date(2020, 0, 6, 23, 59, 59).toISOString(),
        },
        {
          ...ACTION,
          id: 2,
          title: "이어지는 반복",
          status: "ACTIVE",
          repeatDays: ["TUE"],
          repeatTime: "08:00",
          repeatUntil: new Date(2099, 11, 31, 23, 59, 59).toISOString(),
        },
        {
          ...ACTION,
          id: 3,
          title: "끝낸 반복",
          status: "COMPLETED",
          repeatDays: ["WED"],
          repeatTime: "08:00",
          repeatUntil: new Date(2020, 0, 6, 23, 59, 59).toISOString(),
          completedAt: new Date(2020, 0, 6, 10, 0).toISOString(),
        },
      ],
    };
    renderMobileActions();

    expect(screen.getByText("매주 월 오전 8:00 · 1월 6일까지 (지남)")).toBeOnTheScreen();
    expect(screen.getByText("매주 화 오전 8:00 · 12월 31일까지")).toBeOnTheScreen();
    expect(screen.queryByText(/매주 수.*지남/)).toBeNull();
  });
});

describe("ActionsScreen status filter", () => {
  beforeEach(() => {
    resetQueries();
  });

  it("shows the four status chips with counts and asks for 전체 sorted by 알림일 ↑", () => {
    mockActionsQuery.data = { contents: [ACTION] };
    mockCountsQuery.data = { all: 6, active: 3, overdue: 1, completed: 2 };
    renderMobileActions();

    for (const name of ["전체 6", "진행 중 3", "기간지남 1", "완료 2"]) {
      expect(screen.getByRole("radio", { name })).toBeOnTheScreen();
    }
    expect(screen.getByRole("radio", { name: "전체 6" })).toBeChecked();
    expect(mockUseActionsQuery).toHaveBeenLastCalledWith({
      orderKey: "reminder_at",
      order: "asc",
      size: 100,
    });
  });

  it("shows names only while the counts are missing", () => {
    mockActionsQuery.data = { contents: [ACTION] };
    renderMobileActions();

    expect(screen.getByRole("radio", { name: "진행 중" })).toBeOnTheScreen();
  });

  it("asks for 완료 sorted by 완료일 ↓ and shows one list without sections", () => {
    mockActionsQuery.data = {
      contents: [{ ...ACTION, status: "COMPLETED", completedAt: "2026-11-02T00:00:00Z" }],
    };
    renderMobileActions();

    fireEvent.press(screen.getByRole("radio", { name: "완료" }));

    expect(mockUseActionsQuery).toHaveBeenLastCalledWith({
      status: "completed",
      orderKey: "completed_at",
      order: "desc",
      size: 100,
    });
    expect(screen.getByText("지원서 작성")).toBeOnTheScreen();
    expect(screen.queryByText("✓ 완료")).toBeNull();
  });

  it("splits 전체 into 기간지남 → 진행 중 → 완료 by the server status", () => {
    mockActionsQuery.data = {
      contents: [
        { ...ACTION, id: 1, title: "A", status: "COMPLETED", completedAt: "2026-11-02T00:00:00Z" },
        { ...ACTION, id: 2, title: "B", status: "ACTIVE" },
        { ...ACTION, id: 3, title: "C", status: "OVERDUE" },
      ],
    };
    renderMobileActions();

    const headers = screen
      .getAllByText(/^(🔥 기간지남|⏳ 진행 중|✓ 완료)$/)
      .map((node) => node.props.children);
    expect(headers).toEqual(["🔥 기간지남", "⏳ 진행 중", "✓ 완료"]);
  });

  it("keeps the 2nd sort the new status has, and resets one it does not", () => {
    mockActionsQuery.data = { contents: [] };
    renderMobileActions();

    fireEvent.press(screen.getByRole("radio", { name: "완료" }));
    fireEvent.press(screen.getByRole("radio", { name: "진행 중" }));
    expect(mockUseActionsQuery).toHaveBeenLastCalledWith({
      status: "active",
      orderKey: "reminder_at",
      order: "asc",
      size: 100,
    });
  });

  it("shows the load error instead of the empty message", () => {
    mockActionsQuery.isError = true;
    renderMobileActions();

    expect(screen.getByText("액션을 불러오지 못했어요")).toBeOnTheScreen();
    expect(screen.queryByText("해당하는 액션이 없어요")).toBeNull();
    fireEvent.press(screen.getByText("다시 시도"));
    expect(mockActionsQuery.refetch).toHaveBeenCalledTimes(1);
  });

  it("shows the 전체 count next to the wide title only once it is known", () => {
    mockActionsQuery.data = { contents: [ACTION] };
    const { rerender } = renderActions("wide");
    expect(screen.queryByText(/^\d+개$/)).toBeNull();

    mockCountsQuery.data = { all: 6, active: 3, overdue: 1, completed: 2 };
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ActionsScreen mode="wide" />
      </QueryClientProvider>,
    );
    expect(screen.getByText("6개")).toBeOnTheScreen();
  });
});

describe("ActionsScreen checking an action", () => {
  const LIST_KEY = ["actions", "list", { orderKey: "reminder_at", order: "asc", size: 100 }];
  const COUNTS_KEY = ["actions", "list", "counts"];
  const COUNTS: ActionCounts = { all: 3, active: 2, overdue: 0, completed: 1 };

  beforeEach(() => {
    resetQueries();
    mockToggleCompleted.mockReset();
  });

  function renderWithCache() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    queryClient.setQueryData(LIST_KEY, { contents: [ACTION] });
    queryClient.setQueryData(COUNTS_KEY, COUNTS);
    mockActionsQuery.data = { contents: [ACTION] };
    mockCountsQuery.data = COUNTS;
    renderActions("mobile", queryClient);
    return queryClient;
  }

  it("marks the action done in the list caches and moves one from 진행 중 to 완료", async () => {
    mockToggleCompleted.mockResolvedValue({ data: { completedAt: "2026-11-07T03:00:00.000Z" } });
    const queryClient = renderWithCache();

    await act(async () => {
      fireEvent.press(screen.getByRole("checkbox"));
    });

    expect(mockToggleCompleted).toHaveBeenCalledWith({
      payload: { isCompleted: true },
      actionId: ACTION.id,
    });
    expect(
      queryClient.getQueryData<{ contents: ActionListItem[] }>(LIST_KEY)?.contents[0],
    ).toMatchObject({ completedAt: "2026-11-07T03:00:00.000Z", status: "COMPLETED" });
    expect(queryClient.getQueryData(COUNTS_KEY)).toEqual({
      all: 3,
      active: 1,
      overdue: 0,
      completed: 2,
    });
  });

  it("leaves the other statuses' lists to refetch, so 완료 shows the action just completed", async () => {
    mockToggleCompleted.mockResolvedValue({ data: { completedAt: "2026-11-07T03:00:00.000Z" } });
    const queryClient = renderWithCache();
    // A 완료 list seen earlier, still cached without the action.
    const doneListKey = [
      "actions",
      "list",
      { status: "completed", orderKey: "completed_at", order: "desc", size: 100 },
    ];
    queryClient.setQueryData(doneListKey, { contents: [] });

    await act(async () => {
      fireEvent.press(screen.getByRole("checkbox"));
    });

    expect(queryClient.getQueryState(doneListKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(LIST_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(COUNTS_KEY)?.isInvalidated).toBe(true);
  });

  it("moves a done action with a past reminder back to 기간지남 when unchecked", async () => {
    const done: ActionListItem = {
      ...ACTION,
      status: "COMPLETED",
      completedAt: "2026-11-01T00:00:00.000Z",
      reminderAt: "2020-01-05T09:00:00.000Z",
    };
    mockToggleCompleted.mockResolvedValue({ data: { completedAt: null } });
    const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    queryClient.setQueryData(LIST_KEY, { contents: [done] });
    queryClient.setQueryData(COUNTS_KEY, COUNTS);
    mockActionsQuery.data = { contents: [done] };
    renderActions("mobile", queryClient);

    await act(async () => {
      fireEvent.press(screen.getByRole("checkbox"));
    });

    expect(
      queryClient.getQueryData<{ contents: ActionListItem[] }>(LIST_KEY)?.contents[0],
    ).toMatchObject({ completedAt: null, status: "OVERDUE" });
    expect(queryClient.getQueryData(COUNTS_KEY)).toEqual({
      all: 3,
      active: 2,
      overdue: 1,
      completed: 0,
    });
  });

  it("leaves the caches as they were when the request fails", async () => {
    mockToggleCompleted.mockRejectedValue(new Error("network"));
    const queryClient = renderWithCache();

    await act(async () => {
      fireEvent.press(screen.getByRole("checkbox"));
    });

    expect(queryClient.getQueryData<{ contents: ActionListItem[] }>(LIST_KEY)?.contents[0]).toEqual(
      ACTION,
    );
    expect(queryClient.getQueryData(COUNTS_KEY)).toEqual(COUNTS);
  });
});
