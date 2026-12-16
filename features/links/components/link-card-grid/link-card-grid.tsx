import * as React from "react";
import { Pressable, View } from "react-native";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { FolderPickerDialog } from "@/features/folders/components/folder-picker-dialog";
import {
  type FolderPickerSelection,
  UNCATEGORIZED_PICKER_OPTION,
} from "@/features/folders/components/folder-picker-list";
import { getMoveTargetFolderId } from "@/features/folders/lib/folder-pages";
import { getDomainFromUrl, mapLinkListItem } from "@/features/home/lib/link-card-mapper";
import { deleteLink, patchLink } from "@/features/links/api";
import { LinkCard } from "@/features/links/components/link-card/link-card";
import { LinkCardSkeleton } from "@/features/links/components/link-card/link-card-skeleton";
import { useLinkCardSize } from "@/features/links/hooks/use-link-card-size";
import { useRecordLinkView } from "@/features/links/hooks/use-record-link-view";
import { type LinkCardSize, getLinkCardMinWidth } from "@/features/links/lib/link-card-size";
import { isPreviewableUrl } from "@/features/links/lib/link-preview/link-preview-result";
import { openLinkUrl } from "@/features/links/lib/open-link-url";
import { useSetLinkFavoriteMutation } from "@/features/links/mutations";
import { invalidateLinkListAndSearchQueries } from "@/features/links/queries";
import type { LinkListItem, PublicLinkListItem } from "@/features/links/types";
import { reportError } from "@/lib/error-reporting";
import { useGridColumns } from "@/lib/hooks/use-grid-columns";
import { useWideView } from "@/lib/hooks/use-wide-view";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ExternalLink, FolderOpen, Star, Trash2 } from "lucide-react-native/icons";

const GRID_GAP = 12;
const GRID_CLASS_NAME = "w-full flex-row flex-wrap";

function useLinkGridLayout(size: LinkCardSize) {
  const isWideView = useWideView();
  const { itemStyle, onLayout } = useGridColumns({
    gap: GRID_GAP,
    minItemWidth: getLinkCardMinWidth(size, isWideView),
  });
  return { itemStyle, onLayout };
}

function LinkCardGridLayout<T extends { id: number }>({
  links,
  size,
  className,
  isLoading,
  skeletonCount,
  renderCard,
}: {
  links: T[];
  size: LinkCardSize;
  className?: string;
  isLoading: boolean;
  skeletonCount: number;
  renderCard: (link: T) => React.ReactNode;
}) {
  const { itemStyle, onLayout } = useLinkGridLayout(size);
  return (
    <View
      className={cn(GRID_CLASS_NAME, className)}
      style={{ gap: GRID_GAP }}
      testID="link-card-grid"
      onLayout={onLayout}
    >
      {isLoading
        ? Array.from({ length: skeletonCount }, (_, index) => (
            <View
              key={`skeleton-${index}`}
              style={itemStyle}
            >
              <LinkCardSkeleton />
            </View>
          ))
        : links.map((link) => (
            <View
              key={link.id}
              style={itemStyle}
            >
              {renderCard(link)}
            </View>
          ))}
    </View>
  );
}

function ReadOnlyLinkCardGrid({
  links,
  size,
  folderId,
  activeLinkId,
  isLoading,
}: {
  links: PublicLinkListItem[];
  size: LinkCardSize;
  folderId?: number;
  activeLinkId?: number;
  isLoading: boolean;
}) {
  return (
    <LinkCardGridLayout
      links={links}
      size={size}
      isLoading={isLoading}
      skeletonCount={8}
      renderCard={({ id, title, url, thumbnailUrl, faviconUrl, isVideo, contentExcerpt }) => (
        <LinkCard
          active={activeLinkId === id}
          bodyHref={folderId ? `/folders/${folderId}?linkId=${id}` : `/links/${id}`}
          domain={getDomainFromUrl(url)}
          excerpt={contentExcerpt}
          faviconUrl={faviconUrl}
          isVideo={isVideo}
          thumbnailUrl={thumbnailUrl}
          title={title}
          onImagePress={isPreviewableUrl(url) ? () => openLinkUrl(url) : undefined}
        />
      )}
    />
  );
}

