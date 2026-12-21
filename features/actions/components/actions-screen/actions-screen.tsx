import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { ListSearchField } from "@/components/layout/list-search-field";
import { PageHeader } from "@/components/layout/page-header";
import { ActivityIndicator } from "@/components/ui/activity-indicator";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadErrorState } from "@/components/ui/load-error-state";
import { Text } from "@/components/ui/text";
import { getLinkDetailQueryKey } from "@/features/links/queries";
import type { LinkDetail } from "@/features/links/types";
import { reportError } from "@/lib/error-reporting";
import { useGridColumns } from "@/lib/hooks/use-grid-columns";
import {
  useListMemoryKey,
  useListScrollMemory,
  useRememberedState,
} from "@/lib/hooks/use-list-scroll-memory";
import { usePullToRefresh } from "@/lib/hooks/use-pull-to-refresh";
import { useListSearch } from "@/stores/list-search";
import { useQueryClient } from "@tanstack/react-query";

import { formatActionSchedule } from "../../lib/action-schedule-label";
import {
  type ActionStatusFilter,
  type ActionStatusSection,
  applyToggleToCounts,
  deriveActionStatus,
  getActionStatus,
  getDefaultActionSort,
  groupActionsByStatus,
  isInStatusFilter,
  readActionSort,
  readActionStatusFilter,
  resolveActionSortOnStatusChange,
  toActionListParams,
} from "../../lib/action-status";
import { useToggleActionCompletedMutation } from "../../mutations";
import { actionQueryKeys, useActionCountsQuery, useActionPagesQuery } from "../../queries";
import type { ActionCounts, ActionListItem } from "../../types";
import { ActionItem } from "../action-item/action-item";
import { ActionFilterRow } from "./action-filter-row";

import { type Href, useRouter } from "expo-router";
import { CheckSquare } from "lucide-react-native";

type ActionsScreenMode = "mobile" | "wide";

const ACTION_GRID_GAP = 12;
const ACTION_MIN_CARD_WIDTH = 240;

