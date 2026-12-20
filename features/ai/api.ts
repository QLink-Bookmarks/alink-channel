import { api } from "@/lib/api-client";

import type { AiSummaryRequest, AiSummaryResponse, GetAiProviderModelsResponse } from "./types";

// isMine=false is the public catalog — every provider and the models the service
// rotates through, no bearer token needed. It carries no userProviderId, so it
// is for display only. isMine=true returns the caller's own providers, which is
// where userProviderId/modelId for a summary request come from.
async function getAiProviderModels(isMine: boolean) {
  return api.get<GetAiProviderModelsResponse>(`/api/ai/providers/models?isMine=${isMine}`);
}

const GENERATE_ACTION_WIRE_KEY = "generateTodo";
const ACTIONS_WIRE_KEY = "todos";

function toWireRequest(payload: AiSummaryRequest) {
  const { generateAction, actions, ...rest } = payload;
  return {
    ...rest,
    ...(generateAction !== undefined && { [GENERATE_ACTION_WIRE_KEY]: generateAction }),
    ...(actions !== undefined && { [ACTIONS_WIRE_KEY]: actions }),
  };
}

async function requestAiSummary(payload: AiSummaryRequest) {
  return api.put<AiSummaryResponse, ReturnType<typeof toWireRequest>>(
    "/api/links/ai",
    toWireRequest(payload),
  );
}

export { getAiProviderModels, requestAiSummary };
