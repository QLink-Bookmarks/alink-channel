import * as React from "react";

import { type DateValue } from "@/components/ui/date-picker";
import { type TimeValue } from "@/components/ui/time-picker";
import type { ActionDraftEditorItem } from "@/features/actions/components/action-draft-list-editor";
import type {
  ActionEditorId,
  ActionEditorMode,
  WeekdayValue,
} from "@/features/actions/components/action-editor/action-editor";
import {
  TITLE_REQUIRED_ERROR,
  countActionDraftErrors,
  validateActionDrafts,
} from "@/features/actions/lib/action-schedule";
import { useToggleActionCompletedMutation } from "@/features/actions/mutations";
import { actionQueryKeys } from "@/features/actions/queries";
import { reportError } from "@/lib/error-reporting";
import { useQueryClient } from "@tanstack/react-query";

import {
  type SavedActionDraft,
  applySavedBatch,
  buildSavedActionDrafts,
  createEmptyActionDraft,
  getRejectedActionDraftId,
  hasUnsavedActionChanges,
  isActionScheduleChanged,
  planActionSave,
} from "../lib/link-action-save-plan";
import { usePatchLinkActionsMutation } from "../mutations";
import { getLinkDetailQueryKey, invalidateLinkListAndSearchQueries } from "../queries";
import type { LinkAction, LinkDetail, PatchLinkActionsResponse } from "../types";

import { isAxiosError } from "axios";

type LinkActionEditMode = "view" | "edit";

type DraftPatch = Partial<Omit<ActionDraftEditorItem, "id">>;

const LINK_LISTS_QUERY_KEY = ["links", "list"] as const;
const ACTION_NOT_FOUND_CODES = new Set(["TODO_404_0003", "ACTION_404_0003"]);
const REJECTED_ACTION_MESSAGE = "액션 저장을 실패했어요.";

// A saved action that lost its title is refused like a new one: an action needs a title.
function requireSavedTitles(
  drafts: ActionDraftEditorItem[],
  saved: ActionDraftEditorItem[],
): ActionDraftEditorItem[] {
  const savedIds = new Set(saved.map((action) => String(action.id)));
  return drafts.map((draft) =>
    savedIds.has(String(draft.id)) && !draft.title.trim() && !draft.titleError
      ? { ...draft, titleError: TITLE_REQUIRED_ERROR }
      : draft,
  );
}

