import * as React from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { getTodos } from "./api";
import { useTodoPagesQuery } from "./queries";

jest.mock("./api", () => ({ getTodos: jest.fn(), getTodoCounts: jest.fn() }));
const mockGetTodos = getTodos as jest.MockedFunction<typeof getTodos>;

test("검색어와 상태를 유지해 다음 페이지를 읽고 조건을 바꾸면 첫 페이지부터 조회한다", async () => {
  mockGetTodos.mockImplementation(async (params) => ({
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
    () => useTodoPagesQuery({ query, status: "active" }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  await act(async () => {
    await result.current.fetchNextPage();
  });
  expect(mockGetTodos).toHaveBeenLastCalledWith(
    expect.objectContaining({ query: "여행", status: "active", cursor: "next" }),
  );
  query = "업무";
  rerender({});
  await waitFor(() =>
    expect(mockGetTodos).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "업무", status: "active", cursor: undefined }),
    ),
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  unmount();
  client.clear();
});
