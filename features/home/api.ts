import type { ApiEnvelope } from "@/features/links/types";
import { api } from "@/lib/api-client";
import { getAccessTokenFromStore } from "@/stores/auth";

import type { HomeSummary } from "./types";

type HomeSummaryResponse = HomeSummary & {
  frequentLinkCount?: number;
  forgottenLinkCount?: number;
  failedLinkCount?: number;
};

const DUE_ACTION_COUNT_WIRE_KEY = "dueTodoCount";

async function getHomeSummary(signal?: AbortSignal) {
  const response = await api.get<ApiEnvelope<HomeSummaryResponse>>("/api/users/me/home", {
    authToken: getAccessTokenFromStore(),
    signal,
  });
  const data = response.data as Record<string, unknown> | null | undefined;
  if (!data || !(DUE_ACTION_COUNT_WIRE_KEY in data)) return response;
  const { [DUE_ACTION_COUNT_WIRE_KEY]: dueActionCount, ...rest } = data;
  return { ...response, data: { ...rest, dueActionCount } as HomeSummaryResponse };
}

export { getHomeSummary };
