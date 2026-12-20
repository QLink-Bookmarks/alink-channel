import * as React from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { LoadErrorState } from "@/components/ui/load-error-state";
import { PaginationFooter } from "@/components/ui/pagination-footer";
import { Text } from "@/components/ui/text";
import { LinkCardGrid } from "@/features/links/components/link-card-grid/link-card-grid";
import { useLinkCardSize } from "@/features/links/hooks/use-link-card-size";
import { getLinkCardPageSize } from "@/features/links/lib/link-card-size";
import { useLinkPagesQuery } from "@/features/links/queries";
import type { GetLinksParams } from "@/features/links/types";
import { getBackHref } from "@/features/navigation/routes";
import { useCursorPagination } from "@/lib/hooks/use-cursor-pagination";
import { usePullToRefresh } from "@/lib/hooks/use-pull-to-refresh";

import { RECENT_LINKS_PARAMS, RECENT_LINKS_TITLE } from "./recent-links-section";

import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native/icons";

type HomeLinkListScreenProps = {
  title: string;
  introduction?: string;
  basePath: string;
  params: Omit<GetLinksParams, "cursor" | "size">;
};

function HomeLinkListScreen({ title, introduction, basePath, params }: HomeLinkListScreenProps) {
  const router = useRouter();
  const { linkId } = useLocalSearchParams<{ linkId?: string }>();
  const { isWideView, linkCardSize } = useLinkCardSize();
  const query = useLinkPagesQuery({
    ...params,
    size: getLinkCardPageSize(linkCardSize, isWideView),
  });
  const scrollRef = React.useRef<ScrollView>(null);
  const pagination = useCursorPagination(query, {
    scroll: { contentKey: basePath, ref: scrollRef },
  });
  const { isRefreshing, handleRefresh } = usePullToRefresh(query.refetch);

  function handleBack() {
    if (router.canGoBack()) router.back();
    else router.replace(getBackHref(basePath) as Href);
  }

  return (
    <ScrollView
      ref={scrollRef}
      {...pagination.scrollViewProps}
      className="flex-1"
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
        />
      }
    >
      <View className="gap-5 px-4 pb-24 pt-4 md:px-6 md:pb-6">
        <View className="flex-row items-center gap-2">
          <IconButton
            accessibilityLabel="뒤로"
            icon={ChevronLeft}
            variant="ghost"
            onPress={handleBack}
          />
          {isWideView || introduction ? (
            <View className="min-w-0 flex-1 gap-1">
              {isWideView ? (
                <Text
                  variant="h1"
                  className="text-left text-3xl"
                >
                  {title}
                </Text>
              ) : null}
              {introduction ? (
                <Text className="text-sm text-muted-foreground">{introduction}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
        {query.isError && !query.data ? (
          <LoadErrorState
            title="링크를 불러오지 못했어요"
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : query.isSuccess && !query.hasNextPage && query.links.length === 0 ? (
          <EmptyState
            emoji="📭"
            title="아직 링크가 없어요"
          />
        ) : (
          <LinkCardGrid
            links={query.links}
            isLoading={query.isPending}
            skeletonCount={8}
            activeLinkId={linkId ? Number(linkId) : undefined}
            onCardPress={(item) => {
              if (isWideView) router.replace(`${basePath}?linkId=${item.id}` as Href);
              else router.push(`/links/${item.id}`);
            }}
          />
        )}
        <PaginationFooter
          isLoading={query.isFetchingNextPage}
          isError={query.isFetchNextPageError}
          onRetry={pagination.retryNextPage}
          errorTitle="링크를 불러오지 못했어요"
        />
      </View>
    </ScrollView>
  );
}

function RecentLinksScreen() {
  return (
    <HomeLinkListScreen
      title={RECENT_LINKS_TITLE}
      basePath="/home/recent"
      params={RECENT_LINKS_PARAMS}
    />
  );
}

export { HomeLinkListScreen, RecentLinksScreen };
