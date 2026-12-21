import { homeQueryKeys } from "@/features/home/queries";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { createAction, deleteAction, toggleActionCompleted } from "./api";
import { actionQueryKeys } from "./queries";
import type { CompleteActionRequest, CreateActionRequest } from "./types";

function useInvalidateActionLists() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: actionQueryKeys.lists() });
}

function useCreateActionMutation() {
  const invalidateActionLists = useInvalidateActionLists();
  return useMutation({
    mutationFn: (payload: CreateActionRequest) => createAction(payload),
    onSuccess: () => {
      void invalidateActionLists();
    },
  });
}

function useDeleteActionMutation() {
  const invalidateActionLists = useInvalidateActionLists();
  return useMutation({
    mutationFn: (actionId: number | string) => deleteAction(actionId),
    onSuccess: () => {
      void invalidateActionLists();
    },
  });
}

function useToggleActionCompletedMutation() {
  const queryClient = useQueryClient();
  const invalidateActionLists = useInvalidateActionLists();
  return useMutation({
    mutationFn: ({
      payload,
      actionId,
    }: {
      actionId: number | string;
      payload: CompleteActionRequest;
    }) => toggleActionCompleted(actionId, payload),
    onSuccess: () => {
      void invalidateActionLists();
      void queryClient.invalidateQueries({
        queryKey: homeQueryKeys.summary(),
        refetchType: "none",
      });
    },
  });
}

export { useCreateActionMutation, useDeleteActionMutation, useToggleActionCompletedMutation };
