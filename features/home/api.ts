import type { ApiEnvelope } from "@/features/links/types";
import { api } from "@/lib/api-client";
import { getAccessTokenFromStore } from "@/stores/auth";

import type { HomeSummary } from "./types";

type HomeSummaryResponse = HomeSummary & {
  frequentLinkCount?: number;
  forgottenLinkCount?: number;
  failedLinkCount?: number;
};

async function getHomeSummary(signal?: AbortSignal) {
  return api.get<ApiEnvelope<HomeSummaryResponse>>("/api/users/me/home", {
    authToken: getAccessTokenFromStore(),
    signal,
  });
}

export { getHomeSummary };
