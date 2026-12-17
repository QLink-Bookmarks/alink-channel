import * as React from "react";
import { View } from "react-native";

import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { getLinkDetail, getLinks } from "@/features/links/api";
import { getLinksQueryKey } from "@/features/links/queries";
import { useQuery } from "@tanstack/react-query";

import { savedAgo } from "../lib/saved-ago";
import { getHomePreviewStaleTime } from "../queries";
import { CardPager, PAGE_LIMIT } from "./card-pager";
import { HomeLinkCard } from "./home-link-card";
import { HomeSection, type HomeSectionProps } from "./home-section";

import { useRouter } from "expo-router";

const RECENT_LINKS_TITLE = "최근에 저장한 링크";
const RECENT_LINKS_PARAMS = { isRecent: true, orderKey: "created_at", order: "desc" } as const;
const PREVIEW_PARAMS = { ...RECENT_LINKS_PARAMS, size: PAGE_LIMIT, includeTodos: false };

async function getRecentPreview() {
  const { success, data } = await getLinks(PREVIEW_PARAMS);
  if (!success || !data) throw new Error("Recent links are unavailable");
  const sampledAt = Date.now();
  const links = data.contents.slice(0, PAGE_LIMIT);
  const details = await Promise.allSettled(
    links.map((link) => (link.status === "G" ? null : getLinkDetail(link.id))),
  );
  return {
    hasNext: data.hasNext,
    cards: links.map((link, index) => {
      const detail = details[index];
      const data = detail.status === "fulfilled" ? detail.value?.data : null;
      return {
        link,
        summary: data?.status === "G" ? null : data?.summary,
        reason: savedAgo(link.createdAt, sampledAt),
      };
    }),
  };
}

function RecentLinksSection({
  count,
  titleRef,
  isWide,
  isRefreshing,
}: {
  count?: number;
  titleRef?: HomeSectionProps["titleRef"];
  isWide: boolean;
  isRefreshing: boolean;
}) {
  const router = useRouter();
  const enabled = count !== 0;
  const { data, isError, isPending, refetch } = useQuery({
    enabled,
    queryKey: [...getLinksQueryKey(PREVIEW_PARAMS), "home-preview"],
    queryFn: getRecentPreview,
    retry: false,
    staleTime: getHomePreviewStaleTime(isWide),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const wasRefreshing = React.useRef(false);
  React.useEffect(() => {
    if (wasRefreshing.current && !isRefreshing && enabled) {
      void refetch({ cancelRefetch: false });
    }
    wasRefreshing.current = isRefreshing;
  }, [enabled, isRefreshing, refetch]);

  const cards = enabled ? (data?.cards ?? []) : [];
  const showError = enabled && isError;
  if (showError || cards.length === 0) {
    return (
      <HomeSection
        title={RECENT_LINKS_TITLE}
        titleRef={titleRef}
        isError={showError}
      >
        {enabled && isPending ? (
          <View className="flex-row gap-3">
            {Array.from({ length: isWide ? PAGE_LIMIT : 1 }, (_, index) => (
              <Skeleton
                key={index}
                className="h-44 flex-1 rounded-xl"
              />
            ))}
          </View>
        ) : (
          <Text className="text-sm text-muted-foreground">
            최근에 저장한 링크가 아직 없어요. 새로 북마크를 추가해보세요
          </Text>
        )}
      </HomeSection>
    );
  }

  const hasMore = count === undefined ? data?.hasNext : count > PAGE_LIMIT;
  return (
    <CardPager
      title={RECENT_LINKS_TITLE}
      titleRef={titleRef}
      onMore={hasMore ? () => router.push("/home/recent") : undefined}
      isWide={isWide}
      isRefreshing={isRefreshing}
      cards={cards.map(({ link, reason, summary }) => ({
        id: link.id,
        title: link.title,
        render: (isActive) => (
          <HomeLinkCard
            link={link}
            reason={reason}
            summary={summary}
            isActive={isActive}
            href={isWide ? `/home?linkId=${link.id}` : `/links/${link.id}`}
          />
        ),
      }))}
    />
  );
}

export { RecentLinksSection, RECENT_LINKS_TITLE, RECENT_LINKS_PARAMS };
