import * as React from "react";
import { BackHandler, Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { PressableHitSlopArea } from "@/components/ui/icon-button";
import { Text } from "@/components/ui/text";
import { useMyProfileQuery } from "@/features/account/queries";
import { FolderPickerDialog } from "@/features/folders/components/folder-picker-dialog";
import {
  type FolderPickerSelection,
  UNCATEGORIZED_PICKER_OPTION,
} from "@/features/folders/components/folder-picker-list";
import { getMoveTargetFolderId } from "@/features/folders/lib/folder-pages";
import { useFoldersQuery } from "@/features/folders/queries";
import {
  type LinkFieldsOverride,
  buildUpdateLinkPayload,
} from "@/features/links/hooks/use-link-edit";
import { useRecordLinkView } from "@/features/links/hooks/use-record-link-view";
import { buildShareText } from "@/features/links/lib/build-share-text";
import { shareLink } from "@/features/links/lib/share-link";
import {
  useCopyLinkMutation,
  useDeleteLinkMutation,
  usePatchLinkMutation,
  useSetLinkFavoriteMutation,
  useSetLinkPrivacyMutation,
  useUpdateLinkMutation,
} from "@/features/links/mutations";
import { getLinkDetailQueryKey, useLinkDetailExcerptRecheck } from "@/features/links/queries";
import type { LinkDetail } from "@/features/links/types";
import { reportError } from "@/lib/error-reporting";
import { cn } from "@/lib/utils";
import type { FolderSection } from "@/stores/folder-navigation";
import { hasLeaveGuard, requestLeave } from "@/stores/leave-guard";
import { useToastStore } from "@/stores/toast-store";
import { useQueryClient } from "@tanstack/react-query";

import { LinkDeleteConfirm } from "./link-delete-confirm";
import { LinkDetailActionsSection } from "./link-detail-actions-section";
import { LinkDetailContent } from "./link-detail-content";
import { LinkDetailMyNotes, type LinkFieldsUpdate } from "./link-detail-my-notes";
import { FOCUS_RING_CLASS_NAME } from "./link-detail-parts";
import { LinkDetailToolbar } from "./link-detail-toolbar";
import { LinkEditForm } from "./link-edit-form";
import { LinkShareSurface } from "./link-share-surface";

import { type Href, useRouter } from "expo-router";
import { Trash2 } from "lucide-react-native/icons";

type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

const PERSONAL_FOLDER_SECTIONS: FolderSection[] = ["mine"];
const DELETE_HIT_SLOP = 4;

function mergeLinkDetail(base: LinkDetail, incoming: Partial<LinkDetail>): LinkDetail {
  return {
    ...base,
    ...incoming,
    // Update responses (PUT/PATCH) can omit or null the folder fields; keep the
    // known values so the folder-move modal still preselects the current folder.
    folderId: incoming.folderId ?? base.folderId ?? null,
    folderEmoji: incoming.folderEmoji ?? base.folderEmoji ?? null,
    folderName: incoming.folderName ?? base.folderName ?? null,
    // Write responses may omit preview fields; keep the values from the detail.
    thumbnailUrl: incoming.thumbnailUrl ?? base.thumbnailUrl ?? null,
    faviconUrl: incoming.faviconUrl ?? base.faviconUrl ?? null,
    isVideo: incoming.isVideo ?? base.isVideo ?? false,
    memo: incoming.memo ?? base.memo ?? null,
    summary: incoming.summary ?? base.summary ?? null,
    // PUT/PATCH responses carry no page body; keep the excerpt the detail already has.
    content: incoming.content ?? base.content ?? null,
    tags: incoming.tags ?? base.tags ?? [],
    actions: incoming.actions ?? base.actions ?? [],
  };
}

function DeleteLinkButton({ onPress, ref }: { onPress: () => void; ref: React.Ref<View> }) {
  return (
    <Pressable
      ref={ref}
      accessibilityLabel="링크 삭제"
      accessibilityRole="button"
      className={cn(
        "-ml-2 h-9 flex-row items-center gap-1.5 self-start rounded-[10px] px-2 active:bg-destructive/10 web:transition-colors web:hover:bg-destructive/10",
        FOCUS_RING_CLASS_NAME,
      )}
      hitSlop={DELETE_HIT_SLOP}
      testID="link-detail-delete"
      onPress={onPress}
    >
      <PressableHitSlopArea hitSlop={DELETE_HIT_SLOP} />
      <Icon
        as={Trash2}
        size={15}
        className="text-destructive"
      />
      <Text className="text-[13px] font-semibold text-destructive">링크 삭제</Text>
    </Pressable>
  );
}

function LinkDetailView({
  detail,
  mode,
  onClose,
  onDeleted,
}: {
  detail: LinkDetail;
  mode: "panel" | "screen";
  onClose?: () => void;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const updateLinkMutation = useUpdateLinkMutation(detail.id);
  const setFavoriteMutation = useSetLinkFavoriteMutation();
  const myProfileQuery = useMyProfileQuery();
  const foldersQuery = useFoldersQuery({ size: 15 });
  const copyLinkMutation = useCopyLinkMutation(detail.id);
  const patchLinkMutation = usePatchLinkMutation(detail.id);
  const showToast = useToastStore((state) => state.showToast);
  const dismissToast = useToastStore((state) => state.dismissToast);
  const deleteLinkMutation = useDeleteLinkMutation(detail.id);
  const recordLinkView = useRecordLinkView();
  const handleOpenOriginal = React.useCallback(
    () => recordLinkView(detail.id),
    [detail.id, recordLinkView],
  );
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [hasRefreshFailed, setHasRefreshFailed] = React.useState(false);
  const [isEditingActions, setIsEditingActions] = React.useState(false);
  const isRefreshingRef = React.useRef(false);
  const tags = React.useMemo(() => detail.tags ?? [], [detail.tags]);
  const actions = React.useMemo(() => detail.actions ?? [], [detail.actions]);
  const [isFolderMoveOpen, setIsFolderMoveOpen] = React.useState(false);
  const [isCopyFolderOpen, setIsCopyFolderOpen] = React.useState(false);
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const editButtonRef = React.useRef<View>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const deleteButtonRef = React.useRef<View>(null);
  useLinkDetailExcerptRecheck(detail.id, detail.content);

  const currentFolder = React.useMemo(
    () =>
      detail.folderId != null
        ? (foldersQuery.data?.contents ?? []).find((folder) => folder.id === detail.folderId)
        : undefined,
    [detail.folderId, foldersQuery.data?.contents],
  );
  const isSharedFolder = currentFolder?.isShared === true;
  const isFolderOwner =
    currentFolder?.ownerId != null &&
    myProfileQuery.data?.id != null &&
    currentFolder.ownerId === myProfileQuery.data.id;
  const isLinkOwner = detail.isOwner === true;
  const canCopyFromSharedFolder = isSharedFolder && !isFolderOwner;
  const hasLinkVisibility = typeof detail.isPublic === "boolean";
  const privacyMutation = useSetLinkPrivacyMutation();

  const handleChangeLinkPrivacy = async (next: boolean) => {
    if (!isLinkOwner || !hasLinkVisibility || privacyMutation.isPending) return;
    try {
      await privacyMutation.mutateAsync({ id: detail.id, isPublic: next });
    } catch (error: unknown) {
      reportError(error, {
        area: "link-detail-view:visibility",
        extra: { linkId: detail.id },
      });
    }
  };

  const handleDetailUpdated = React.useCallback(
    (fields: Partial<LinkDetail>) => {
      queryClient.setQueryData<LinkDetail>(getLinkDetailQueryKey(detail.id), (currentDetail) =>
        mergeLinkDetail(currentDetail ?? detail, fields),
      );
      // Cards show the title, tags and star, so the link lists follow the detail.
      void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
    },
    [detail, queryClient],
  );

  // PUT replaces the whole link: read the latest detail first, so a representative image
  // the server filled in after the detail opened (alink-backend#195) is sent back as is.
  const updateLinkFields = React.useCallback(
    async (overrides: LinkFieldsOverride) => {
      const queryKey = getLinkDetailQueryKey(detail.id);
      await queryClient.refetchQueries({ exact: true, queryKey }, { throwOnError: true });
      const latest = queryClient.getQueryData<LinkDetail>(queryKey) ?? detail;
      const response = await updateLinkMutation.mutateAsync(
        buildUpdateLinkPayload(latest, overrides),
      );
      handleDetailUpdated(response.data);
      // The merge keeps known values over nulls, so a cleared memo or summary is set here.
      queryClient.setQueryData<LinkDetail>(queryKey, (current) =>
        current
          ? {
              ...current,
              ...overrides,
            }
          : current,
      );
    },
    [detail, handleDetailUpdated, queryClient, updateLinkMutation],
  );

  const handleUpdateNotes = React.useCallback(
    (update: LinkFieldsUpdate) => updateLinkFields(update),
    [updateLinkFields],
  );

  const handleRefresh = React.useCallback(async () => {
    // One refresh at a time: extra presses while it runs are ignored.
    if (isRefreshingRef.current) {
      return;
    }
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      // Refetch the detail query itself; a failure rejects and the cached detail stays.
      await queryClient.refetchQueries(
        { exact: true, queryKey: getLinkDetailQueryKey(detail.id) },
        { throwOnError: true },
      );
      setHasRefreshFailed(false);
    } catch (error: unknown) {
      setHasRefreshFailed(true);
      showToast({
        description: "잠시 후 다시 시도해주세요.",
        sourceKey: "link-detail-refresh",
        title: "새로고침에 실패했어요.",
        variant: "error",
      });
      reportError(error, { area: "link-detail-view:refresh", extra: { linkId: detail.id } });
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
    }
  }, [detail.id, queryClient, showToast]);

  const handleFolderMoveConfirm = React.useCallback(
    async (selection: FolderPickerSelection) => {
      try {
        const response = await patchLinkMutation.mutateAsync({
          folderId: getMoveTargetFolderId(selection.id),
        });
        handleDetailUpdated(response.data);
      } catch (error: unknown) {
        reportError(error, {
          area: "link-detail-view:folder-move",
          extra: { folderId: selection.id, linkId: detail.id },
        });
        throw error;
      }

      showToast({
        sourceKey: "link-detail-folder-move",
        title: selection.id == null ? "폴더에서 꺼냈어요." : `'${selection.label}'(으)로 옮겼어요.`,
        variant: "success",
      });

      void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
      void queryClient.invalidateQueries({ queryKey: ["folders"] });
      // Refetch the authoritative detail so moving out to "없음" clears the folder
      // instead of keeping the merged-in previous value.
      void queryClient.invalidateQueries({ queryKey: getLinkDetailQueryKey(detail.id) });
    },
    [detail.id, handleDetailUpdated, patchLinkMutation, queryClient, showToast],
  );

  const handleToggleFavorite = React.useCallback(async () => {
    const next = !detail.isFavorite;
    try {
      await setFavoriteMutation.mutateAsync({
        linkId: detail.id,
        payload: { isFavorite: next },
      });
      handleDetailUpdated({ isFavorite: next });
      await queryClient.invalidateQueries({ queryKey: ["links", "list"] });
    } catch (error: unknown) {
      reportError(error, {
        area: "link-detail-view:toggle-favorite",
        extra: { linkId: detail.id, next },
      });
    }
  }, [detail, handleDetailUpdated, queryClient, setFavoriteMutation]);

  const handleShare = React.useCallback(async () => {
    const nickname = myProfileQuery.data?.nickname?.trim() || "ArcaLinker";
    const payload = buildShareText({
      nickname,
      linkTitle: detail.title,
      linkUrl: detail.url,
    });
    try {
      // The web build can also copy the text or fail; the native one only shares.
      const result = (await shareLink(payload)) as ShareOutcome;
      if (result === "copied") {
        showToast({
          description: "공유 문구가 복사됐어요. 원하는 곳에 붙여넣어 주세요.",
          sourceKey: "link-detail-share",
          title: "링크 복사 완료",
          variant: "success",
        });
      } else if (result === "failed") {
        showToast({
          description: "공유에 실패했어요. 잠시 후 다시 시도해주세요.",
          sourceKey: "link-detail-share",
          title: "공유 실패",
          variant: "error",
        });
      }
    } catch (error: unknown) {
      reportError(error, {
        area: "link-detail-view:share",
        extra: { linkId: detail.id },
      });
    }
  }, [detail.id, detail.title, detail.url, myProfileQuery.data, showToast]);

  const navigateToLink = React.useCallback(
    (linkId: number) => {
      if (mode === "panel") {
        router.replace(`/links?linkId=${linkId}` as Href);
        return;
      }

      router.push(`/links/${linkId}` as Href);
    },
    [mode, router],
  );

  const handleCopyToPersonalConfirm = React.useCallback(
    async (selection: FolderPickerSelection) => {
      const folderId = selection.id;
      if (detail.folderId == null) {
        return;
      }

      let copiedLinkId: number | undefined;
      try {
        const response = await copyLinkMutation.mutateAsync({
          fromFolderId: detail.folderId,
          toFolderId: folderId,
        });
        copiedLinkId = response.data?.id;
      } catch (error: unknown) {
        reportError(error, {
          area: "link-detail-view:copy-link",
          extra: { fromFolderId: detail.folderId, linkId: detail.id, toFolderId: folderId },
        });
        throw error;
      }

      const nextLinkId = copiedLinkId;
      showToast({
        actionLabel: nextLinkId != null ? "이동" : undefined,
        onAction: nextLinkId != null ? () => navigateToLink(nextLinkId) : undefined,
        sourceKey: "link-detail-copy",
        title: "링크가 복사됐어요.",
        variant: "success",
      });

      void queryClient.invalidateQueries({ queryKey: ["links", "list"] });
      void queryClient.invalidateQueries({ queryKey: ["folders"] });
    },
    [copyLinkMutation, detail.folderId, detail.id, navigateToLink, queryClient, showToast],
  );

  const dismissLinkDetailToasts = React.useCallback(() => {
    for (const item of useToastStore.getState().items) {
      if (item.sourceKey?.startsWith("link-detail-")) {
        dismissToast(item.id);
      }
    }
  }, [dismissToast]);

  const handleOpenFolderMove = React.useCallback(() => {
    dismissLinkDetailToasts();
    setIsFolderMoveOpen(true);
  }, [dismissLinkDetailToasts]);

  const handleOpenCopyFolder = React.useCallback(() => {
    dismissLinkDetailToasts();
    setIsCopyFolderOpen(true);
  }, [dismissLinkDetailToasts]);

  const handleLinkDeleted = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["links", "list"] }),
      queryClient.invalidateQueries({ queryKey: ["folders"] }),
    ]);
    onDeleted?.();
  }, [onDeleted, queryClient]);

  const handleBack = React.useCallback(() => {
    requestLeave(() => {
      if (router.canGoBack()) {
        router.back();
        return;
      }
      router.replace("/home" as Href);
    });
  }, [router]);

  // Android back asks first too while the action editor holds unsaved edits.
  React.useEffect(() => {
    if (mode !== "screen") {
      return;
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!hasLeaveGuard()) {
        return false;
      }
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack, mode]);

  const isPanel = mode === "panel";
  const toolbar = (
    <LinkDetailToolbar
      canCopy={canCopyFromSharedFolder}
      canEdit={isLinkOwner}
      editButtonRef={editButtonRef}
      isCopyPending={copyLinkMutation.isPending}
      isEditing={isEditingActions}
      isFavorite={detail.isFavorite}
      mode={mode}
      refreshFailed={hasRefreshFailed}
      refreshing={isRefreshing}
      share={
        <LinkShareSurface
          key={detail.id}
          failed={privacyMutation.isError}
          folderId={detail.folderId ?? null}
          isOwner={isLinkOwner}
          isPublic={detail.isPublic}
          linkId={detail.id}
          mode={mode}
          pending={privacyMutation.isPending}
          url={detail.url}
          onChange={handleChangeLinkPrivacy}
          onShare={handleShare}
        />
      }
      onClose={onClose}
      onCopy={handleOpenCopyFolder}
      onEdit={() => setIsEditOpen(true)}
      onRefresh={handleRefresh}
      onToggleFavorite={handleToggleFavorite}
    />
  );

  return (
    <>
      <LinkDetailContent
        head={{
          aiFailure: detail.aiFailure,
          faviconUrl: detail.faviconUrl,
          isVideo: detail.isVideo,
          mode,
          status: detail.status,
          thumbnailUrl: detail.thumbnailUrl,
          title: detail.title,
          url: detail.url,
          workModel: detail.workModel,
        }}
        toolbar={toolbar}
        onBack={handleBack}
        onOpenOriginal={handleOpenOriginal}
        ai={{
          excerpt: detail.content?.excerpt ?? null,
          status: detail.status,
          summary: detail.summary,
          workModel: detail.workModel,
        }}
        notes={
          <LinkDetailMyNotes
            key={detail.id}
            folderEmoji={detail.folderEmoji}
            folderName={detail.folderName}
            isEditingActions={isEditingActions}
            linkId={detail.id}
            memo={detail.memo}
            tags={tags}
            onOpenFolderMove={handleOpenFolderMove}
            onUpdateLink={handleUpdateNotes}
          >
            <LinkDetailActionsSection
              key={detail.id}
              linkId={detail.id}
              mode={mode}
              actions={actions}
              onEditingChange={setIsEditingActions}
            />
          </LinkDetailMyNotes>
        }
        footer={
          <View className="mt-1 border-t border-border-soft pt-3">
            <DeleteLinkButton
              ref={deleteButtonRef}
              onPress={() => setIsDeleteDialogOpen(true)}
            />
          </View>
        }
      />

      <FolderPickerDialog
        confirmLabel="확인"
        description="이동할 폴더를 선택해주세요."
        errorMessage="폴더를 옮기지 못했어요. 다시 시도해 주세요."
        initialFolderId={detail.folderId ?? null}
        noneOption={UNCATEGORIZED_PICKER_OPTION}
        open={isFolderMoveOpen}
        pendingLabel="옮기는 중"
        presentation={isPanel ? "dialog" : "sheet"}
        title="폴더 이동"
        onConfirm={handleFolderMoveConfirm}
        onOpenChange={setIsFolderMoveOpen}
      />

      <FolderPickerDialog
        confirmLabel="추가"
        description="추가할 폴더를 선택해주세요."
        errorMessage="폴더에 추가하지 못했어요. 다시 시도해 주세요."
        noneOption={null}
        open={isCopyFolderOpen}
        pendingLabel="추가하는 중"
        presentation={isPanel ? "dialog" : "sheet"}
        title="개인 폴더로 추가"
        visibleSections={PERSONAL_FOLDER_SECTIONS}
        onConfirm={handleCopyToPersonalConfirm}
        onOpenChange={setIsCopyFolderOpen}
      />

      <LinkDeleteConfirm
        open={isDeleteDialogOpen}
        triggerRef={deleteButtonRef}
        onDelete={() => deleteLinkMutation.mutateAsync()}
        onDeleted={handleLinkDeleted}
        onOpenChange={setIsDeleteDialogOpen}
      />

      {isEditOpen && isLinkOwner ? (
        <LinkEditForm
          key={detail.id}
          detail={detail}
          mode={isPanel ? "wide" : "mobile"}
          triggerRef={editButtonRef}
          onClose={() => setIsEditOpen(false)}
        />
      ) : null}
    </>
  );
}

export { LinkDetailView };