function HoverActionButton({
  icon,
  label,
  onPress,
  tone = "default",
}: {
  icon: React.ComponentProps<typeof Icon>["as"];
  label: string;
  onPress: () => void;
  tone?: "default" | "destructive";
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className="size-7 items-center justify-center rounded-lg web:hover:bg-accent"
      onPress={onPress}
    >
      <Icon
        as={icon}
        size={13}
        className={tone === "destructive" ? "text-destructive" : "text-foreground"}
      />
    </Pressable>
  );
}

function BookmarkBadgeButton({
  isFavorite,
  onPress,
}: {
  isFavorite: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={isFavorite ? "바로가기 해제" : "바로가기 추가"}
      accessibilityRole="button"
      className="size-6 items-center justify-center rounded-full border border-border bg-card web:hover:bg-accent"
      testID="link-card-favorite"
      onPress={onPress}
    >
      <Icon
        as={Star}
        size={12}
        fill={isFavorite ? "currentColor" : "none"}
        className={isFavorite ? "text-warning-icon" : "text-muted-foreground"}
      />
    </Pressable>
  );
}

type LinkCardGridProps = {
  links: LinkListItem[];
  onCardPress: (item: LinkListItem) => void;
  activeLinkId?: number | null;
  className?: string;
  /** Shows card skeletons in the same grid instead of the links. */
  isLoading?: boolean;
  skeletonCount?: number;
  /** While searching: the query highlighted in each card's title. */
  highlightQuery?: string;
};

/**
 * Link cards in as many columns as the container width allows, each at least the minimum width
 * of the link card size picked in settings (`getLinkCardMinWidth`): small 196px on wide and
 * 150px on mobile, large 360px on wide and 280px on mobile. On wide, hovering a card shows its
 * actions.
 */
