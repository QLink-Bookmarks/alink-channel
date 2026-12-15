import { api } from "@/lib/api-client";
import { getAccessTokenFromStore } from "@/stores/auth";

import type { GetHomeSummaryResponse } from "./types";

async function getHomeSummary(signal?: AbortSignal) {
  return api.get<GetHomeSummaryResponse>("/api/users/me/home", {
    authToken: getAccessTokenFromStore(),
    signal,
  });
}

export { getHomeSummary };
