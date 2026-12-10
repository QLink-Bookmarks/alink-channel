import * as React from "react";

import { type DateValue } from "@/components/ui/date-picker";
import { type TimeValue } from "@/components/ui/time-picker";
import type { TodoDraftEditorItem } from "@/features/todos/components/todo-draft-list-editor";
import type {
  TodoEditorId,
  TodoEditorMode,
  WeekdayValue,
} from "@/features/todos/components/todo-editor/todo-editor";
import {
  TITLE_REQUIRED_ERROR,
  countTodoDraftErrors,
  getLivePastError,
  validateTodoDrafts,
} from "@/features/todos/lib/todo-schedule";
import { useToggleTodoCompletedMutation } from "@/features/todos/mutations";
import { todoQueryKeys } from "@/features/todos/queries";
import { reportError } from "@/lib/error-reporting";
import { useQueryClient } from "@tanstack/react-query";

import {
  type SavedTodoDraft,
  applySavedBatch,
  buildSavedTodoDrafts,
  createEmptyTodoDraft,
  getRejectedTodoDraftId,
  hasUnsavedTodoChanges,
  isTodoScheduleChanged,
  planTodoSave,
} from "../lib/link-todo-save-plan";
import { usePatchLinkTodosMutation } from "../mutations";
import { getLinkDetailQueryKey, invalidateLinkListAndSearchQueries } from "../queries";
import type { LinkDetail, LinkTodo, PatchLinkTodosResponse } from "../types";

import { isAxiosError } from "axios";

type LinkTodoEditMode = "view" | "edit";

type DraftPatch = Partial<Omit<TodoDraftEditorItem, "id">>;

const LINK_LISTS_QUERY_KEY = ["links", "list"] as const;
const REJECTED_TODO_MESSAGE = "이 액션은 저장할 수 없어요. 고치거나 지운 뒤 다시 저장해주세요.";

// A saved action that lost its title is refused like a new one: an action needs a title.
function requireSavedTitles(
  drafts: TodoDraftEditorItem[],
  saved: TodoDraftEditorItem[],
): TodoDraftEditorItem[] {
  const savedIds = new Set(saved.map((todo) => String(todo.id)));
  return drafts.map((draft) =>
    savedIds.has(String(draft.id)) && !draft.title.trim() && !draft.titleError
      ? { ...draft, titleError: TITLE_REQUIRED_ERROR }
      : draft,
  );
}