function useLinkActionEdit({ linkId, actions }: { linkId: number; actions: LinkAction[] }) {
  const queryClient = useQueryClient();
  const patchLinkActionsMutation = usePatchLinkActionsMutation(linkId);
  const toggleActionCompletedMutation = useToggleActionCompletedMutation();
  const [mode, setMode] = React.useState<LinkActionEditMode>("view");
  const [drafts, setRenderedDrafts] = React.useState<ActionDraftEditorItem[]>([]);
  const [openActionId, setOpenActionId] = React.useState<ActionEditorId | null>(null);
  const [focusActionId, setFocusActionId] = React.useState<ActionEditorId | null>(null);
  const [saveError, setSaveError] = React.useState<"failed" | "rejected" | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const savedRef = React.useRef<SavedActionDraft[]>([]);
  const missingUpdateIdsRef = React.useRef(new Set<ActionEditorId>());
  const draftsRef = React.useRef(drafts);
  const isSavingRef = React.useRef(false);
  const pendingDoneIdsRef = React.useRef(new Set<string>());
  const actionsRef = React.useRef(actions);

  React.useLayoutEffect(() => {
    actionsRef.current = actions;
  });

  const setDrafts = React.useCallback((next: ActionDraftEditorItem[]) => {
    draftsRef.current = next;
    setRenderedDrafts(next);
  }, []);

  const patchDraft = React.useCallback(
    (actionId: ActionEditorId, patch: DraftPatch) => {
      if (isSavingRef.current) return;
      setSaveError(null);
      setDrafts(
        draftsRef.current.map((draft) => {
          if (draft.id !== actionId) return draft;
          const next = { ...draft, ...patch, saveError: null };
          const saved = savedRef.current.find((action) => action.id === actionId);
          return { ...next, allowPast: saved ? !isActionScheduleChanged(saved, next) : false };
        }),
      );
    },
    [setDrafts],
  );

  const startEdit = React.useCallback(
    (actionId: ActionEditorId) => {
      // A done toggle still on its way could roll back under the editor's snapshot.
      if (isSavingRef.current || pendingDoneIdsRef.current.has(String(actionId))) return;
      const saved = buildSavedActionDrafts(actionsRef.current);
      savedRef.current = saved;
      missingUpdateIdsRef.current.clear();
      setDrafts(saved);
      setOpenActionId(actionId);
      setFocusActionId(actionId);
      setSaveError(null);
      setMode("edit");
    },
    [setDrafts],
  );

  const addRow = React.useCallback(() => {
    if (isSavingRef.current) return;
    const empty = createEmptyActionDraft();
    setSaveError(null);
    setDrafts([...draftsRef.current, empty]);
    setFocusActionId(empty.id);
  }, [setDrafts]);

  const startAdd = React.useCallback(() => {
    if (isSavingRef.current) return;
    if (mode === "edit") {
      addRow();
      return;
    }
    const saved = buildSavedActionDrafts(actionsRef.current);
    const empty = createEmptyActionDraft();
    savedRef.current = saved;
    missingUpdateIdsRef.current.clear();
    setDrafts([...saved, empty]);
    setOpenActionId(null);
    setFocusActionId(empty.id);
    setSaveError(null);
    setMode("edit");
  }, [addRow, mode, setDrafts]);

  const cancel = React.useCallback(() => {
    if (isSavingRef.current) return;
    setMode("view");
    setDrafts([]);
    setOpenActionId(null);
    setFocusActionId(null);
    setSaveError(null);
  }, [setDrafts]);

  const handleChangeTitle = React.useCallback(
    (actionId: ActionEditorId, title: string) => patchDraft(actionId, { title, titleError: null }),
    [patchDraft],
  );
  const handleChangeMode = React.useCallback(
    (actionId: ActionEditorId, nextMode: ActionEditorMode) =>
      patchDraft(actionId, { mode: nextMode, validationError: null, titleError: null }),
    [patchDraft],
  );
  const handleChangeWeekdays = React.useCallback(
    (actionId: ActionEditorId, selectedWeekdays: WeekdayValue[]) =>
      patchDraft(actionId, { selectedWeekdays, validationError: null }),
    [patchDraft],
  );
  const handleChangeDate = React.useCallback(
    (actionId: ActionEditorId, date: DateValue) =>
      patchDraft(actionId, { date, validationError: null }),
    [patchDraft],
  );
  const handleChangeTime = React.useCallback(
    (actionId: ActionEditorId, time: TimeValue) =>
      patchDraft(actionId, { time, validationError: null }),
    [patchDraft],
  );
  const handleChangeDone = React.useCallback(
    (actionId: ActionEditorId, done: boolean) =>
      patchDraft(actionId, { done, validationError: null }),
    [patchDraft],
  );
  const handleRemove = React.useCallback(
    (actionId: ActionEditorId) => {
      if (isSavingRef.current) return;
      setSaveError(null);
      if (missingUpdateIdsRef.current.delete(actionId)) {
        savedRef.current = savedRef.current.filter((action) => action.id !== actionId);
      }
      setDrafts(draftsRef.current.filter((draft) => draft.id !== actionId));
    },
    [setDrafts],
  );

  const save = React.useCallback(async (): Promise<boolean> => {
    if (isSavingRef.current) return false;

    const checked = validateActionDrafts(draftsRef.current);
    let current = requireSavedTitles(checked.actions, savedRef.current);
    if (current.some((draft) => draft.titleError || draft.validationError)) {
      setSaveError(null);
      setDrafts(current);
      return false;
    }

    const plan = planActionSave(savedRef.current, current);
    const { batch } = plan;
    const hasBatch = Boolean(
      batch.actionsToCreate.length ||
      batch.actionsToUpdate.length ||
      batch.actionIdsToDelete.length,
    );
    const hasCompletionChanges = () =>
      savedRef.current.some((action) =>
        current.some(
          (draft) => draft.id === action.id && Boolean(draft.done) !== Boolean(action.done),
        ),
      );

    if (!hasBatch && !hasCompletionChanges()) {
      cancel();
      return true;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    current = current.map((draft) => ({ ...draft, saveError: null }));
    setDrafts(current);
    let failure: "failed" | "rejected" | null = null;
    let batchPending = hasBatch;
    try {
      if (hasBatch) {
        const { data } = await patchLinkActionsMutation.mutateAsync(batch);
        batchPending = false;
        const result = applySavedBatch(savedRef.current, current, plan, data.actions);
        savedRef.current = result.nextSaved;
        current = result.nextDrafts;
        setDrafts(current);
        setOpenActionId((id) => (id == null ? id : (result.createdIds.get(id) ?? id)));
        setFocusActionId((id) => (id != null && result.createdIds.has(id) ? null : id));
      }

      const savedById = new Map(savedRef.current.map((action) => [action.id, action]));
      for (const draft of current) {
        const action = savedById.get(draft.id);
        const isCompleted = draft.done === true;
        if (!action || Boolean(action.done) === isCompleted) continue;
        await toggleActionCompletedMutation.mutateAsync({
          payload: { isCompleted },
          actionId: draft.id,
        });
        savedRef.current = savedRef.current.map((saved) =>
          saved.id === draft.id ? { ...saved, done: isCompleted } : saved,
        );
      }
    } catch (error: unknown) {
      const detail = isAxiosError<PatchLinkActionsResponse>(error)
        ? error.response?.data?.error
        : null;
      const rejectedId = batchPending ? getRejectedActionDraftId(plan, detail?.target) : undefined;
      if (rejectedId !== undefined && current.some((draft) => draft.id === rejectedId)) {
        failure = "rejected";
        if (
          detail?.code !== undefined &&
          ACTION_NOT_FOUND_CODES.has(detail.code) &&
          plan.updateDraftIds.includes(rejectedId)
        ) {
          missingUpdateIdsRef.current.add(rejectedId);
        }
        setDrafts(
          current.map((draft) =>
            draft.id === rejectedId ? { ...draft, saveError: REJECTED_ACTION_MESSAGE } : draft,
          ),
        );
      } else {
        failure = "failed";
      }
      reportError(error, { area: "link-detail-view:save-actions", extra: { linkId } });
    }

    await queryClient.invalidateQueries({ queryKey: getLinkDetailQueryKey(linkId) });
    void invalidateLinkListAndSearchQueries(queryClient);
    void queryClient.invalidateQueries({ queryKey: actionQueryKeys.lists() });
    isSavingRef.current = false;
    setIsSaving(false);
    if (failure) {
      setSaveError(failure);
      return false;
    }
    cancel();
    return true;
  }, [
    cancel,
    linkId,
    patchLinkActionsMutation,
    queryClient,
    setDrafts,
    toggleActionCompletedMutation,
  ]);

  // The view card's checkbox saves right away and shows the new state before the answer.
  const toggleDone = React.useCallback(
    async (actionId: ActionEditorId, checked: boolean) => {
      const actionKey = String(actionId);
      if (pendingDoneIdsRef.current.has(actionKey)) return;
      pendingDoneIdsRef.current.add(actionKey);

      const queryKey = getLinkDetailQueryKey(linkId);
      const previousDetail = queryClient.getQueryData<LinkDetail>(queryKey);
      const setDone = (completedAt: string | null) =>
        queryClient.setQueryData<LinkDetail>(queryKey, (detail) =>
          detail
            ? {
                ...detail,
                actions: (detail.actions ?? []).map((action) =>
                  String(action.id) === actionKey
                    ? { ...action, completed: checked, completedAt, done: checked }
                    : action,
                ),
              }
            : detail,
        );

      setDone(checked ? new Date().toISOString() : null);
      try {
        const response = await toggleActionCompletedMutation.mutateAsync({
          payload: { isCompleted: checked },
          actionId,
        });
        setDone(checked ? (response.data?.completedAt ?? null) : null);
        await queryClient.invalidateQueries({ queryKey });
        void queryClient.invalidateQueries({ queryKey: LINK_LISTS_QUERY_KEY });
      } catch (error: unknown) {
        if (previousDetail) queryClient.setQueryData(queryKey, previousDetail);
        reportError(error, {
          area: "link-detail-view:toggle-action-completed",
          extra: { isCompleted: checked, linkId, actionId },
        });
      } finally {
        pendingDoneIdsRef.current.delete(actionKey);
      }
    },
    [linkId, queryClient, toggleActionCompletedMutation],
  );

  return {
    mode,
    drafts,
    openActionId,
    focusActionId,
    saveError,
    isSaving,
    errorCount: countActionDraftErrors(drafts),
    isDirty:
      mode === "edit" &&
      (hasUnsavedActionChanges(savedRef.current, drafts) ||
        drafts.some((draft) => draft.saveError)),
    startEdit,
    startAdd,
    cancel,
    save,
    toggleDone,
    setOpenActionId,
    handleChangeTitle,
    handleChangeMode,
    handleChangeWeekdays,
    handleChangeDate,
    handleChangeTime,
    handleChangeDone,
    handleRemove,
  };
}

export { useLinkActionEdit };
export type { LinkActionEditMode };
