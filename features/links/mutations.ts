import * as React from "react";

import { homeQueryKeys } from "@/features/home/queries";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  copySharedFolderLink,
  createLink,
  deleteLink,
  patchLink,
  patchLinkActions,
  recordLinkView,
  setLinkFavorite,
  setLinkForgottenExclusion,
  setLinkPrivacy,
  updateLink,
} from "./api";
import {
  getLinkDetailQueryKey,
  getLinkListsQueryKey,
  invalidateLinkListAndSearchQueries,
} from "./queries";
import type {
  CopyLinkRequest,
  CreateLinkRequest,
  GetLinksParams,
  LinkDetail,
  PatchLinkActionsRequest,
  PatchLinkRequest,
  SetLinkFavoriteRequest,
  SetLinkForgottenExclusionRequest,
  UpdateLinkRequest,
} from "./types";

// The link's detail (deleted: marked stale without a refetch, which would 404), then the
// lists and the search results, so a search right after the change sees it.
function useInvalidateLinkQueries() {
  const queryClient = useQueryClient();

  return React.useCallback(
    (linkId: string | number | null, options: { isDeleted?: boolean } = {}) => {
      if (linkId != null) {
        void queryClient.invalidateQueries({
          queryKey: getLinkDetailQueryKey(linkId),
          refetchType: options.isDeleted ? "none" : "active",
        });
        if (options.isDeleted) {
          void queryClient.invalidateQueries({
            queryKey: ["folder-read"],
            predicate: (query) => query.queryKey[3] !== "link",
          });
        } else {
          void invalidatePublicLinkQueries(queryClient, linkId);
        }
      }
      void invalidateLinkListAndSearchQueries(queryClient);
    },
    [queryClient],
  );
}

function useCreateLinkMutation() {
  const invalidateLinkQueries = useInvalidateLinkQueries();
  return useMutation({
    mutationFn: (payload: CreateLinkRequest) => createLink(payload),
    onSuccess: () => {
      invalidateLinkQueries(null);
    },
  });
}

function useUpdateLinkMutation(linkId: string | number) {
  const invalidateLinkQueries = useInvalidateLinkQueries();
  return useMutation({
    mutationFn: (payload: UpdateLinkRequest) => updateLink(linkId, payload),
    onSuccess: () => {
      invalidateLinkQueries(linkId);
    },
  });
}

function usePatchLinkMutation(linkId: string | number) {
  const invalidateLinkQueries = useInvalidateLinkQueries();
  return useMutation({
    mutationFn: (payload: PatchLinkRequest) => patchLink(linkId, payload),
    onSuccess: () => {
      invalidateLinkQueries(linkId);
    },
  });
}

function usePatchLinkActionsMutation(linkId: number) {
  return useMutation({
    mutationFn: (payload: PatchLinkActionsRequest) => patchLinkActions(linkId, payload),
    networkMode: "always",
  });
}

function useDeleteLinkMutation(linkId: string | number) {
  const invalidateLinkQueries = useInvalidateLinkQueries();
  return useMutation({
    mutationFn: () => deleteLink(linkId),
    onSuccess: () => {
      invalidateLinkQueries(linkId, { isDeleted: true });
    },
  });
}

function useCopyLinkMutation(linkId: string | number) {
  const invalidateLinkQueries = useInvalidateLinkQueries();
  return useMutation({
    mutationFn: (payload: CopyLinkRequest) => copySharedFolderLink(linkId, payload),
    onSuccess: () => {
      invalidateLinkQueries(linkId);
    },
  });
}

function useSetLinkFavoriteMutation() {
  const invalidateLinkQueries = useInvalidateLinkQueries();
  return useMutation({
    mutationFn: ({
      linkId,
      payload,
    }: {
      linkId: string | number;
      payload: SetLinkFavoriteRequest;
    }) => setLinkFavorite(linkId, payload),
    onSuccess: (_response, { linkId }) => {
      invalidateLinkQueries(linkId);
    },
  });
}

function useRecordLinkViewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ linkId, authToken }: { linkId: number; authToken: string }) =>
      recordLinkView(linkId, authToken),
    networkMode: "always",
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: getLinkListsQueryKey(),
        refetchType: "none",
      });
      void queryClient.invalidateQueries({
        queryKey: homeQueryKeys.summary(),
        refetchType: "none",
      });
    },
  });
}

function useSetLinkForgottenExclusionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      linkId,
      payload,
    }: {
      linkId: number;
      payload: SetLinkForgottenExclusionRequest;
    }) => {
      const response = await setLinkForgottenExclusion(linkId, payload);
      if (!response.success) {
        throw new Error("Link exclusion could not be updated");
      }
      return response;
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getLinkListsQueryKey(),
          predicate: ({ queryKey }) =>
            typeof (queryKey[2] as GetLinksParams | undefined)?.isForgotten === "boolean",
        }),
        queryClient.invalidateQueries({ queryKey: homeQueryKeys.summary() }),
      ]),
  });
}

function useSetLinkPrivacyMutation() {
  const queryClient = useQueryClient();
  const refreshVisibility = (id: number) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getLinkDetailQueryKey(id) }),
      invalidateLinkListAndSearchQueries(queryClient),
      invalidatePublicLinkQueries(queryClient, id),
    ]);
  return useMutation({
    mutationFn: ({ id, isPublic }: { id: number; isPublic: boolean }) =>
      setLinkPrivacy(id, { isPublic }),
    onError: (_error, { id }) => refreshVisibility(id),
    onSuccess: async (response, { id }) => {
      const queryKey = getLinkDetailQueryKey(id);
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<LinkDetail>(
        queryKey,
        (detail) => detail && { ...detail, isPublic: response.data.isPublic },
      );
      await refreshVisibility(id);
    },
  });
}

function invalidatePublicLinkQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  linkId: number | string,
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["resource-read", "links", Number(linkId)] }),
    queryClient.invalidateQueries({ queryKey: ["folder-read"] }),
  ]);
}

export {
  useCopyLinkMutation,
  useCreateLinkMutation,
  useDeleteLinkMutation,
  usePatchLinkMutation,
  usePatchLinkActionsMutation,
  useRecordLinkViewMutation,
  useSetLinkFavoriteMutation,
  useSetLinkForgottenExclusionMutation,
  useSetLinkPrivacyMutation,
  useUpdateLinkMutation,
};
