import * as React from "react";
import { AccessibilityInfo, View } from "react-native";

import { Sheet, SheetHeader } from "@/components/layout/sheet";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { getLinkDetail, getLinks } from "@/features/links/api";
import { LinkEditForm } from "@/features/links/components/link-edit-form";
import { LinkAccessDenied, isLinkNotFound } from "@/features/links/lib/is-link-not-found";
import { getLinkDetailQueryKey, getLinksQueryKey } from "@/features/links/queries";
import type { LinkDetail } from "@/features/links/types";
import { useToastStore } from "@/stores/toast-store";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { getHomeSummary } from "../api";
import { getHomePreviewStaleTime, homeQueryKeys } from "../queries";
import { FailedLinkRow } from "./failed-link-row";
import { HomeSection } from "./home-section";

import { useRouter } from "expo-router";

const FAILED_LINKS_TITLE = "리뷰가 필요한 AI 정리";
const FAILED_LINKS_PARAMS = {
  status: "F",
  isOwner: true,
  orderKey: "created_at",
  order: "desc",
} as const;
const PREVIEW_SIZE = 3;
const PREVIEW_PARAMS = { ...FAILED_LINKS_PARAMS, size: PREVIEW_SIZE, includeTodos: false };
const previewKey = getLinksQueryKey(PREVIEW_PARAMS);

function focusRow(node: View | null | undefined) {
  if (!node) return;
  if (process.env.EXPO_OS === "web") node.focus();
  else AccessibilityInfo.sendAccessibilityEvent(node, "focus");
}

function EditLoading({ isWide, open }: { isWide: boolean; open: boolean }) {
  const fields = (
    <View
      testID="failed-link-edit-loading"
      className="gap-4 px-6 py-5"
      aria-busy
    >
      <Skeleton className="h-16 rounded-lg" />
      <Skeleton className="h-10 rounded-lg" />
      <Skeleton className="h-16 rounded-lg" />
      <Skeleton className="h-11 rounded-lg" />
    </View>
  );

  return isWide ? (
    <Dialog open={open}>
      <DialogContent
        hideCloseButton
        aria-describedby={undefined}
        className="w-[720px] max-w-[90vw] gap-0 rounded-2xl p-0 shadow-none sm:max-w-[720px]"
      >
        <DialogTitle className="border-b border-border px-8 py-6 text-xl">링크 수정</DialogTitle>
        {fields}
      </DialogContent>
    </Dialog>
  ) : (
    <Sheet
      open={open}
      fixedHeader
      fullHeight
      dismissible={false}
    >
      <SheetHeader title="링크 수정" />
      {fields}
    </Sheet>
  );
}

