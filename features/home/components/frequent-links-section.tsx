import { View } from "react-native";

import { Skeleton } from "@/components/ui/skeleton";
import type { LinkListItem } from "@/features/links/types";

import { frequentLinkReason } from "../lib/frequent-link-reason";
import { CardPager, PAGE_LIMIT } from "./card-pager";
import { HomeLinkCard } from "./home-link-card";
import { HomeSection } from "./home-section";

import { useRouter } from "expo-router";

const FREQUENT_LINKS_TITLE = "자주 찾는 링크";
const FREQUENT_LINKS_INTRODUCTION = "최근 2주 이내에 자주 찾았던 링크에요";
const FREQUENT_LINKS_PARAMS = { isFrequent: true, orderKey: "recent_view_count" } as const;
const FREQUENT_LINKS_PREVIEW_PARAMS = {
  ...FREQUENT_LINKS_PARAMS,
  size: PAGE_LIMIT,
  includeTodos: false,
};

function FrequentLinksSkeleton({ isWide }: { isWide: boolean }) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row gap-3"
      testID="frequent-links-skeleton"
    >
      {Array.from({ length: isWide ? PAGE_LIMIT : 1 }, (_, index) => (
        <Skeleton
          key={index}
          className="h-44 flex-1 rounded-xl"
        />
      ))}
    </View>
  );
}

function FrequentLinksSection({
  links,
  hasMore,
  isError,
  isLoading,
  isWide,
  isRefreshing,
}: {
  links: LinkListItem[];
  hasMore: boolean;
  isError: boolean;
  isLoading: boolean;
  isWide: boolean;
  isRefreshing: boolean;
}) {
  const router = useRouter();

  if (isError || isLoading) {
    return (
      <HomeSection
        title={FREQUENT_LINKS_TITLE}
        isError={isError}
      >
        {isLoading ? <FrequentLinksSkeleton isWide={isWide} /> : null}
      </HomeSection>
    );
  }

  const cards = links.flatMap((link) => {
    if (link.recentViewCount == null) return [];
    const reason = frequentLinkReason(link.recentViewCount);
    return {
      id: link.id,
      title: link.title,
      render: (isActive: boolean) => (
        <HomeLinkCard
          link={link}
          reason={reason}
          summary={link.status === "G" ? null : link.contentExcerpt}
          isActive={isActive}
          href={isWide ? `/home?linkId=${link.id}` : `/links/${link.id}`}
        />
      ),
    };
  });
  if (cards.length === 0) return null;

  return (
    <CardPager
      title={FREQUENT_LINKS_TITLE}
      introduction={FREQUENT_LINKS_INTRODUCTION}
      onMore={hasMore ? () => router.push("/home/frequent") : undefined}
      isWide={isWide}
      isRefreshing={isRefreshing}
      cards={cards}
    />
  );
}

export {
  FREQUENT_LINKS_INTRODUCTION,
  FREQUENT_LINKS_PARAMS,
  FREQUENT_LINKS_PREVIEW_PARAMS,
  FREQUENT_LINKS_TITLE,
  FrequentLinksSection,
  FrequentLinksSkeleton,
};