function useLinkTodoEdit({ linkId, todos }: { linkId: number; todos: LinkTodo[] }) {
  const queryClient = useQueryClient();
  const patchLinkTodosMutation = usePatchLinkTodosMutation(linkId);
  const toggleTodoCompletedMutation = useToggleTodoCompletedMutation();
  const [mode, setMode] = React.useState<LinkTodoEditMode>("view");
  const [drafts, setRenderedDrafts] = React.useState<TodoDraftEditorItem[]>([]);
  const [openTodoId, setOpenTodoId] = React.useState<TodoEditorId | null>(null);
  const [focusTodoId, setFocusTodoId] = React.useState<TodoEditorId | null>(null);
  const [saveError, setSaveError] = React.useState<"failed" | "rejected" | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const savedRef = React.useRef<SavedTodoDraft[]>([]);
  const missingUpdateIdsRef = React.useRef(new Set<TodoEditorId>());
  const draftsRef = React.useRef(drafts);
  const isSavingRef = React.useRef(false);
  const pendingDoneIdsRef = React.useRef(new Set<string>());
  const todosRef = React.useRef(todos);

  React.useLayoutEffect(() => {
    todosRef.current = todos;
  });

  const setDrafts = React.useCallback((next: TodoDraftEditorItem[]) => {
    draftsRef.current = next;
    setRenderedDrafts(next);
  }, []);

  const patchDraft = React.useCallback(
    (todoId: TodoEditorId, patch: DraftPatch) => {
      if (isSavingRef.current) return;
      setSaveError(null);
      setDrafts(
        draftsRef.current.map((draft) => {
          if (draft.id !== todoId) return draft;
          const next = { ...draft, ...patch, saveError: null };
          const saved = savedRef.current.find((todo) => todo.id === todoId);
          return { ...next, allowPast: saved ? !isTodoScheduleChanged(saved, next) : false };
        }),
      );
    },
    [setDrafts],
  );

  const startEdit = React.useCallback(
    (todoId: TodoEditorId) => {
      // A done toggle still on its way could roll back under the editor's snapshot.
      if (isSavingRef.current || pendingDoneIdsRef.current.has(String(todoId))) return;
      const saved = buildSavedTodoDrafts(todosRef.current);
      savedRef.current = saved;
      missingUpdateIdsRef.current.clear();
      setDrafts(saved);
      setOpenTodoId(todoId);
      setFocusTodoId(todoId);
      setSaveError(null);
      setMode("edit");
    },
    [setDrafts],
  );

  const addRow = React.useCallback(() => {
    if (isSavingRef.current) return;
    const empty = createEmptyTodoDraft();
    setSaveError(null);
    setDrafts([...draftsRef.current, empty]);
    setFocusTodoId(empty.id);
  }, [setDrafts]);

  const startAdd = React.useCallback(() => {
    if (isSavingRef.current) return;
    if (mode === "edit") {
      addRow();
      return;
    }
    const saved = buildSavedTodoDrafts(todosRef.current);
    const empty = createEmptyTodoDraft();
    savedRef.current = saved;
    missingUpdateIdsRef.current.clear();
    setDrafts([...saved, empty]);
    setOpenTodoId(null);
    setFocusTodoId(empty.id);
    setSaveError(null);
    setMode("edit");
  }, [addRow, mode, setDrafts]);

  const cancel = React.useCallback(() => {
    if (isSavingRef.current) return;
    setMode("view");
    setDrafts([]);
    setOpenTodoId(null);
    setFocusTodoId(null);
    setSaveError(null);
  }, [setDrafts]);

  const handleChangeTitle = React.useCallback(
    (todoId: TodoEditorId, title: string) => patchDraft(todoId, { title, titleError: null }),
    [patchDraft],
  );
  const handleChangeMode = React.useCallback(
    (todoId: TodoEditorId, nextMode: TodoEditorMode) =>
      patchDraft(todoId, { mode: nextMode, validationError: null, titleError: null }),
    [patchDraft],
  );
  const handleChangeWeekdays = React.useCallback(
    (todoId: TodoEditorId, selectedWeekdays: WeekdayValue[]) =>
      patchDraft(todoId, { selectedWeekdays, validationError: null }),
    [patchDraft],
  );
  const handleChangeDate = React.useCallback(
    (todoId: TodoEditorId, date: DateValue) => patchDraft(todoId, { date, validationError: null }),
    [patchDraft],
  );
  const handleChangeTime = React.useCallback(
    (todoId: TodoEditorId, time: TimeValue) => patchDraft(todoId, { time, validationError: null }),
    [patchDraft],
  );
  const handleChangeDone = React.useCallback(
    (todoId: TodoEditorId, done: boolean) => patchDraft(todoId, { done, validationError: null }),
    [patchDraft],
  );
  const handleRemove = React.useCallback(
    (todoId: TodoEditorId) => {
      if (isSavingRef.current) return;
      setSaveError(null);
      if (missingUpdateIdsRef.current.delete(todoId)) {
        savedRef.current = savedRef.current.filter((todo) => todo.id !== todoId);
      }
      setDrafts(draftsRef.current.filter((draft) => draft.id !== todoId));
    },
    [setDrafts],
  );

  const save = React.useCallback(async (): Promise<boolean> => {
    if (isSavingRef.current) return false;

    const checked = validateTodoDrafts(draftsRef.current);
    let current: TodoDraftEditorItem[] = requireSavedTitles(checked.todos, savedRef.current).map(
      (draft) => ({
        ...draft,
        validationError:
          draft.validationError ??
          (draft.done ? getLivePastError({ ...draft, done: false }) : null),
      }),
    );
    if (current.some((draft) => draft.titleError || draft.validationError)) {
      setSaveError(null);
      setDrafts(current);
      return false;
    }

    const plan = planTodoSave(savedRef.current, current);
    const { batch } = plan;
    const hasBatch = Boolean(
      batch.todosToCreate.length || batch.todosToUpdate.length || batch.todoIdsToDelete.length,
    );
    const hasCompletionChanges = () =>
      savedRef.current.some((todo) =>
        current.some((draft) => draft.id === todo.id && Boolean(draft.done) !== Boolean(todo.done)),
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
        const { data } = await patchLinkTodosMutation.mutateAsync(batch);
        batchPending = false;
        const result = applySavedBatch(savedRef.current, current, plan, data.todos);
        savedRef.current = result.nextSaved;
        current = result.nextDrafts;
        setDrafts(current);
        setOpenTodoId((id) => (id == null ? id : (result.createdIds.get(id) ?? id)));
        setFocusTodoId((id) => (id != null && result.createdIds.has(id) ? null : id));
      }

      const savedById = new Map(savedRef.current.map((todo) => [todo.id, todo]));
      for (const draft of current) {
        const todo = savedById.get(draft.id);
        const isCompleted = draft.done === true;
        if (!todo || Boolean(todo.done) === isCompleted) continue;
        await toggleTodoCompletedMutation.mutateAsync({
          payload: { isCompleted },
          todoId: draft.id,
        });
        savedRef.current = savedRef.current.map((saved) =>
          saved.id === draft.id ? { ...saved, done: isCompleted } : saved,
        );
      }
    } catch (error: unknown) {
      const detail = isAxiosError<PatchLinkTodosResponse>(error)
        ? error.response?.data?.error
        : null;
      const rejectedId = batchPending ? getRejectedTodoDraftId(plan, detail?.target) : undefined;
      if (rejectedId !== undefined && current.some((draft) => draft.id === rejectedId)) {
        failure = "rejected";
        if (detail?.code === "TODO_404_0003" && plan.updateDraftIds.includes(rejectedId)) {
          missingUpdateIdsRef.current.add(rejectedId);
        }
        setDrafts(
          current.map((draft) =>
            draft.id === rejectedId ? { ...draft, saveError: REJECTED_TODO_MESSAGE } : draft,
          ),
        );
      } else {
        failure = "failed";
      }
      reportError(error, { area: "link-detail-view:save-todos", extra: { linkId } });
    }

    await queryClient.invalidateQueries({ queryKey: getLinkDetailQueryKey(linkId) });
    void invalidateLinkListAndSearchQueries(queryClient);
    void queryClient.invalidateQueries({ queryKey: todoQueryKeys.lists() });
    isSavingRef.current = false;
    setIsSaving(false);
    if (failure) {
      setSaveError(failure);
      return false;
    }
    cancel();
    return true;
  }, [cancel, linkId, patchLinkTodosMutation, queryClient, setDrafts, toggleTodoCompletedMutation]);

  // The view card's checkbox saves right away and shows the new state before the answer.
  const toggleDone = React.useCallback(
    async (todoId: TodoEditorId, checked: boolean) => {
      const todoKey = String(todoId);
      if (pendingDoneIdsRef.current.has(todoKey)) return;
      pendingDoneIdsRef.current.add(todoKey);

      const queryKey = getLinkDetailQueryKey(linkId);
      const previousDetail = queryClient.getQueryData<LinkDetail>(queryKey);
      const setDone = (completedAt: string | null) =>
        queryClient.setQueryData<LinkDetail>(queryKey, (detail) =>
          detail
            ? {
                ...detail,
                todos: (detail.todos ?? []).map((todo) =>
                  String(todo.id) === todoKey
                    ? { ...todo, completed: checked, completedAt, done: checked }
                    : todo,
                ),
              }
            : detail,
        );

      setDone(checked ? new Date().toISOString() : null);
      try {
        const response = await toggleTodoCompletedMutation.mutateAsync({
          payload: { isCompleted: checked },
          todoId,
        });
        setDone(checked ? (response.data?.completedAt ?? null) : null);
        await queryClient.invalidateQueries({ queryKey });
        void queryClient.invalidateQueries({ queryKey: LINK_LISTS_QUERY_KEY });
      } catch (error: unknown) {
        if (previousDetail) queryClient.setQueryData(queryKey, previousDetail);
        reportError(error, {
          area: "link-detail-view:toggle-todo-completed",
          extra: { isCompleted: checked, linkId, todoId },
        });
      } finally {
        pendingDoneIdsRef.current.delete(todoKey);
      }
    },
    [linkId, queryClient, toggleTodoCompletedMutation],
  );

  return {
    mode,
    drafts,
    openTodoId,
    focusTodoId,
    saveError,
    isSaving,
    errorCount: countTodoDraftErrors(drafts),
    isDirty:
      mode === "edit" &&
      (hasUnsavedTodoChanges(savedRef.current, drafts) || drafts.some((draft) => draft.saveError)),
    startEdit,
    startAdd,
    cancel,
    save,
    toggleDone,
    setOpenTodoId,
    handleChangeTitle,
    handleChangeMode,
    handleChangeWeekdays,
    handleChangeDate,
    handleChangeTime,
    handleChangeDone,
    handleRemove,
  };
}

export { useLinkTodoEdit };
export type { LinkTodoEditMode };
