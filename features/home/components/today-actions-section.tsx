import * as React from "react";
import { View } from "react-native";

import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { getActions, toggleActionCompleted } from "@/features/actions/api";
import { actionQueryKeys } from "@/features/actions/queries";
import type {
  ActionListItem,
  CompleteActionRequest,
  GetActionsParams,
  GetActionsResponse,
} from "@/features/actions/types";
import { getLinkDetailQueryKey } from "@/features/links/queries";
import { reportError } from "@/lib/error-reporting";
import { useToastStore } from "@/stores/toast-store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { HOME_ACTIONS_PREVIEW, getHomePreviewStaleTime, homeQueryKeys } from "../queries";
import type { HomeSummary } from "../types";
import { HomeSection } from "./home-section";
import { TodayActionRow } from "./today-action-row";

import { useFocusEffect, useRouter } from "expo-router";

const TITLE = "오늘의 액션";
const DUE_ACTIONS = {
  isCompleted: false,
  reminderAt: "due",
  orderKey: "reminder_at",
  order: "asc",
} as const;
const WIDE_ACTIONS = { ...DUE_ACTIONS, size: 5 };
const MOBILE_ACTIONS = { ...DUE_ACTIONS, size: 3 };
const getPreviewKey = (params: GetActionsParams) =>
  [...actionQueryKeys.list(params), HOME_ACTIONS_PREVIEW] as const;

type ActionsPreview = {
  page: GetActionsResponse["data"];
  count?: number;
  sampledAt: number;
  doneIds: number[];
};

