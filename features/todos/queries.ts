import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { getTodoCounts, getTodos } from "./api";
import type { GetTodosParams } from "./types";

const todoQueryKeys = {
  lists: () => ["todos", "list"] as const,
  list: (params: GetTodosParams) => ["todos", "list", params] as const,
  // Under `lists()`, so everything that refreshes the lists refreshes the counts too.
  counts: () => ["todos", "list", "counts"] as const,
};

function useTodosQuery(params: GetTodosParams = {}) {
  const resolvedParams: GetTodosParams = {
    size: 50,
    ...params,
  };

  return useQuery({
    queryFn: async () => {
      const response = await getTodos(resolvedParams);
      return response.data;
    },
    queryKey: todoQueryKeys.list(resolvedParams),
  });
}

function useTodoCountsQuery() {
  return useQuery({
    queryFn: async () => {
      const response = await getTodoCounts();
      return response.data;
    },
    queryKey: todoQueryKeys.counts(),
  });
}

function useTodoPagesQuery(params: GetTodosParams = {}) {
  const resolvedParams = { size: 50, ...params, query: params.query?.trim() || undefined };
  return useInfiniteQuery({
    queryKey: [...todoQueryKeys.list(resolvedParams), "pages"],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (await getTodos({ ...resolvedParams, cursor: pageParam })).data,
    getNextPageParam: (page) => (page.hasNext && page.nextCursor ? page.nextCursor : undefined),
  });
}

export { todoQueryKeys, useTodoCountsQuery, useTodoPagesQuery, useTodosQuery };
