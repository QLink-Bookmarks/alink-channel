import { getActions, toggleActionCompleted } from "@/features/actions/api";
import type { ActionListItem } from "@/features/actions/types";
import { useToastStore } from "@/stores/toast-store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { homeQueryKeys } from "../queries";
import { TodayActionsSection } from "./today-actions-section";

jest.mock("@/features/actions/api", () => ({
  getActions: jest.fn(),
  toggleActionCompleted: jest.fn(),
}));
jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

const getList = jest.mocked(getActions);
const saveCompletion = jest.mocked(toggleActionCompleted);
const summary = { linkCount: 3, favoriteCount: 0, recentLinkCount: 0, dueActionCount: 3 };
let client: QueryClient;

function makeAction(id: number): ActionListItem {
  return {
    id,
    title: `액션 ${id}`,
    reminderAt: new Date(Date.now() + id * 60_000).toISOString(),
    status: "ACTIVE",
    createdAt: "2026-12-16T00:00:00Z",
    linkId: id,
    linkUrl: "https://example.com",
    linkTitle: `링크 ${id}`,
    linkThumbnailUrl: null,
    linkFaviconUrl: null,
  };
}

function actionResponse(ids: number[]) {
  return {
    success: true,
    data: { contents: ids.map(makeAction), isEmpty: !ids.length, hasNext: false, nextCursor: null },
    error: null,
  };
}

function view(count?: number, isRefreshing = false) {
  return (
    <QueryClientProvider client={client}>
      <TodayActionsSection
        count={count}
        isWide={false}
        isRefreshing={isRefreshing}
      />
    </QueryClientProvider>
  );
}

function titles() {
  return screen.getAllByTestId("today-action-title").map((title) => title.props.children);
}

function toggle(id: number) {
  fireEvent.press(screen.getByRole("checkbox", { name: `액션 ${id} 완료` }));
}

beforeEach(() => {
  jest.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.setQueryData(homeQueryKeys.summary(), summary);
  getList.mockResolvedValue(actionResponse([1, 2, 3]));
  saveCompletion.mockResolvedValue({ success: true, data: { completedAt: null }, error: null });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

it("requests a limited due list, keeps completed rows until refresh, and restores their positions on undo", async () => {
  const { rerender } = render(view(3));
  await screen.findByText("액션 1");
  expect(getList).toHaveBeenCalledWith({
    isCompleted: false,
    reminderAt: "due",
    orderKey: "reminder_at",
    order: "asc",
    size: 3,
  });
  toggle(1);
  toggle(2);
  await waitFor(() => expect(titles()).toEqual(["액션 3", "액션 1", "액션 2"]));
  expect(screen.getAllByTestId("action-item-reminder")).toHaveLength(1);
  expect(saveCompletion).toHaveBeenCalledTimes(2);
  toggle(1);
  await waitFor(() => expect(titles()).toEqual(["액션 1", "액션 3", "액션 2"]));
  expect(screen.getByText("오늘 확인해야할 액션이 3개 있어요!")).toBeTruthy();
  expect(screen.queryByText("3개")).toBeNull();
  expect(getList).toHaveBeenCalledTimes(1);

  getList.mockResolvedValue(actionResponse([1, 3]));
  client.setQueryData(homeQueryKeys.summary(), { ...summary, dueActionCount: 2 });
  rerender(view(2, true));
  expect(titles()).toEqual(["액션 1", "액션 3", "액션 2"]);
  expect(screen.getByText("오늘 확인해야할 액션이 3개 있어요!")).toBeTruthy();
  rerender(view(2));
  await screen.findByText("오늘 확인해야할 액션이 2개 있어요!");
  expect(titles()).toEqual(["액션 1", "액션 3"]);
});

it("ignores a second press during a pending save and rolls back a failed write", async () => {
  const toast = jest.spyOn(useToastStore.getState(), "showToast").mockReturnValue("test-toast");
  jest.spyOn(console, "error").mockImplementation(() => {});
  let reject!: (error: Error) => void;
  saveCompletion.mockReturnValue(
    new Promise((_, fail) => {
      reject = fail;
    }),
  );
  render(view(3));
  await screen.findByText("액션 1");
  toggle(1);
  toggle(1);
  await waitFor(() => expect(saveCompletion).toHaveBeenCalledTimes(1));
  expect(titles()).toEqual(["액션 2", "액션 3", "액션 1"]);
  expect(
    within(screen.getAllByTestId("today-action-row")[2]).queryByTestId("action-item-reminder"),
  ).toBeNull();
  await act(async () => reject(new Error("failed")));
  await waitFor(() => expect(titles()).toEqual(["액션 1", "액션 2", "액션 3"]));
  expect(
    screen.getByRole("checkbox", { name: "액션 1 완료" }).props.accessibilityState.checked,
  ).toBe(false);
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "error" }));
});

it("does not fetch at zero and hides an empty result even when the summary had actions", async () => {
  const { rerender } = render(view(0));
  expect(getList).not.toHaveBeenCalled();
  getList.mockResolvedValue(actionResponse([]));
  rerender(view(3));
  expect(screen.getByText("오늘의 액션")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("오늘의 액션")).toBeNull());
});
