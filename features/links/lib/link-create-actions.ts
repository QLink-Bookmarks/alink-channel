import type { ActionDraftEditorItem } from "@/features/actions/components/action-draft-list-editor";
import { buildScheduleApiFields } from "@/features/actions/lib/action-schedule";

import type { CreateLinkActionRequest } from "../types";

// Untitled drafts are left out.
function buildLinkActionRequests(actions: ActionDraftEditorItem[]): CreateLinkActionRequest[] {
  return actions
    .filter((action) => action.title.trim().length > 0)
    .map((action) => ({ title: action.title.trim(), ...buildScheduleApiFields(action) }));
}

// The memo and actions for an AI 정리 request. Empty ones are left out of the body,
// so a request without them is the same as before the server took them.
function buildAiMemoAndActionFields(
  memo: string,
  actions: ActionDraftEditorItem[],
): { memo?: string; actions?: CreateLinkActionRequest[] } {
  const trimmedMemo = memo.trim();
  const actionRequests = buildLinkActionRequests(actions);
  return {
    ...(trimmedMemo ? { memo: trimmedMemo } : {}),
    ...(actionRequests.length > 0 ? { actions: actionRequests } : {}),
  };
}

export { buildAiMemoAndActionFields, buildLinkActionRequests };
