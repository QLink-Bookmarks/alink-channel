import type { GetLinksParams } from "@/features/links/types";
import { QUERY_STALE_TIME_MS } from "@/lib/query-config";
import { type Query, useQuery } from "@tanstack/react-query";

import { getHomeSummary } from "./api";

const homeQueryKeys = {
  summary: () => ["home", "summary"] as const,
};

const HOME_ACTIONS_PREVIEW = "home";

function isHomeQuery({ queryKey: [domain, scope, params, preview] }: Query) {
  return (
    (domain === "home" && scope === "summary") ||
    (domain === "links" &&
      scope === "list" &&
      (params as GetLinksParams | undefined)?.includeActions === false) ||
    (domain === "actions" && scope === "list" && preview === HOME_ACTIONS_PREVIEW)
  );
}

function getHomePreviewStaleTime(isWide: boolean) {
  return process.env.EXPO_OS === "web" && isWide ? QUERY_STALE_TIME_MS : 0;
}

function useHomeSummaryQuery(isWideWeb = false) {
  return useQuery({
    queryFn: async ({ signal }) => {
      const response = await getHomeSummary(signal);
      if (!response.success || !response.data) {
        throw new Error("Home summary is unavailable");
      }
      return response.data;
    },
    queryKey: homeQueryKeys.summary(),
    refetchOnMount: isWideWeb ? true : "always",
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    ...(isWideWeb ? { staleTime: QUERY_STALE_TIME_MS } : {}),
  });
}

export {
  HOME_ACTIONS_PREVIEW,
  getHomePreviewStaleTime,
  homeQueryKeys,
  isHomeQuery,
  useHomeSummaryQuery,
};
