import * as React from "react";

import { type FolderPickerSelection } from "@/features/folders/components/folder-picker-list";
import { reportError } from "@/lib/error-reporting";
import { useToastStore } from "@/stores/toast-store";
import { useQueryClient } from "@tanstack/react-query";

import { useSetLinkPrivacyMutation, useUpdateLinkMutation } from "../mutations";
import { getLinkDetailQueryKey } from "../queries";
import type { LinkDetail, UpdateLinkRequest } from "../types";

type LinkEditFields = Pick<UpdateLinkRequest, "url" | "title" | "summary" | "folderId">;
type LinkFieldsOverride = Partial<Pick<UpdateLinkRequest, "memo" | "tags"> & LinkEditFields>;

function buildUpdateLinkPayload(
  detail: LinkDetail,
  overrides: LinkFieldsOverride = {},
): UpdateLinkRequest {
  return {
    url: detail.url,
    title: detail.title,
    summary: detail.summary ?? null,
    folderId: detail.folderId ?? null,
    tags: detail.tags,
    memo: detail.memo ?? null,
    thumbnailUrl: detail.thumbnailUrl ?? null,
    faviconUrl: detail.faviconUrl ?? null,
    isVideo: detail.isVideo ?? false,
    sourceType: detail.sourceType,
    ...overrides,
  };
}

function getEditFields(detail: LinkDetail): LinkEditFields {
  return {
    url: detail.url.trim(),
    title: detail.title.trim(),
    summary: detail.summary?.trim() || null,
    folderId: detail.folderId ?? null,
  };
}

function useLinkEdit(detail: LinkDetail) {
  const queryClient = useQueryClient();
  const updateMutation = useUpdateLinkMutation(detail.id);
  const privacyMutation = useSetLinkPrivacyMutation();
  const showToast = useToastStore((state) => state.showToast);
  const [savedFields, setSavedFields] = React.useState(() => getEditFields(detail));
  const [isSaving, setIsSaving] = React.useState(false);
  const savingRef = React.useRef(false);

  const save = async (
    fields: LinkEditFields,
    folder: FolderPickerSelection,
    privacy: boolean | undefined,
  ) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setIsSaving(true);
    let savingPrivacy = false;

    try {
      const queryKey = getLinkDetailQueryKey(detail.id);
      await queryClient.refetchQueries({ exact: true, queryKey }, { throwOnError: true });
      const latest = queryClient.getQueryData<LinkDetail>(queryKey) ?? detail;
      let isPublic = latest.isPublic;

      if (
        fields.url !== savedFields.url ||
        fields.title !== savedFields.title ||
        fields.summary !== savedFields.summary ||
        fields.folderId !== savedFields.folderId
      ) {
        const { data } = await updateMutation.mutateAsync(buildUpdateLinkPayload(latest, fields));
        isPublic = data.isPublic;
        setSavedFields(fields);
        queryClient.setQueryData<LinkDetail>(queryKey, (current) => ({
          ...(current ?? latest),
          ...data,
          folderName: folder.id == null ? null : folder.label,
          folderEmoji: folder.emoji ?? null,
        }));
      }

      if (privacy !== undefined && privacy !== isPublic) {
        savingPrivacy = true;
        await privacyMutation.mutateAsync({ id: detail.id, isPublic: privacy });
      }
      return true;
    } catch (error) {
      reportError(error, { area: "link-detail-view:edit", extra: { linkId: detail.id } });
      showToast({
        title: savingPrivacy ? "공개 설정을 저장하지 못했어요." : "수정에 실패했어요.",
        description: "잠시 후 다시 시도해주세요.",
        variant: "error",
        sourceKey: "link-detail-edit",
      });
      return false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return { isSaving, savedFields, save };
}

export { buildUpdateLinkPayload, useLinkEdit };
export type { LinkFieldsOverride };
