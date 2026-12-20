import * as React from "react";
import { Pressable, View } from "react-native";

import { Favicon } from "@/components/ui/favicon";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useRecordLinkView } from "@/features/links/hooks/use-record-link-view";
import { isPreviewableUrl } from "@/features/links/lib/link-preview/link-preview-result";
import { openLinkUrl } from "@/features/links/lib/open-link-url";
import type { LinkListItem } from "@/features/links/types";
import { cn } from "@/lib/utils";

import { getDomainFromUrl } from "../lib/link-card-mapper";
import { HomeSection } from "./home-section";
import { FavoritesSkeleton } from "./home-skeleton";

import { Image } from "expo-image";
import { Star } from "lucide-react-native/icons";

const FAVORITES_LIMIT = 8;
const isWeb = process.env.EXPO_OS === "web";

function FavoriteTile({
  link,
  isWide,
  onOpenOriginal,
}: {
  link: LinkListItem;
  isWide: boolean;
  onOpenOriginal: (linkId: number) => void;
}) {
  const [failedThumbnail, setFailedThumbnail] = React.useState<string | null>(null);
  const { url, title, thumbnailUrl, faviconUrl } = link;
  const domain = getDomainFromUrl(url);
  const canOpen = isPreviewableUrl(url);
  const webLink =
    isWeb && canOpen
      ? { href: url, hrefAttrs: { target: "_blank", rel: "noopener noreferrer" } }
      : undefined;

  const handleOpenOriginal = () => {
    if (!webLink) openLinkUrl(url);
    onOpenOriginal(link.id);
  };

  return (
    <Pressable
      {...webLink}
      accessibilityRole="link"
      accessibilityLabel={`${title}, ${domain} 바로 열기`}
      className="min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg py-1 active:bg-muted web:hover:bg-muted web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-ring"
      onPress={canOpen ? handleOpenOriginal : undefined}
    >
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        className={cn(
          "w-full items-center justify-center overflow-hidden rounded-lg border border-border-soft bg-accent",
          isWide
            ? "h-10 max-w-[60px] web:min-[1121px]:h-[46px] web:min-[1121px]:max-w-[72px]"
            : "h-[42px] max-w-[66px]",
        )}
        testID="favorite-preview"
      >
        {thumbnailUrl && failedThumbnail !== thumbnailUrl ? (
          <Image
            className="size-full"
            contentFit="cover"
            source={thumbnailUrl}
            onError={() => setFailedThumbnail(thumbnailUrl)}
          />
        ) : (
          <Favicon
            url={faviconUrl ?? undefined}
            fallback={domain[0]?.toUpperCase()}
            size="sm"
          />
        )}
      </View>
      <Text
        className="w-full text-center text-xs font-semibold"
        numberOfLines={1}
      >
        {title}
      </Text>
      <Text
        className="w-full text-center text-[11px] text-muted-foreground"
        numberOfLines={1}
      >
        {domain}
      </Text>
    </Pressable>
  );
}

type FavoritesSectionProps = {
  links: LinkListItem[];
  isWide: boolean;
  isLoading: boolean;
  isError: boolean;
  onMore?: () => void;
};

function FavoritesSection({ links, isWide, isLoading, isError, onMore }: FavoritesSectionProps) {
  const recordLinkView = useRecordLinkView();
  const columns = isWide ? FAVORITES_LIMIT : FAVORITES_LIMIT / 2;
  const shownLinks = links.slice(0, FAVORITES_LIMIT);
  return (
    <HomeSection
      title="즐겨찾기"
      isError={isError}
      onMore={shownLinks.length > 0 && !isLoading ? onMore : undefined}
      showSeparator={false}
    >
      {isLoading ? (
        <FavoritesSkeleton isWide={isWide} />
      ) : shownLinks.length === 0 ? (
        <View className="flex-row flex-wrap items-center gap-x-1">
          <Text
            accessibilityLabel={
              isWeb ? undefined : "즐겨찾기가 아직 없어요. 별을 눌러 추가해보세요"
            }
            className="text-sm text-muted-foreground"
          >
            즐겨찾기가 아직 없어요.
          </Text>
          <View
            aria-hidden={!isWeb}
            importantForAccessibility={isWeb ? "auto" : "no-hide-descendants"}
            className="flex-row items-center gap-0.5"
          >
            <View
              accessibilityRole="image"
              accessibilityLabel="별"
              accessible={isWeb}
              className="items-center"
            >
              <Icon
                as={Star}
                size={14}
                className="text-muted-foreground"
              />
            </View>
            <Text className="text-sm text-muted-foreground">을 눌러 추가해보세요</Text>
          </View>
        </View>
      ) : (
        <View className="gap-2">
          {Array.from({ length: Math.ceil(shownLinks.length / columns) }, (_, row) => (
            <View
              className="flex-row gap-2"
              key={row}
            >
              {Array.from({ length: columns }, (_, column) => {
                const link = shownLinks[row * columns + column];
                return link ? (
                  <FavoriteTile
                    key={link.id}
                    link={link}
                    isWide={isWide}
                    onOpenOriginal={recordLinkView}
                  />
                ) : (
                  <View
                    key={`empty-${column}`}
                    className="min-w-0 flex-1"
                  />
                );
              })}
            </View>
          ))}
        </View>
      )}
    </HomeSection>
  );
}

export { FAVORITES_LIMIT, FavoritesSection };
export type { FavoritesSectionProps };
