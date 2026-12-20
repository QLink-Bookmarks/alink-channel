import { homeQueryKeys } from "@/features/home/queries";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { createTodo, deleteTodo, toggleTodoCompleted } from "./api";
import { todoQueryKeys } from "./queries";
import type { CompleteTodoRequest, CreateTodoRequest } from "./types";

function useInvalidateTodoLists() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: todoQueryKeys.lists() });
}

function useCreateTodoMutation() {
  const invalidateTodoLists = useInvalidateTodoLists();
  return useMutation({
    mutationFn: (payload: CreateTodoRequest) => createTodo(payload),
    onSuccess: () => {
      void invalidateTodoLists();
    },
  });
}

function useDeleteTodoMutation() {
  const invalidateTodoLists = useInvalidateTodoLists();
  return useMutation({
    mutationFn: (todoId: number | string) => deleteTodo(todoId),
    onSuccess: () => {
      void invalidateTodoLists();
    },
  });
}

function useToggleTodoCompletedMutation() {
  const queryClient = useQueryClient();
  const invalidateTodoLists = useInvalidateTodoLists();
  return useMutation({
    mutationFn: ({ payload, todoId }: { todoId: number | string; payload: CompleteTodoRequest }) =>
      toggleTodoCompleted(todoId, payload),
    onSuccess: () => {
      void invalidateTodoLists();
      void queryClient.invalidateQueries({
        queryKey: homeQueryKeys.summary(),
        refetchType: "none",
      });
    },
  });
}

export { useCreateTodoMutation, useDeleteTodoMutation, useToggleTodoCompletedMutation };
