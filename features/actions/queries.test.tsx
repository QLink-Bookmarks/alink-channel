import * as React from "react";

import { homeQueryKeys } from "@/features/home/queries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { getActions, toggleActionCompleted } from "./api";
import { useToggleActionCompletedMutation } from "./mutations";
import { actionQueryKeys, useActionPagesQuery } from "./queries";

jest.mock("./api", () => ({
  getActions: jest.fn(),
  getActionCounts: jest.fn(),
  toggleActionCompleted: jest.fn(),
}));
const mockGetActions = getActions as jest.MockedFunction<typeof getActions>;

test("검색어와 상태를 유지해 다음 페이지를 읽고 조건을 바꾸면 첫 페이지부터 조회한다", async () => {
  mockGetActions.mockImplementation(async (params) => ({
    success: true,
    error: null,
    data: {
      isEmpty: true,
      contents: [],
      hasNext: !params?.cursor,
      nextCursor: params?.cursor ? null : "next",
    },
  }));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  let query = "  여행  ";
  const { result, rerender, unmount } = renderHook(
    () => useActionPagesQuery({ query, status: "active" }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  await act(async () => {
    await result.current.fetchNextPage();
  });
  expect(mockGetActions).toHaveBeenLastCalledWith(
    expect.objectContaining({ query: "여행", status: "active", cursor: "next" }),
  );
  query = "업무";
  rerender({});
  await waitFor(() =>
    expect(mockGetActions).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "업무", status: "active", cursor: undefined }),
    ),
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  unmount();
  client.clear();
});

test.each([true, false])(
  "완료 상태를 %s로 바꾸면 홈 요약은 다음 갱신에서 다시 조회한다",
  async (isCompleted) => {
    jest
      .mocked(toggleActionCompleted)
      .mockResolvedValueOnce({ success: true, data: null, error: null });
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const summaryKey = homeQueryKeys.summary();
    const listKey = actionQueryKeys.list({ isCompleted: false, reminderAt: "due" });
    client.setQueryData(summaryKey, { dueActionCount: 1 });
    client.setQueryData(listKey, { contents: [] });
    const invalidateQueries = jest.spyOn(client, "invalidateQueries");
    const { result } = renderHook(useToggleActionCompletedMutation, { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ actionId: 7, payload: { isCompleted } });
    });

    expect(toggleActionCompleted).toHaveBeenLastCalledWith(7, { isCompleted });
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(summaryKey)?.isInvalidated).toBe(true);
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: summaryKey, refetchType: "none" });
  },
);
