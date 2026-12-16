import type { ApiEnvelope } from "@/features/links/types";
import { api } from "@/lib/api-client";
import { getAccessTokenFromStore } from "@/stores/auth";

import type { HomeSummary } from "./types";

type HomeSummaryWithViewCounts = HomeSummary & {
  frequentLinkCount?: number;
  forgottenLinkCount?: number;
};

async function getHomeSummary(signal?: AbortSignal) {
  return api.get<ApiEnvelope<HomeSummaryWithViewCounts>>("/api/users/me/home", {
    authToken: getAccessTokenFromStore(),
    signal,
  });
}

export { getHomeSummary };
