import { api } from "@/lib/api-client";

import type {
  CompleteActionRequest,
  CompleteActionResponse,
  CreateActionRequest,
  CreateActionResponse,
  DeleteActionResponse,
  GetActionCountsResponse,
  GetActionsParams,
  GetActionsResponse,
} from "./types";

async function getActions(params: GetActionsParams = {}) {
  return api.get<GetActionsResponse>("/api/actions", { params });
}

async function getActionCounts() {
  return api.get<GetActionCountsResponse>("/api/actions/counts");
}

async function createAction(payload: CreateActionRequest) {
  return api.post<CreateActionResponse, CreateActionRequest>("/api/actions", payload);
}

async function deleteAction(actionId: number | string) {
  return api.delete<DeleteActionResponse>(`/api/actions/${actionId}`);
}

async function toggleActionCompleted(actionId: number | string, payload: CompleteActionRequest) {
  return api.put<CompleteActionResponse, CompleteActionRequest>(
    `/api/actions/${actionId}/completed`,
    payload,
  );
}

export { createAction, deleteAction, getActionCounts, getActions, toggleActionCompleted };
