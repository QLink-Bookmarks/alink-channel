import type { ApiEnvelope } from "@/features/links/types";
import { api } from "@/lib/api-client";

import { compareDottedVersions, isDottedVersion } from "./version";

import { z } from "zod";

const versionSchema = z.string().refine(isDottedVersion);
const appVersionSchema = z
  .object({
    latestVersion: versionSchema,
    minimumVersion: versionSchema.nullable(),
    storeUrl: z
      .url({ protocol: /^https$/i })
      .regex(
        /^https:\/\/(?:[^\s\\/?#@]+@)?(?:\[[\da-f:.]+\]|[a-z\d.-]+)(?::\d+)?(?:[/?#][^\s\\]*)?$/i,
      ),
  })
  .refine(
    ({ latestVersion, minimumVersion }) =>
      minimumVersion === null || compareDottedVersions(minimumVersion, latestVersion) <= 0,
  );

type AppVersion = z.infer<typeof appVersionSchema>;
type AppUpdatePlatform = "ios" | "android";

async function getAppVersion(platform: AppUpdatePlatform, signal: AbortSignal) {
  const response = await api.get<ApiEnvelope<unknown>>(`/api/app-versions/${platform}`, {
    authToken: null,
    signal,
    withCredentials: false,
  });

  if (response?.success !== true) {
    throw new Error("App version lookup failed");
  }

  return appVersionSchema.parse(response.data);
}

export type { AppUpdatePlatform, AppVersion };
export { getAppVersion };
