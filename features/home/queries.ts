import { useQuery } from "@tanstack/react-query";

import { getHomeSummary } from "./api";

const homeQueryKeys = {
  summary: () => ["home", "summary"] as const,
};

function useHomeSummaryQuery() {
  return useQuery({
    queryFn: async ({ signal }) => {
      const response = await getHomeSummary(signal);
      if (!response.success || !response.data) {
        throw new Error("Home summary is unavailable");
      }
      return response.data;
    },
    queryKey: homeQueryKeys.summary(),
    refetchOnMount: "always",
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export { homeQueryKeys, useHomeSummaryQuery };
