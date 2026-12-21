import * as React from "react";
import {
  AccessibilityInfo,
  type GestureResponderEvent,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";

import { Text } from "@/components/ui/text";
import { HomeEmptyState } from "@/features/imports/components/flow/home-empty-state";
import { getLinks } from "@/features/links/api";
import { getLinksQueryKey } from "@/features/links/queries";
import type { GetLinksParams } from "@/features/links/types";
import { useShellActions } from "@/features/navigation/hooks/use-shell-actions";
import { usePullToRefresh } from "@/lib/hooks/use-pull-to-refresh";
import { getListFilterKey, getListMemoryKey } from "@/lib/list-scroll-memory-rules";
import { QUERY_STALE_TIME_MS } from "@/lib/query-config";
import { useListMemoryStore } from "@/stores/list-memory";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { getHomePreviewStaleTime, isHomeQuery, useHomeSummaryQuery } from "../queries";
import { PAGE_LIMIT } from "./card-pager";
import { useFailedLinksSection } from "./failed-links-section";
import { FAVORITES_LIMIT, FavoritesSection, type FavoritesSectionProps } from "./favorites-section";
import {
  FORGOTTEN_LINKS_PREVIEW_PARAMS,
  ForgottenLinksSection,
  ForgottenLinksSkeleton,
} from "./forgotten-links-section";
import {
  FREQUENT_LINKS_PREVIEW_PARAMS,
  FrequentLinksSection,
  FrequentLinksSkeleton,
} from "./frequent-links-section";
import { HomeSkeleton } from "./home-skeleton";
import { RecentLinksSection } from "./recent-links-section";
import { TodayActionsSection } from "./today-actions-section";

import { useFocusEffect, useRouter } from "expo-router";

const ACCOUNT_LINKS = { size: 1, includeActions: false };
const FAVORITE_LINKS = { isFavorite: true, size: FAVORITES_LIMIT, includeActions: false };
const WEB_PULL_DISTANCE = 64;

function useHomeLinksQuery(params: GetLinksParams, enabled: boolean, isWide: boolean) {
  const isWeb = process.env.EXPO_OS === "web";
  const staleTime = getHomePreviewStaleTime(isWide);
  return useQuery({
    enabled,
    queryKey: getLinksQueryKey(params),
    queryFn: async () => {
      const response = await getLinks(params);
      if (!response.success || !response.data) {
        throw new Error("Home links are unavailable");
      }
      return response.data;
    },
    refetchOnMount: isWide && !isWeb ? "always" : true,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    ...(params === ACCOUNT_LINKS && staleTime === 0 ? {} : { staleTime }),
  });
}

function openWideNewLink() {
  window.dispatchEvent(
    new KeyboardEvent("keydown", { code: "KeyN", key: "n", altKey: true, bubbles: true }),
  );
}

function HomeScreen({ isWide }: { isWide: boolean }) {
  const router = useRouter();
  const shellActions = useShellActions();
  const queryClient = useQueryClient();
  const isWideWeb = process.env.EXPO_OS === "web" && isWide;
  const summaryQuery = useHomeSummaryQuery(isWideWeb);
  const summary = summaryQuery.isError ? undefined : summaryQuery.data;
  const useLists = summaryQuery.isFetched && summary === undefined;
  const accountLinks = useHomeLinksQuery(ACCOUNT_LINKS, useLists, isWide);
  const isEmpty = summary ? summary.linkCount === 0 : accountLinks.data?.isEmpty === true;
  const shouldLoadFavorites = !isEmpty && (useLists || (summary?.favoriteCount ?? 0) > 0);
  const favorites = useHomeLinksQuery(FAVORITE_LINKS, shouldLoadFavorites, isWide);
  const frequentCount = summary?.frequentLinkCount;
  const shouldLoadFrequent = useLists || (frequentCount ?? 0) > 0;
  const frequent = useHomeLinksQuery(FREQUENT_LINKS_PREVIEW_PARAMS, shouldLoadFrequent, isWide);
  const forgottenCount = summary?.forgottenLinkCount;
  const shouldLoadForgotten = useLists || (forgottenCount ?? 0) > 0;
  const forgotten = useHomeLinksQuery(FORGOTTEN_LINKS_PREVIEW_PARAMS, shouldLoadForgotten, isWide);
  const followingSectionsRef = React.useRef<View>(null);
  const recentTitleRef = React.useRef<React.ComponentRef<typeof Text>>(null);
  const handleFocusRecentSection = React.useCallback(() => {
    const title = recentTitleRef.current;
    if (!title) return;
    if (process.env.EXPO_OS === "web") {
      const heading = title as unknown as HTMLElement;
      heading.tabIndex = -1;
      heading.focus();
    } else {
      AccessibilityInfo.sendAccessibilityEvent(title as unknown as View, "focus");
    }
  }, []);
  const handleFocusAfterReview = React.useCallback(() => {
    if (process.env.EXPO_OS === "web" && isWide) {
      const sections = followingSectionsRef.current as unknown as HTMLElement | null;
      const heading = sections?.querySelector<HTMLElement>("h2, [role=heading][aria-level='2']");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus();
        return;
      }
    }
    handleFocusRecentSection();
  }, [handleFocusRecentSection, isWide]);
  const failedLinks = useFailedLinksSection({
    count: summary?.failedLinkCount,
    useListFallback: summaryQuery.isError,
    isWide,
    onFocusAdjacentSection: handleFocusAfterReview,
  });
  const links = shouldLoadFavorites ? (favorites.data?.contents ?? []) : [];
  const hasMoreFavorites = summary
    ? summary.favoriteCount > FAVORITES_LIMIT
    : Boolean(favorites.data?.hasNext);
  const { isRefreshing, handleRefresh } = usePullToRefresh(() =>
    Promise.allSettled([
      summaryQuery.refetch({ cancelRefetch: false }),
      ...(useLists ? [accountLinks.refetch({ cancelRefetch: false })] : []),
      ...(shouldLoadFavorites ? [favorites.refetch({ cancelRefetch: false })] : []),
      ...(shouldLoadFrequent ? [frequent.refetch({ cancelRefetch: false })] : []),
      ...(shouldLoadForgotten ? [forgotten.refetch({ cancelRefetch: false })] : []),
      ...(failedLinks.enabled ? [failedLinks.refetch({ cancelRefetch: false })] : []),
    ]),
  );
  const hasFocused = React.useRef(false);
  useFocusEffect(
    React.useCallback(() => {
      if (isWide && hasFocused.current) {
        if (isWideWeb) {
          void queryClient.refetchQueries(
            {
              type: "active",
              predicate: (query) =>
                isHomeQuery(query) &&
                (query.state.status === "error" || query.isStaleByTime(QUERY_STALE_TIME_MS)),
            },
            { cancelRefetch: false },
          );
        } else {
          handleRefresh();
        }
      }
      hasFocused.current = true;
    }, [handleRefresh, isWide, isWideWeb, queryClient]),
  );

  function handleMoreFavorites() {
    const { saveFilter, savePosition } = useListMemoryStore.getState();
    const memoryKey = getListMemoryKey("/links", isWide ? "wide" : "mobile");
    saveFilter(getListFilterKey(memoryKey, "favoriteOnly"), true);
    if (!isWide) {
      saveFilter(getListFilterKey(memoryKey, "folder"), "all");
      saveFilter(getListFilterKey(memoryKey, "searchQuery"), "");
    }
    savePosition(memoryKey, 0);
    router.push("/links");
  }

  const favoritesProps: FavoritesSectionProps = {
    links,
    isWide,
    isLoading: shouldLoadFavorites && !favorites.isFetched,
    isError:
      shouldLoadFavorites && (favorites.isError || (favorites.isPending && favorites.isFetched)),
    onMore: hasMoreFavorites ? handleMoreFavorites : undefined,
  };
  const isLoading = !summaryQuery.isFetched || (useLists && !accountLinks.isFetched);
  const settledContent = React.useRef<{ isEmpty: boolean; favorites: FavoritesSectionProps }>(null);
  React.useEffect(() => {
    if (!isLoading && (isEmpty || !favoritesProps.isLoading)) {
      settledContent.current = { isEmpty, favorites: favoritesProps };
    }
  });
  const previous = isLoading || favoritesProps.isLoading ? settledContent.current : null;
  const showEmpty = previous?.isEmpty ?? isEmpty;

  const scrollOffset = React.useRef(0);
  const pullStart = React.useRef<{ x: number; y: number } | null>(null);
  function handleTouchStart(event: GestureResponderEvent) {
    const { touches } = event.nativeEvent;
    pullStart.current =
      scrollOffset.current <= 0 && touches.length === 1
        ? { x: touches[0].pageX, y: touches[0].pageY }
        : null;
  }
  function handleTouchEnd(event: GestureResponderEvent) {
    const start = pullStart.current;
    pullStart.current = null;
    const touch = event.nativeEvent.changedTouches[0];
    if (start && touch) {
      const distance = touch.pageY - start.y;
      if (distance >= WEB_PULL_DISTANCE && distance > Math.abs(touch.pageX - start.x)) {
        handleRefresh();
      }
    }
  }
  const isMobileWeb = process.env.EXPO_OS === "web" && !isWide;

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName={
        isWide
          ? "grow px-6 py-7 web:min-[1121px]:pl-12 web:min-[1121px]:pr-10"
          : "grow px-[18px] pt-4 pb-20"
      }
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        !isWide && !isMobileWeb ? (
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
          />
        ) : undefined
      }
      onScroll={
        isMobileWeb
          ? (event) => {
              scrollOffset.current = event.nativeEvent.contentOffset.y;
            }
          : undefined
      }
      scrollEventThrottle={16}
      onTouchStart={isMobileWeb ? handleTouchStart : undefined}
      onTouchEnd={isMobileWeb ? handleTouchEnd : undefined}
      onTouchCancel={
        isMobileWeb
          ? () => {
              pullStart.current = null;
            }
          : undefined
      }
    >
      <Text
        variant="h1"
        accessibilityRole="header"
        className="absolute size-px overflow-hidden web:sr-only"
      >
        홈
      </Text>
      {isLoading && !previous ? (
        <View className="gap-8">
          <HomeSkeleton isWide={isWide} />
          <View className="web:min-[1121px]:pl-[25%]">
            <FrequentLinksSkeleton isWide={isWide} />
          </View>
          <View className="web:min-[1121px]:pl-[25%]">
            <ForgottenLinksSkeleton isWide={isWide} />
          </View>
        </View>
      ) : showEmpty ? (
        <HomeEmptyState
          className="flex-1 web:[&_[role=button]]:min-h-11"
          onAddLink={isWide ? openWideNewLink : shellActions?.openNewLink}
        />
      ) : (
        <View
          className="flex-1 gap-[26px] web:min-[769px]:gap-8 web:min-[769px]:[&>[data-testid=failed-links-section]]:border-t web:min-[769px]:[&>[data-testid=failed-links-section]]:border-border-soft web:min-[769px]:[&>[data-testid=failed-links-section]]:pt-8"
          testID="home-content"
        >
          <FavoritesSection {...(previous?.favorites ?? favoritesProps)} />
          <TodayActionsSection
            count={summary?.dueActionCount}
            isWide={isWide}
            isRefreshing={isRefreshing}
            renderAiReview={isWide ? failedLinks.renderSection : undefined}
          />
          <View
            ref={followingSectionsRef}
            className="gap-[26px] web:min-[769px]:gap-8"
          >
            {shouldLoadFrequent ? (
              <FrequentLinksSection
                links={frequent.data?.contents ?? []}
                hasMore={
                  frequentCount === undefined
                    ? Boolean(frequent.data?.hasNext)
                    : frequentCount > PAGE_LIMIT
                }
                isError={frequent.isError}
                isLoading={frequent.isPending}
                isWide={isWide}
                isRefreshing={isRefreshing}
              />
            ) : null}
            <ForgottenLinksSection
              links={shouldLoadForgotten ? (forgotten.data?.contents ?? []) : []}
              hasMore={
                forgottenCount === undefined
                  ? Boolean(forgotten.data?.hasNext)
                  : forgottenCount > PAGE_LIMIT
              }
              isError={shouldLoadForgotten && forgotten.isError}
              isLoading={shouldLoadForgotten && forgotten.isPending}
              isWide={isWide}
              isRefreshing={isRefreshing}
              onFocusNextSection={handleFocusRecentSection}
            />
            <RecentLinksSection
              count={summary?.recentLinkCount}
              titleRef={recentTitleRef}
              isWide={isWide}
              isRefreshing={isRefreshing}
            />
          </View>
          {isWide ? null : failedLinks.renderSection?.()}
        </View>
      )}
      {failedLinks.editor}
    </ScrollView>
  );
}

export { HomeScreen };
