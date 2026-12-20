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

const ACTIONS_WIRE_KEY = "todos";
const ACTION_COUNTS_WIRE_KEY = "todoCounts";
const INCLUDE_ACTIONS_WIRE_KEY = "includeTodos";
const ACTIONS_TO_CREATE_WIRE_KEY = "todosToCreate";
const ACTIONS_TO_UPDATE_WIRE_KEY = "todosToUpdate";
const ACTION_IDS_TO_DELETE_WIRE_KEY = "todoIdsToDelete";

const REQUEST_KEYS: Record<string, string> = {
  actions: ACTIONS_WIRE_KEY,
  actionsToCreate: ACTIONS_TO_CREATE_WIRE_KEY,
  actionsToUpdate: ACTIONS_TO_UPDATE_WIRE_KEY,
  actionIdsToDelete: ACTION_IDS_TO_DELETE_WIRE_KEY,
  includeActions: INCLUDE_ACTIONS_WIRE_KEY,
};

const RESPONSE_KEYS: Record<string, string> = {
  [ACTIONS_WIRE_KEY]: "actions",
  [ACTION_COUNTS_WIRE_KEY]: "actionCounts",
};

function renameKeys<T>(source: T, keys: Record<string, string>): T {
  if (!source || typeof source !== "object" || Array.isArray(source)) return source;
  const renamed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) renamed[keys[key] ?? key] = value;
  return renamed as T;
}

function mapEnvelopeData<T extends { data?: unknown }>(response: T): T {
  return { ...response, data: renameKeys(response.data, RESPONSE_KEYS) };
}

async function createLink(payload: CreateLinkRequest) {
  return api.post<CreateLinkResponse, CreateLinkRequest>(
    "/api/links",
    renameKeys(payload, REQUEST_KEYS),
  );
}

async function getLinkDetail(linkId: string | number) {
  const response = mapEnvelopeData(
    await api.get<ApiEnvelope<LinkDetail | PublicLinkDetail>>(`/api/links/${linkId}`),
  );
  const detail = response.data;
  if (detail?.access !== "MEMBER") throw new LinkAccessDenied();
  return { ...response, data: detail };
}

async function getLinkAccess(linkId: number, read: ApiRequestConfig) {
  return mapEnvelopeData(
    await api.get<ApiEnvelope<LinkDetail | PublicLinkDetail>>(`/api/links/${linkId}`, read),
  );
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
  const response = await api.get<GetLinksResponse>("/api/links", {
    params: renameKeys(params, REQUEST_KEYS),
  });
  const page = response.data;
  if (!page) return response;
  return {
    ...response,
    data: { ...page, contents: page.contents.map((item) => renameKeys(item, RESPONSE_KEYS)) },
  };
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
  const response = await api.patch<PatchLinkResponse, PatchLinkRequest>(
    `/api/links/${linkId}`,
    renameKeys(payload, REQUEST_KEYS),
  );
  return mapEnvelopeData(response);
}

async function patchLinkActions(linkId: number, payload: PatchLinkActionsRequest) {
  const response = await api.patch<PatchLinkActionsResponse, PatchLinkActionsRequest>(
    `/api/links/${linkId}/actions`,
    renameKeys(payload, REQUEST_KEYS),
  );
  return mapEnvelopeData(response);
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