function useActionsScreenState(mode: ActionsScreenMode) {
  const { actionQuery, setActionQuery } = useListSearch();
  const memoryKey = useListMemoryKey(mode);
  const [storedStatus, setStoredStatus] = useRememberedState<unknown>(memoryKey, "status", "all");
  const status = readActionStatusFilter(storedStatus);
  const [storedSort, setSort] = useRememberedState<unknown>(
    memoryKey,
    "sort",
    getDefaultActionSort(status),
  );
  const sort = React.useMemo(() => readActionSort(storedSort, status), [status, storedSort]);
  const actionsQuery = useActionPagesQuery({
    ...toActionListParams(status, sort),
    query: actionQuery.trim() || undefined,
    size: 100,
  });
  const countsQuery = useActionCountsQuery();
  const actions = React.useMemo(
    () => actionsQuery.data?.pages.flatMap((page) => page.contents) ?? [],
    [actionsQuery.data],
  );
  // Refresh "now" whenever the list changes, so the fallback status check stays consistent.
  const nowMs = React.useMemo(() => Date.now(), [actions]); // eslint-disable-line react-hooks/exhaustive-deps
  // A checked action leaves a status list at once, before the server list comes back.
  const visibleActions = React.useMemo(
    () => actions.filter((action) => isInStatusFilter(getActionStatus(action, nowMs), status)),
    [nowMs, status, actions],
  );
  const sections = React.useMemo(
    () => (status === "all" ? groupActionsByStatus(visibleActions, nowMs) : null),
    [nowMs, status, visibleActions],
  );

  const handleStatusChange = React.useCallback(
    (next: ActionStatusFilter) => {
      setStoredStatus(next);
      setSort(resolveActionSortOnStatusChange(status, next, sort));
    },
    [setSort, setStoredStatus, sort, status],
  );

  const { isRefreshing, handleRefresh } = usePullToRefresh(() =>
    Promise.allSettled([actionsQuery.refetch(), countsQuery.refetch()]),
  );
  const { scrollViewRef, scrollViewProps, resetToTop } = useListScrollMemory({
    memoryKey,
    contentKey: [status, sort.key, sort.direction, actionQuery.trim()].join("|"),
    isLoading: actionsQuery.isLoading,
    hasContent: visibleActions.length > 0,
  });
  const conditionKey = [status, sort.key, sort.direction, actionQuery.trim()].join("|");
  const previousCondition = React.useRef(conditionKey);
  const pendingConditionReset = React.useRef(false);
  React.useLayoutEffect(() => {
    if (previousCondition.current === conditionKey) return;
    previousCondition.current = conditionKey;
    pendingConditionReset.current = true;
    resetToTop();
  }, [conditionKey, resetToTop]);
  React.useLayoutEffect(() => {
    if (!pendingConditionReset.current || actionsQuery.isLoading) return;
    const frame = requestAnimationFrame(() => {
      resetToTop();
      pendingConditionReset.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [conditionKey, resetToTop, actionsQuery.isLoading]);
  const [viewportHeight, setViewportHeight] = React.useState(0);
  const [contentHeight, setContentHeight] = React.useState(0);
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = actionsQuery;
  React.useEffect(() => {
    if (
      viewportHeight > 0 &&
      contentHeight > 0 &&
      contentHeight <= viewportHeight &&
      hasNextPage &&
      !isFetching &&
      !isFetchNextPageError
    ) {
      void fetchNextPage();
    }
  }, [contentHeight, viewportHeight, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);
  const paginationScrollProps = {
    ...scrollViewProps,
    onLayout: (event: Parameters<typeof scrollViewProps.onLayout>[0]) => {
      scrollViewProps.onLayout(event);
      setViewportHeight(event.nativeEvent.layout.height);
    },
    onContentSizeChange: (width: number, height: number) => {
      scrollViewProps.onContentSizeChange(width, height);
      setContentHeight(height);
    },
  };

  return {
    counts: countsQuery.data ?? null,
    conditionKey,
    handleRefresh,
    handleRetry: () => {
      void actionsQuery.refetch();
    },
    handleSortChange: setSort,
    handleStatusChange,
    isLoadError: actionsQuery.isError && !actionsQuery.data,
    isLoading: actionsQuery.isLoading,
    isRefreshing,
    isRetrying: actionsQuery.isFetching,
    query: actionQuery,
    setQuery: setActionQuery,
    hasNextPage: actionsQuery.hasNextPage,
    isFetchingNextPage: actionsQuery.isFetchingNextPage,
    isFetchNextPageError: actionsQuery.isFetchNextPageError,
    fetchNextPage: actionsQuery.fetchNextPage,
    nowMs,
    scrollViewProps: paginationScrollProps,
    scrollViewRef,
    sections,
    sort,
    status,
    visibleActions,
  };
}

function useToggleHandler() {
  const queryClient = useQueryClient();
  const toggleMutation = useToggleActionCompletedMutation();

  const handleToggle = React.useCallback(
    async (action: ActionListItem, nextChecked: boolean) => {
      try {
        const response = await toggleMutation.mutateAsync({
          payload: { isCompleted: nextChecked },
          actionId: action.id,
        });

        const nowMs = Date.now();
        const completedAt = nextChecked
          ? (response.data?.completedAt ?? new Date(nowMs).toISOString())
          : null;
        const fromStatus = getActionStatus(action, nowMs);
        const nextStatus = deriveActionStatus({ ...action, completedAt }, nowMs);

        queryClient.setQueriesData<{
          contents?: ActionListItem[];
          pages?: { contents: ActionListItem[] }[];
          [key: string]: unknown;
        }>({ queryKey: actionQueryKeys.lists() }, (data) => {
          if (data?.pages)
            return {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                contents: page.contents.map((t) =>
                  t.id === action.id ? { ...t, completedAt, status: nextStatus } : t,
                ),
              })),
            };
          if (!data?.contents) return data;
          return {
            ...data,
            contents: data.contents.map((t) =>
              t.id === action.id ? { ...t, completedAt, status: nextStatus } : t,
            ),
          };
        });
        queryClient.setQueryData<ActionCounts>(actionQueryKeys.counts(), (current) =>
          current ? applyToggleToCounts(current, fromStatus, nextStatus) : current,
        );

        queryClient.setQueryData<LinkDetail>(getLinkDetailQueryKey(action.linkId), (current) => {
          if (!current) return current;
          return {
            ...current,
            actions: (current.actions ?? []).map((t) =>
              String(t.id) === String(action.id)
                ? { ...t, completed: nextChecked, completedAt, done: nextChecked }
                : t,
            ),
          };
        });
        // The writes above also mark the lists of the other statuses fresh, which would keep e.g. the
        // 완료 list without the action just completed. Invalidate after them: the list on screen
        // (and the counts) refetch, the others refetch when their status is opened.
        void queryClient.invalidateQueries({ queryKey: actionQueryKeys.lists() });
        // Link cards show action counts, so the link lists change with the action.
        void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
      } catch (error: unknown) {
        reportError(error, {
          area: "actions-screen:toggle",
          extra: { isCompleted: nextChecked, actionId: action.id },
        });
      }
    },
    [queryClient, toggleMutation],
  );

  return handleToggle;
}

function ActionDisplayItem({
  className,
  action,
  nowMs,
  onToggle,
  onPress,
}: {
  className?: string;
  action: ActionListItem;
  nowMs: number;
  onToggle: (action: ActionListItem, nextChecked: boolean) => void;
  onPress: (action: ActionListItem) => void;
}) {
  const done = Boolean(action.completedAt);
  // The card's 지남 is the same as on the link detail: a past reminder, or a repeat past its
  // end date. The section and the status chips still follow the server's status.
  const schedule = formatActionSchedule(action, nowMs);

  return (
    <ActionItem
      className={className}
      variant="display"
      text={action.title}
      done={done}
      overdue={schedule.overdue}
      reminderLabel={schedule.label}
      scheduleKind={schedule.kind}
      linkUrl={action.linkUrl}
      linkTitle={action.linkTitle}
      linkThumbnailUrl={action.linkThumbnailUrl}
      linkFaviconUrl={action.linkFaviconUrl}
      onToggle={(nextChecked) => onToggle(action, nextChecked)}
      onPress={() => onPress(action)}
    />
  );
}

function SectionHeader({ emoji, label, count }: { emoji: string; label: string; count: number }) {
  return (
    <View className="flex-row items-center gap-2">
      <Text className="text-base font-bold text-foreground">{`${emoji} ${label}`}</Text>
      <View className="rounded-full bg-muted px-2 py-0.5">
        <Text className="text-xs font-semibold text-muted-foreground">{count}</Text>
      </View>
    </View>
  );
}

type ActionListProps = {
  actions: ActionListItem[];
  nowMs: number;
  onToggle: (action: ActionListItem, nextChecked: boolean) => void;
  onPress: (action: ActionListItem) => void;
};

function WideActionGrid({ actions, nowMs, onToggle, onPress }: ActionListProps) {
  const { itemStyle, onLayout } = useGridColumns({
    gap: ACTION_GRID_GAP,
    minItemWidth: ACTION_MIN_CARD_WIDTH,
  });

  return (
    <View
      className="w-full flex-row flex-wrap"
      style={{ gap: ACTION_GRID_GAP }}
      testID="action-grid"
      onLayout={onLayout}
    >
      {actions.map((action) => (
        <View
          key={action.id}
          style={itemStyle}
        >
          <ActionDisplayItem
            className="grow"
            nowMs={nowMs}
            onPress={onPress}
            onToggle={onToggle}
            action={action}
          />
        </View>
      ))}
    </View>
  );
}

function MobileActionList({ actions, nowMs, onToggle, onPress }: ActionListProps) {
  return (
    <View className="gap-3">
      {actions.map((action) => (
        <ActionDisplayItem
          key={action.id}
          nowMs={nowMs}
          onPress={onPress}
          onToggle={onToggle}
          action={action}
        />
      ))}
    </View>
  );
}

/** The list area: loading, error, empty, 전체's status sections, or one list for a status. */
function ActionsListBody({
  isLoading,
  isLoadError,
  isRetrying,
  onRetry,
  sections,
  actions,
  List,
  searchActive,
  ...listProps
}: Omit<ActionListProps, "actions"> & {
  isLoading: boolean;
  isLoadError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  sections: ActionStatusSection[] | null;
  actions: ActionListItem[];
  List: React.ComponentType<ActionListProps>;
  searchActive: boolean;
}) {
  if (isLoading) {
    return (
      <View className="items-center gap-2 py-12">
        <ActivityIndicator
          size="large"
          className="py-2"
        />
        {searchActive ? <Text>검색 중…</Text> : null}
      </View>
    );
  }
  if (isLoadError) {
    return (
      <LoadErrorState
        title={searchActive ? "액션 검색 결과를 불러오지 못했어요" : "액션을 불러오지 못했어요"}
        isRetrying={isRetrying}
        onRetry={onRetry}
      />
    );
  }
  if (actions.length === 0) {
    return (
      <EmptyState
        emoji="✅"
        title={searchActive ? "일치하는 액션이 없어요" : "해당하는 액션이 없어요"}
        description={searchActive ? undefined : "다른 필터를 선택해보세요."}
      />
    );
  }
  if (!sections) {
    return (
      <List
        actions={actions}
        {...listProps}
      />
    );
  }
  return (
    <View className="gap-6">
      {sections.map((section) => (
        <View
          key={section.status}
          className="gap-3"
        >
          <SectionHeader
            emoji={section.emoji}
            label={section.label}
            count={section.actions.length}
          />
          <List
            actions={section.actions}
            {...listProps}
          />
        </View>
      ))}
    </View>
  );
}

function WideActionsScreen() {
  const router = useRouter();
  const state = useActionsScreenState("wide");
  const handleToggle = useToggleHandler();
  const handleActionPress = React.useCallback(
    (action: ActionListItem) => {
      router.replace(`/actions?linkId=${action.linkId}` as Href);
    },
    [router],
  );

  return (
    <ScrollView
      ref={state.scrollViewRef}
      {...state.scrollViewProps}
      className="flex-1 web:[overflow-anchor:none]"
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
      onScroll={(event) => {
        state.scrollViewProps.onScroll?.(event);
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        if (
          contentOffset.y + layoutMeasurement.height >= contentSize.height - 100 &&
          state.hasNextPage &&
          !state.isFetchingNextPage &&
          !state.isFetchNextPageError
        )
          void state.fetchNextPage();
      }}
    >
      <PageHeader
        title="액션"
        icon={CheckSquare}
        meta={state.counts ? `${state.counts.all}개` : undefined}
      />
      <View className="gap-5 px-6 pb-10 pt-4 md:pt-0">
        <ListSearchField
          variant="wide-list"
          placeholder="액션 검색"
          value={state.query}
          onChange={state.setQuery}
        />
        <ActionFilterRow
          counts={state.counts}
          coverMode="content"
          sort={state.sort}
          status={state.status}
          testID="action-filter-row"
          onSortChange={state.handleSortChange}
          onStatusChange={state.handleStatusChange}
        />
        <ActionsListBody
          List={WideActionGrid}
          searchActive={Boolean(state.query.trim())}
          isLoadError={state.isLoadError}
          isLoading={state.isLoading}
          isRetrying={state.isRetrying}
          nowMs={state.nowMs}
          sections={state.sections}
          actions={state.visibleActions}
          onPress={handleActionPress}
          onRetry={state.handleRetry}
          onToggle={handleToggle}
        />
        {state.isFetchNextPageError ? (
          <LoadErrorState
            title="액션 검색 결과를 불러오지 못했어요"
            onRetry={() => void state.fetchNextPage()}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

function MobileActionsScreen() {
  const router = useRouter();
  const state = useActionsScreenState("mobile");
  const handleToggle = useToggleHandler();
  const handleActionPress = React.useCallback(
    (action: ActionListItem) => {
      router.push(`/links/${action.linkId}` as Href);
    },
    [router],
  );

  return (
    <ScrollView
      key={state.conditionKey}
      ref={state.scrollViewRef}
      {...state.scrollViewProps}
      className="flex-1 web:[overflow-anchor:none]"
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
      onScroll={(event) => {
        state.scrollViewProps.onScroll?.(event);
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        if (
          contentOffset.y + layoutMeasurement.height >= contentSize.height - 100 &&
          state.hasNextPage &&
          !state.isFetchingNextPage &&
          !state.isFetchNextPageError
        )
          void state.fetchNextPage();
      }}
      refreshControl={
        <RefreshControl
          refreshing={state.isRefreshing}
          onRefresh={state.handleRefresh}
        />
      }
    >
      <View className="gap-5 px-4 pb-24 pt-4">
        <ActionFilterRow
          counts={state.counts}
          coverMode="fill"
          sort={state.sort}
          status={state.status}
          testID="action-filter-row"
          onSortChange={state.handleSortChange}
          onStatusChange={state.handleStatusChange}
        />
        <ActionsListBody
          List={MobileActionList}
          searchActive={Boolean(state.query.trim())}
          isLoadError={state.isLoadError}
          isLoading={state.isLoading}
          isRetrying={state.isRetrying}
          nowMs={state.nowMs}
          sections={state.sections}
          actions={state.visibleActions}
          onPress={handleActionPress}
          onRetry={state.handleRetry}
          onToggle={handleToggle}
        />
        {state.isFetchNextPageError ? (
          <LoadErrorState
            title="액션 검색 결과를 불러오지 못했어요"
            onRetry={() => void state.fetchNextPage()}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

function ActionsScreen({ mode }: { mode: ActionsScreenMode }) {
  if (mode === "wide") {
    return <WideActionsScreen />;
  }
  return <MobileActionsScreen />;
}

export { ActionsScreen };
export type { ActionsScreenMode };
