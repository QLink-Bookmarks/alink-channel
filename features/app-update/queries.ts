import { useQuery } from "@tanstack/react-query";

import { type AppUpdatePlatform, getAppVersion } from "./api";

const appVersionQueryKey = (platform: AppUpdatePlatform) => ["app-version", platform] as const;

function useAppVersionQuery(platform: AppUpdatePlatform) {
  return useQuery({
    enabled: false,
    networkMode: "always",
    queryFn: ({ signal }) => getAppVersion(platform, signal),
    queryKey: appVersionQueryKey(platform),
    retry: false,
  });
}

export { appVersionQueryKey, useAppVersionQuery };