function TodayActionsSection({
  count,
  isWide,
  isRefreshing,
  renderAiReview,
}: {
  count?: number;
  isWide: boolean;
  isRefreshing: boolean;
  renderAiReview?: (inlineHeader: boolean) => React.ReactNode;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isWideWeb = process.env.EXPO_OS === "web" && isWide;
  const mutation = useMutation({
    mutationFn: async ({
      actionId,
      payload,
    }: {
      actionId: number;
      payload: CompleteActionRequest;
    }) => {
      const response = await toggleActionCompleted(actionId, payload);
      if (!response.success) throw new Error("Action completion could not be saved");
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: actionQueryKeys.lists(),
        predicate: ({ queryKey }) => queryKey.at(-1) !== HOME_ACTIONS_PREVIEW,
      });
    },
  });
  const pendingWrites = React.useRef(new Map<number, Promise<void>>());
  const params = isWide ? WIDE_ACTIONS : MOBILE_ACTIONS;
  const { data, isError, isFetching, refetch } = useQuery<ActionsPreview>({
    enabled: isWideWeb && count !== 0,
    gcTime: Infinity,
    queryKey: getPreviewKey(params),
    queryFn: async () => {
      await Promise.allSettled(pendingWrites.current.values());
      const response = await getActions(params);
      if (!response.success || !response.data) throw new Error("Today’s actions are unavailable");
      const summary = queryClient.getQueryState<HomeSummary>(homeQueryKeys.summary());
      return {
        page: response.data,
        count: summary?.status === "success" ? summary.data?.dueActionCount : undefined,
        sampledAt: Date.now(),
        doneIds: [],
      };
    },
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: getHomePreviewStaleTime(isWide),
  });

  const loadActions = React.useCallback(
    async (nextCount?: number) => {
      await Promise.allSettled(pendingWrites.current.values());
      if (nextCount === 0) {
        await queryClient.resetQueries({ queryKey: getPreviewKey(params), exact: true });
      } else {
        await refetch({ cancelRefetch: false });
      }
    },
    [params, queryClient, refetch],
  );
  const previous = React.useRef<{ isRefreshing: boolean; params?: GetActionsParams }>({
    isRefreshing: false,
  });
  React.useEffect(() => {
    if (isWideWeb) return;
    const shouldRefresh =
      previous.current.isRefreshing || (isWide && previous.current.params !== params);
    previous.current = { isRefreshing, params };
    if (isRefreshing) return;
    const hasPreview = queryClient.getQueryData(getPreviewKey(params)) !== undefined;
    if (shouldRefresh || (!hasPreview && count !== 0)) void loadActions(count);
  }, [count, isRefreshing, isWide, isWideWeb, loadActions, params, queryClient]);

  useFocusEffect(
    React.useCallback(() => {
      if (isWide || !queryClient.getQueryState(getPreviewKey(params))?.isInvalidated) return;
      void (async () => {
        await Promise.allSettled(pendingWrites.current.values());
        await queryClient.refetchQueries({ queryKey: homeQueryKeys.summary() });
        const summary = queryClient.getQueryState<HomeSummary>(homeQueryKeys.summary());
        await loadActions(summary?.status === "success" ? summary.data?.dueActionCount : undefined);
      })();
    }, [isWide, loadActions, params, queryClient]),
  );

  function setDone(id: number, done: boolean) {
    const queryKey = getPreviewKey(params);
    queryClient.setQueryData<ActionsPreview>(
      queryKey,
      (current) => {
        if (!current) return current;
        const doneIds = new Set(current.doneIds);
        if (done) doneIds.add(id);
        else doneIds.delete(id);
        return { ...current, doneIds: [...doneIds] };
      },
      { updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt },
    );
  }

  function handleToggle(action: ActionListItem, checked: boolean) {
    if (isRefreshing || isFetching || pendingWrites.current.has(action.id)) return;
    const wasDone = data?.doneIds.includes(action.id) ?? false;
    setDone(action.id, checked);
    const write = mutation
      .mutateAsync({ payload: { isCompleted: checked }, actionId: action.id })
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: getLinkDetailQueryKey(action.linkId) });
        void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
      })
      .catch((error: unknown) => {
        setDone(action.id, wasDone);
        reportError(error, { area: "home:toggle-action", extra: { actionId: action.id } });
        useToastStore.getState().showToast({
          title: "액션을 저장하지 못했어요.",
          description: "잠시 후 다시 시도해주세요.",
          variant: "error",
          sourceKey: "home-toggle-action",
        });
      })
      .finally(() => pendingWrites.current.delete(action.id));
    pendingWrites.current.set(action.id, write);
  }

  const paired = isWide && Boolean(renderAiReview);
  const listedActions = isWideWeb && count === 0 ? [] : (data?.page.contents ?? []);
  const sectionCount = isWideWeb ? count : data?.count;
  const hasMore = sectionCount === undefined ? data?.page.hasNext : sectionCount > params.size;
  const doneIds = new Set(data?.doneIds);
  const orderedRows = [
    ...listedActions.filter((action) => !doneIds.has(action.id)),
    ...listedActions.filter((action) => doneIds.has(action.id)),
  ];
  let actions: React.ReactNode = null;
  if (listedActions.length > 0 || (count !== 0 && (isError || !data))) {
    actions = (
      <HomeSection
        title={TITLE}
        introduction={
          sectionCount === undefined ? undefined : (
            <>
              오늘 확인해야할 액션이{" "}
              <Text className="font-bold text-foreground">{sectionCount}</Text>개 있어요!
            </>
          )
        }
        moreLabel="액션 전체"
        onMore={hasMore ? () => router.push("/actions") : undefined}
        isError={isError}
        inlineHeader={paired}
        showSeparator={!paired}
      >
        <View className="gap-2">
          {data
            ? orderedRows.map((action) => (
                <TodayActionRow
                  key={action.id}
                  action={action}
                  now={new Date(data.sampledAt)}
                  isWide={isWide}
                  done={doneIds.has(action.id)}
                  onToggle={(checked) => handleToggle(action, checked)}
                  onPress={() =>
                    isWide
                      ? router.replace({ pathname: "/home", params: { linkId: action.linkId } })
                      : router.push({ pathname: "/links/[id]", params: { id: action.linkId } })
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
  if (!isWide || !renderAiReview) return actions;
  if (!actions) return renderAiReview(false);
  return (
    <View className="gap-8 border-t border-border-soft pt-8 web:min-[1121px]:flex-row web:min-[1121px]:gap-9">
      <View className="min-w-0 web:min-[1121px]:flex-[1.16]">{actions}</View>
      <View className="min-w-0 web:min-[1121px]:flex-1">{renderAiReview(true)}</View>
    </View>
  );
}

export { TodayActionsSection };