function LinkCardGrid({
  links,
  onCardPress,
  activeLinkId,
  className,
  isLoading = false,
  skeletonCount = 6,
  highlightQuery,
}: LinkCardGridProps) {
  const queryClient = useQueryClient();
  const [folderMoveLink, setFolderMoveLink] = React.useState<LinkListItem | null>(null);
  const [deleteTargetLink, setDeleteTargetLink] = React.useState<LinkListItem | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteLink(id),
  });
  const folderMoveMutation = useMutation({
    mutationFn: ({ id, folderId }: { id: number; folderId: number | null }) =>
      patchLink(id, { folderId }),
  });
  const favoriteMutation = useSetLinkFavoriteMutation();
  const recordLinkView = useRecordLinkView();
  const { isWideView, linkCardSize } = useLinkCardSize();

  const handleOpenOriginal = (item: LinkListItem) => {
    openLinkUrl(item.url);
    recordLinkView(item.id);
  };

  const handleBookmark = React.useCallback(
    async (item: LinkListItem) => {
      const next = !item.isFavorite;
      try {
        await favoriteMutation.mutateAsync({
          linkId: item.id,
          payload: { isFavorite: next },
        });
        await invalidateLinkListAndSearchQueries(queryClient);
      } catch (error: unknown) {
        reportError(error, {
          area: "link-card-grid:toggle-favorite",
          extra: { linkId: item.id, next },
        });
      }
    },
    [favoriteMutation, queryClient],
  );

  const handleConfirmDelete = React.useCallback(async () => {
    if (!deleteTargetLink) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(deleteTargetLink.id);
      setDeleteTargetLink(null);
      await Promise.all([
        invalidateLinkListAndSearchQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
      ]);
    } catch (error: unknown) {
      reportError(error, {
        area: "link-card-grid:delete",
        extra: { linkId: deleteTargetLink.id },
      });
    }
  }, [deleteMutation, deleteTargetLink, queryClient]);

  const handleFolderMoveConfirm = React.useCallback(
    async (selection: FolderPickerSelection) => {
      const target = folderMoveLink;
      if (!target) {
        return;
      }
      try {
        await folderMoveMutation.mutateAsync({
          id: target.id,
          folderId: getMoveTargetFolderId(selection.id),
        });
      } catch (error: unknown) {
        reportError(error, {
          area: "link-card-grid:folder-move",
          extra: { folderId: selection.id, linkId: target.id },
        });
        throw error;
      }
      void invalidateLinkListAndSearchQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["folders"] });
    },
    [folderMoveLink, folderMoveMutation, queryClient],
  );

  const handleFolderMoveOpenChange = React.useCallback((open: boolean) => {
    if (!open) {
      setFolderMoveLink(null);
    }
  }, []);

  return (
    <>
      <LinkCardGridLayout
        className={className}
        isLoading={isLoading}
        links={links}
        size={linkCardSize}
        skeletonCount={skeletonCount}
        renderCard={(item) => {
          const mapped = mapLinkListItem(item);
          const bookmarkHoverAction =
            isWideView || item.isFavorite ? (
              <BookmarkBadgeButton
                isFavorite={item.isFavorite}
                onPress={() => handleBookmark(item)}
              />
            ) : undefined;
          const trailingHoverActions = isWideView ? (
            <>
              <HoverActionButton
                icon={ExternalLink}
                label="원본 열기"
                onPress={() => handleOpenOriginal(item)}
              />
              <HoverActionButton
                icon={FolderOpen}
                label="폴더 이동"
                onPress={() => setFolderMoveLink(item)}
              />
              <HoverActionButton
                icon={Trash2}
                label="삭제"
                tone="destructive"
                onPress={() => setDeleteTargetLink(item)}
              />
            </>
          ) : undefined;
          return (
            <LinkCard
              active={activeLinkId === mapped.id}
              bookmarkHoverAction={bookmarkHoverAction}
              bookmarkPinned={item.isFavorite}
              domain={mapped.domain}
              excerpt={mapped.excerpt}
              faviconUrl={mapped.faviconUrl}
              highlightQuery={highlightQuery}
              isVideo={mapped.isVideo}
              snippet={mapped.snippet}
              statusLabel={mapped.statusLabel}
              statusVariant={mapped.statusVariant}
              tags={mapped.tags}
              thumbnailUrl={mapped.thumbnailUrl}
              title={mapped.title}
              todoCounts={mapped.todoCounts}
              trailingHoverActions={trailingHoverActions}
              onImagePress={() => handleOpenOriginal(item)}
              onPress={() => onCardPress(item)}
            />
          );
        }}
      />

      <FolderPickerDialog
        confirmLabel="확인"
        description="이동할 폴더를 선택해주세요."
        errorMessage="폴더를 옮기지 못했어요. 다시 시도해 주세요."
        initialFolderId={folderMoveLink?.folderId ?? null}
        noneOption={UNCATEGORIZED_PICKER_OPTION}
        open={Boolean(folderMoveLink)}
        pendingLabel="옮기는 중"
        presentation={isWideView ? "dialog" : "sheet"}
        title="폴더 이동"
        onConfirm={handleFolderMoveConfirm}
        onOpenChange={handleFolderMoveOpenChange}
      />

      <AlertDialog
        open={Boolean(deleteTargetLink)}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetLink(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>링크를 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              삭제하면 이 링크를 다시 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row justify-center">
            <AlertDialogCancel className="native:px-3 flex-1 justify-center sm:flex-none">
              <Text className="text-center">취소</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              className="native:px-3 flex-1 justify-center sm:flex-none"
              variant="destructive"
              onPress={handleConfirmDelete}
            >
              <Text className="text-center">
                {deleteMutation.isPending ? "삭제 중..." : "삭제"}
              </Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export { LinkCardGrid, ReadOnlyLinkCardGrid };
export type { LinkCardGridProps };
