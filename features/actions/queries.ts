import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { getActionCounts, getActions } from "./api";
import type { GetActionsParams } from "./types";

const actionQueryKeys = {
  lists: () => ["actions", "list"] as const,
  list: (params: GetActionsParams) => ["actions", "list", params] as const,
  // Under `lists()`, so everything that refreshes the lists refreshes the counts too.
  counts: () => ["actions", "list", "counts"] as const,
};

function useActionsQuery(params: GetActionsParams = {}) {
  const resolvedParams: GetActionsParams = {
    size: 50,
    ...params,
  };

  return useQuery({
    queryFn: async () => {
      const response = await getActions(resolvedParams);
      return response.data;
    },
    queryKey: actionQueryKeys.list(resolvedParams),
  });
}

function useActionCountsQuery() {
  return useQuery({
    queryFn: async () => {
      const response = await getActionCounts();
      return response.data;
    },
    queryKey: actionQueryKeys.counts(),
  });
}

function useActionPagesQuery(params: GetActionsParams = {}) {
  const resolvedParams = { size: 50, ...params, query: params.query?.trim() || undefined };
  return useInfiniteQuery({
    queryKey: [...actionQueryKeys.list(resolvedParams), "pages"],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (await getActions({ ...resolvedParams, cursor: pageParam })).data,
    getNextPageParam: (page) => (page.hasNext && page.nextCursor ? page.nextCursor : undefined),
  });
}

export { actionQueryKeys, useActionCountsQuery, useActionPagesQuery, useActionsQuery };
