import * as React from "react";
import { View } from "react-native";

import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { getLinkDetailQueryKey } from "@/features/links/queries";
import { getTodos } from "@/features/todos/api";
import { useToggleTodoCompletedMutation } from "@/features/todos/mutations";
import { todoQueryKeys } from "@/features/todos/queries";
import type { GetTodosParams, TodoListItem } from "@/features/todos/types";
import { reportError } from "@/lib/error-reporting";
import { useToastStore } from "@/stores/toast-store";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { homeQueryKeys } from "../queries";
import type { HomeSummary } from "../types";
import { HomeSection } from "./home-section";
import { TodayActionRow } from "./today-action-row";

import { useFocusEffect, useRouter } from "expo-router";

const TITLE = "오늘의 액션";
const DUE_TODOS = {
  isCompleted: false,
  reminderAt: "due",
  orderKey: "reminder_at",
  order: "asc",
} as const;
const WIDE_TODOS = { ...DUE_TODOS, size: 5 };
const MOBILE_TODOS = { ...DUE_TODOS, size: 3 };
const getPreviewKey = (params: GetTodosParams) => [...todoQueryKeys.list(params), "home"] as const;

function TodayActionsSection({
  count,
  isWide,
  isRefreshing,
  aiReview,
}: {
  count?: number;
  isWide: boolean;
  isRefreshing: boolean;
  aiReview?: React.ReactNode;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const mutation = useToggleTodoCompletedMutation();
  const pendingWrites = React.useRef(new Map<number, Promise<void>>());
  const params = isWide ? WIDE_TODOS : MOBILE_TODOS;
  const { data, isError, isFetching, refetch } = useQuery({
    enabled: false,
    queryKey: getPreviewKey(params),
    queryFn: async () => {
      const response = await getTodos(params);
      if (!response.success || !response.data) throw new Error("Today’s actions are unavailable");
      const summary = queryClient.getQueryState<HomeSummary>(homeQueryKeys.summary());
      return {
        page: response.data,
        count: summary?.status === "success" ? summary.data?.dueTodoCount : undefined,
        sampledAt: Date.now(),
      };
    },
    retry: false,
  });

  const loadActions = React.useCallback(async () => {
    await Promise.allSettled(pendingWrites.current.values());
    await refetch({ cancelRefetch: false });
  }, [refetch]);
  const shouldLoad = count !== 0;
  React.useEffect(() => {
    if (shouldLoad && !isRefreshing) void loadActions();
  }, [isRefreshing, loadActions, params, shouldLoad]);

  useFocusEffect(
    React.useCallback(() => {
      if (isWide || !queryClient.getQueryState(getPreviewKey(params))?.isInvalidated) return;
      void (async () => {
        await Promise.allSettled(pendingWrites.current.values());
        await queryClient.refetchQueries({ queryKey: homeQueryKeys.summary() });
        const summary = queryClient.getQueryState<HomeSummary>(homeQueryKeys.summary());
        if (summary?.status !== "success" || summary.data?.dueTodoCount !== 0) {
          await loadActions();
        }
      })();
    }, [isWide, loadActions, params, queryClient]),
  );

  const [completion, setCompletion] = React.useState({ data, doneIds: new Set<number>() });
  if (completion.data !== data) {
    setCompletion({ data, doneIds: new Set() });
  }

  function setDone(id: number, done: boolean) {
    setCompletion((current) => {
      const doneIds = new Set(current.doneIds);
      if (done) doneIds.add(id);
      else doneIds.delete(id);
      return { ...current, doneIds };
    });
  }

  function handleToggle(todo: TodoListItem, checked: boolean) {
    if (isRefreshing || isFetching || pendingWrites.current.has(todo.id)) return;
    const wasDone = completion.doneIds.has(todo.id);
    setDone(todo.id, checked);
    const write = mutation
      .mutateAsync({ payload: { isCompleted: checked }, todoId: todo.id })
      .then((response) => {
        if (!response.success) throw new Error("Action completion could not be saved");
        void queryClient.invalidateQueries({ queryKey: getLinkDetailQueryKey(todo.linkId) });
        void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
      })
      .catch((error: unknown) => {
        setDone(todo.id, wasDone);
        reportError(error, { area: "home:toggle-action", extra: { todoId: todo.id } });
        useToastStore.getState().showToast({
          title: "액션을 저장하지 못했어요.",
          description: "잠시 후 다시 시도해주세요.",
          variant: "error",
          sourceKey: "home-toggle-action",
        });
      })
      .finally(() => pendingWrites.current.delete(todo.id));
    pendingWrites.current.set(todo.id, write);
  }

  const paired = isWide && Boolean(aiReview);
  const todos = data?.page.contents ?? [];
  const sectionCount = data?.count;
  const hasMore = sectionCount === undefined ? data?.page.hasNext : sectionCount > params.size;
  const orderedRows = [
    ...todos.filter((todo) => !completion.doneIds.has(todo.id)),
    ...todos.filter((todo) => completion.doneIds.has(todo.id)),
  ];
  let actions: React.ReactNode = null;
  if (shouldLoad && (isError || !data || todos.length > 0)) {
    actions = (
      <HomeSection
        title={TITLE}
        count={sectionCount}
        introduction={
          sectionCount === undefined ? undefined : (
            <>
              오늘 확인해야할 액션이{" "}
              <Text className="font-bold text-foreground">{sectionCount}</Text>개 있어요!
            </>
          )
        }
        moreLabel="액션 전체"
        onMore={hasMore ? () => router.push("/todos") : undefined}
        isError={isError}
        showSeparator={!paired}
      >
        <View className="gap-2">
          {data
            ? orderedRows.map((todo) => (
                <TodayActionRow
                  key={todo.id}
                  todo={todo}
                  now={new Date(data.sampledAt)}
                  isWide={isWide}
                  done={completion.doneIds.has(todo.id)}
                  onToggle={(checked) => handleToggle(todo, checked)}
                  onPress={() =>
                    isWide
                      ? router.replace({ pathname: "/home", params: { linkId: todo.linkId } })
                      : router.push({ pathname: "/links/[id]", params: { id: todo.linkId } })
                  }
                />
              ))
            : Array.from({ length: params.size }, (_, index) => (
                <Skeleton
                  key={index}
                  className="h-11 rounded-lg"
                />
              ))}
        </View>
      </HomeSection>
    );
  }
  if (!paired) return actions;
  if (!actions) return aiReview;
  return (
    <View className="gap-6 border-t border-border-soft pt-6 web:min-[1121px]:flex-row">
      <View className="min-w-0 flex-[3] web:min-[1121px]:[&>[role=region]>div:first-child]:w-full web:min-[1121px]:[&>[role=region]]:flex-col">
        {actions}
      </View>
      <View className="min-w-0 flex-[2]">{aiReview}</View>
    </View>
  );
}

export { TodayActionsSection };
