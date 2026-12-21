import type { PublicFolderPage } from "@/features/folders/types";
import { type ApiRequestConfig, api } from "@/lib/api-client";
import { getAccessTokenFromStore } from "@/stores/auth";

import { LinkAccessDenied } from "./lib/is-link-not-found";
import type {
  ApiEnvelope,
  CopyLinkRequest,
  CopyLinkResponse,
  CreateLinkRequest,
  CreateLinkResponse,
  DeleteLinkResponse,
  GetLinksParams,
  GetLinksResponse,
  LinkDetail,
  LinkPreviewResponse,
  PatchLinkActionsRequest,
  PatchLinkActionsResponse,
  PatchLinkRequest,
  PatchLinkResponse,
  PublicLinkDetail,
  PublicLinkListItem,
  SetLinkFavoriteRequest,
  SetLinkFavoriteResponse,
  SetLinkForgottenExclusionRequest,
  UpdateLinkRequest,
  UpdateLinkResponse,
} from "./types";

async function createLink(payload: CreateLinkRequest) {
  return api.post<CreateLinkResponse, CreateLinkRequest>("/api/links", payload);
}

async function getLinkDetail(linkId: string | number) {
  const response = await api.get<ApiEnvelope<LinkDetail | PublicLinkDetail>>(
    `/api/links/${linkId}`,
  );
  const detail = response.data;
  if (detail?.access !== "MEMBER") throw new LinkAccessDenied();
  return { ...response, data: detail };
}

async function getLinkAccess(linkId: number, read: ApiRequestConfig) {
  return api.get<ApiEnvelope<LinkDetail | PublicLinkDetail>>(`/api/links/${linkId}`, read);
}

function getPublicFolderLinks(
  params: Pick<GetLinksParams, "folderId" | "cursor" | "orderKey" | "order" | "size">,
  read: ApiRequestConfig,
) {
  return api.get<ApiEnvelope<PublicFolderPage<PublicLinkListItem>>>("/api/links", {
    ...read,
    params,
  });
}

async function getLinks(params: GetLinksParams = {}) {
  return api.get<GetLinksResponse>("/api/links", { params });
}

// The preview API may live on its own host, so the full URL comes from the
// environment. It uses the same bearer token; cookies are not needed.
async function getLinkPreview(url: string, config: { timeout?: number } = {}) {
  const previewApiUrl = process.env.EXPO_PUBLIC_LINK_PREVIEW_URL;
  if (!previewApiUrl) {
    throw new Error("EXPO_PUBLIC_LINK_PREVIEW_URL is not set");
  }
  return api.post<LinkPreviewResponse, { url: string }>(
    previewApiUrl,
    { url },
    { ...config, withCredentials: false },
  );
}

async function updateLink(linkId: string | number, payload: UpdateLinkRequest) {
  return api.put<UpdateLinkResponse, UpdateLinkRequest>(`/api/links/${linkId}`, payload);
}

async function patchLink(linkId: string | number, payload: PatchLinkRequest) {
  return api.patch<PatchLinkResponse, PatchLinkRequest>(`/api/links/${linkId}`, payload);
}

async function patchLinkActions(linkId: number, payload: PatchLinkActionsRequest) {
  return api.patch<PatchLinkActionsResponse, PatchLinkActionsRequest>(
    `/api/links/${linkId}/actions`,
    payload,
  );
}

async function deleteLink(linkId: string | number) {
  return api.delete<DeleteLinkResponse>(`/api/links/${linkId}`);
}

async function setLinkFavorite(linkId: string | number, payload: SetLinkFavoriteRequest) {
  return api.put<SetLinkFavoriteResponse, SetLinkFavoriteRequest>(
    `/api/links/${linkId}/favorite`,
    payload,
  );
}

async function recordLinkView(linkId: number, authToken: string) {
  const response = await api.post<ApiEnvelope<null>>(`/api/links/${linkId}/views`, undefined, {
    authToken,
    withCredentials: false,
    // Keep this request out of the shared 401 refresh and sign-out path.
    validateStatus: (status) => status === 201 || status === 401,
  });
  if (!response?.success) {
    throw new Error("Link view could not be recorded");
  }
}

function setLinkForgottenExclusion(linkId: number, payload: SetLinkForgottenExclusionRequest) {
  return api.put<ApiEnvelope<null>, SetLinkForgottenExclusionRequest>(
    `/api/links/${linkId}/forgotten-exclusion`,
    payload,
    { authToken: getAccessTokenFromStore(), withCredentials: false },
  );
}

async function setLinkPrivacy(linkId: string | number, payload: { isPublic: boolean }) {
  return api.put<ApiEnvelope<{ isPublic: boolean }>, typeof payload>(
    `/api/links/${linkId}/privacy`,
    payload,
  );
}

async function copySharedFolderLink(linkId: string | number, payload: CopyLinkRequest) {
  return api.post<CopyLinkResponse, CopyLinkRequest>(`/api/links/${linkId}/copy`, payload);
}

export {
  copySharedFolderLink,
  createLink,
  deleteLink,
  getLinkDetail,
  getLinkAccess,
  getPublicFolderLinks,
  getLinkPreview,
  getLinks,
  patchLink,
  patchLinkActions,
  recordLinkView,
  setLinkFavorite,
  setLinkForgottenExclusion,
  setLinkPrivacy,
  updateLink,
};