function useFailedLinksSection({
  count,
  useListFallback,
  isWide,
  onFocusAdjacentSection,
}: {
  count?: number;
  useListFallback: boolean;
  isWide: boolean;
  onFocusAdjacentSection: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [edit, setEdit] = React.useState<{ id: number; detail?: LinkDetail } | null>(null);
  const opening = React.useRef(false);
  const triggerRef = React.useRef<View>(null);
  const rowRefs = React.useRef(new Map<number, View>());
  const focusIndex = React.useRef<number | null>(null);
  const activatedIndex = React.useRef(0);
  const enabled = useListFallback || (count ?? 0) > 0;
  const preview = useQuery({
    enabled,
    queryKey: previewKey,
    queryFn: async () => {
      const { success, data } = await getLinks(PREVIEW_PARAMS);
      if (!success || !data) throw new Error("Failed links are unavailable");
      return data;
    },
    retry: false,
    staleTime: getHomePreviewStaleTime(isWide),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const links = enabled ? preview.data?.contents : undefined;
  const showSection = enabled && (preview.isPending || preview.isError || !!links?.length);

  React.useEffect(() => {
    const index = focusIndex.current;
    if (edit || index === null) return;
    if (enabled && preview.isFetching && preview.data?.hasNext && index >= (links?.length ?? 0))
      return;

    const link = links?.[Math.min(index, links.length - 1)];
    const frame = requestAnimationFrame(() => {
      focusIndex.current = null;
      if (link) focusRow(rowRefs.current.get(link.id));
      else onFocusAdjacentSection();
    });
    return () => cancelAnimationFrame(frame);
  }, [edit, enabled, links, onFocusAdjacentSection, preview.data?.hasNext, preview.isFetching]);

  function removeRow(id: number) {
    const index = links?.findIndex((link) => link.id === id) ?? -1;
    focusIndex.current = index >= 0 ? index : activatedIndex.current;
    triggerRef.current = null;
    queryClient.setQueryData<typeof preview.data>(previewKey, (page) =>
      page?.contents.some((link) => link.id === id)
        ? { ...page, contents: page.contents.filter((link) => link.id !== id) }
        : page,
    );
    const summaryKey = homeQueryKeys.summary();
    if (queryClient.getQueryState(summaryKey)?.fetchStatus === "fetching") {
      queryClient.setQueryData<Awaited<ReturnType<typeof getHomeSummary>>["data"]>(
        summaryKey,
        (summary) =>
          summary?.failedLinkCount
            ? { ...summary, failedLinkCount: summary.failedLinkCount - 1 }
            : summary,
      );
    }
  }

  async function handleOpen(linkId: number, index: number) {
    if (opening.current || edit) return;
    opening.current = true;
    activatedIndex.current = index;
    triggerRef.current = rowRefs.current.get(linkId) ?? null;
    setEdit({ id: linkId });
    try {
      const detail = await queryClient.fetchQuery({
        queryKey: getLinkDetailQueryKey(linkId),
        staleTime: 0,
        retry: false,
        queryFn: async () => {
          const { data } = await getLinkDetail(linkId);
          if (!data.isOwner) throw new LinkAccessDenied();
          return data;
        },
      });
      setEdit({ id: linkId, detail });
    } catch (error) {
      const missing = isLinkNotFound(error);
      useToastStore.getState().showToast({
        title: missing ? "찾으시는 링크가 없어요" : "링크 상세를 불러오지 못했어요",
        description: missing
          ? "이미 삭제됐거나 잘못된 주소일 수 있어요."
          : "잠시 후 다시 시도해주세요.",
        variant: "error",
      });
      if (missing) {
        void queryClient.invalidateQueries({ queryKey: homeQueryKeys.summary() });
        void preview.refetch();
        removeRow(linkId);
      } else {
        requestAnimationFrame(() => focusRow(triggerRef.current));
      }
      setEdit(null);
    } finally {
      opening.current = false;
    }
  }

  function handleClose() {
    if (
      edit &&
      queryClient.getQueryData<LinkDetail>(getLinkDetailQueryKey(edit.id))?.status === "G"
    ) {
      removeRow(edit.id);
    }
    setEdit(null);
  }

  const hasMore = count === undefined ? preview.data?.hasNext : count > PREVIEW_SIZE;
  const renderSection = showSection
    ? (inlineHeader = false) => (
        <View
          testID="failed-links-section"
          className="min-w-0"
        >
          <HomeSection
            title={FAILED_LINKS_TITLE}
            count={count}
            introduction={
              count === undefined ? undefined : (
                <>
                  AI 정리 실패한 링크가 <Text className="font-bold text-foreground">{count}</Text>개
                  있어요. 리뷰가 필요해요.
                </>
              )
            }
            onMore={hasMore ? () => router.push("/home/failed") : undefined}
            isError={preview.isError}
            inlineHeader={inlineHeader}
            showSeparator={!isWide}
          >
            <View className="gap-2">
              {preview.isPending
                ? Array.from(
                    { length: Math.min(count ?? PREVIEW_SIZE, PREVIEW_SIZE) },
                    (_, index) => (
                      <Skeleton
                        key={index}
                        testID="failed-link-row-loading"
                        className="h-12 rounded-lg"
                      />
                    ),
                  )
                : links?.map((link, index) => (
                    <FailedLinkRow
                      key={link.id}
                      link={link}
                      ref={(node) => {
                        if (node) rowRefs.current.set(link.id, node);
                        else rowRefs.current.delete(link.id);
                      }}
                      onPress={() => void handleOpen(link.id, index)}
                    />
                  ))}
            </View>
          </HomeSection>
        </View>
      )
    : undefined;

  const editor = (
    <>
      <EditLoading
        isWide={isWide}
        open={edit != null && !edit.detail}
      />
      {edit?.detail ? (
        <LinkEditForm
          detail={edit.detail}
          mode={isWide ? "wide" : "mobile"}
          triggerRef={triggerRef}
          onClose={handleClose}
        />
      ) : null}
    </>
  );

  return { renderSection, editor, enabled, refetch: preview.refetch };
}

export { FAILED_LINKS_PARAMS, FAILED_LINKS_TITLE, useFailedLinksSection };
