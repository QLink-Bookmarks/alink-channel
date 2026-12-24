import type { SortDirection } from "@/lib/list-sort";

type SourceType = "INPUT" | "QR" | "IMPORT" | "COPY";

type LinkStatus = "G" | "A" | "F" | "C";

type AiFailure = {
  reason: string;
  providerId: number | null;
};

type RepeatDay = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

type CreateLinkActionRequest = {
  title: string;
  reminderAt?: string | null;
  repeatUntil?: string | null;
  repeatDays?: RepeatDay[] | null;
  repeatTime?: string | null;
  repeatTimezone?: string | null;
};

type CreateLinkRequest = {
  isPublic?: boolean;
  url: string;
  title: string;
  summary?: string;
  tags: string[];
  memo?: string;
  // Only one of the two image fields carries a value (see `LinkPreview`).
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  isVideo?: boolean;
  sourceType: Extract<SourceType, "INPUT" | "QR">;
  folderId?: number | null;
  actions: CreateLinkActionRequest[];
};

type UpdateLinkRequest = {
  url: string;
  title: string;
  summary?: string | null;
  tags: string[];
  memo?: string | null;
  // PUT is a full replace — omitting folderId makes the server reset the link to
  // uncategorized, so always send the link's current folder.
  folderId?: number | null;
  // Same for the preview fields: omitting them clears the image (null) and the
  // video flag (false), so always resend the values from the detail.
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  isVideo?: boolean;
  sourceType: SourceType;
};

type SetLinkFavoriteRequest = {
  isFavorite: boolean;
};

type SetLinkForgottenExclusionRequest = {
  isExcluded: boolean;
};

type CopyLinkRequest = {
  fromFolderId: number;
  // null = "없음" (uncategorized / AI auto-classify), mirroring link creation.
  toFolderId: number | null;
};

type CopyLinkResponse = ApiEnvelope<{
  id: number;
}>;

type PatchLinkRequest = {
  title?: string;
  // null = "없음" (remove from folder / AI auto-classify).
  folderId?: number | null;
  memo?: string | null;
  tags?: string[] | null;
};

type SetLinkFavoriteResponse = ApiEnvelope<null>;

type CreateLinkResponse = {
  success: boolean;
  data: {
    id: number;
  };
};

type LinkAction = {
  id: number | string;
  title?: string | null;
  content?: string | null;
  done?: boolean | null;
  completed?: boolean | null;
  completedAt?: string | null;
  reminderAt?: string | null;
  dueAt?: string | null;
  repeatUntil?: string | null;
  repeatDays?: RepeatDay[] | null;
  repeatTime?: string | null;
  repeatTimezone?: string | null;
};

type PatchLinkActionsRequest = {
  actionsToCreate: CreateLinkActionRequest[];
  actionsToUpdate: (CreateLinkActionRequest & { id: number })[];
  actionIdsToDelete: number[];
};

type PatchLinkActionsResponse = ApiEnvelope<{ actions: LinkAction[] }>;

/** Fields the server matched a search query on; for app-side decisions only, never shown. */
type MatchedField = "TITLE" | "URL" | "TAGS" | "SUMMARY" | "MEMO" | "CONTENT";

/** A highlighted range of `ContentSnippet.text`: UTF-16 indexes, `end` exclusive. */
type HighlightRange = {
  start: number;
  end: number;
};

/** Short context around a body match (≤100 UTF-16 units, ellipses included). */
type ContentSnippet = {
  text: string;
  highlights: HighlightRange[];
};

/**
 * The page-body part of a link detail. `excerpt` is the server-cut excerpt (≤101 units,
 * ending in "…") or null while collecting, after a failure or for a body too short.
 * `isPending` only drives the silent re-check; it is never shown.
 */
type LinkDetailContent = {
  excerpt: string | null;
  isPending: boolean;
};

type LinkDetail = {
  access: "MEMBER";
  isPublic: boolean;
  isOwner?: boolean;
  id: number;
  url: string;
  title: string;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  isVideo: boolean;
  summary?: string | null;
  tags: string[];
  memo?: string | null;
  sourceType: SourceType;
  createdAt: string;
  folderId?: number | null;
  folderEmoji?: string | null;
  folderName?: string | null;
  actions: LinkAction[];
  workModel?: string | null;
  status?: LinkStatus | null;
  aiFailure?: AiFailure | null;
  isFavorite: boolean;
  /** null = no record (links saved before the feature); missing before the server ships it. */
  content?: LinkDetailContent | null;
};

type ApiEnvelope<TData> = {
  success: boolean;
  data: TData;
  error: {
    code: string;
    message: string;
    cause?: string | null;
    causeMessage?: string | null;
    target?: string | null;
  } | null;
};

type UpdateLinkResponse = ApiEnvelope<
  Pick<LinkDetail, "isPublic" | "sourceType" | "tags" | "thumbnailUrl" | "title" | "url"> & {
    folderId: number | null;
    memo: string | null;
    summary: string | null;
  }
>;
type PatchLinkResponse = ApiEnvelope<
  Pick<LinkDetail, "isPublic" | "tags" | "title" | "actions"> & {
    folderId: number | null;
    memo: string | null;
  }
>;
type PublicLinkSource = {
  id: number;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  isVideo: boolean;
};

type PublicLinkListItem = PublicLinkSource & { contentExcerpt: string | null };

type PublicLinkDetail = PublicLinkSource & {
  access: "PUBLIC";
  folderId: number;
  folderName: string;
  folderEmoji: string | null;
  content: { excerpt: string | null };
  actions: null;
};
type DeleteLinkResponse = ApiEnvelope<null>;

/**
 * Action counts of a link in the list response. `open` includes `dueSoon` and `overdue`.
 */
type LinkActionCounts = {
  open: number;
  dueSoon: number;
  overdue: number;
  completed: number;
};

type LinkListItem = {
  id: number;
  isPublic: boolean;
  folderId?: number | null;
  folderName?: string | null;
  folderEmoji?: string | null;
  url: string;
  title: string;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  isVideo: boolean;
  tags: string[];
  createdAt: string;
  actionCounts: LinkActionCounts;
  workModel?: string | null;
  status?: LinkStatus | null;
  aiFailure?: AiFailure | null;
  isFavorite: boolean;
  recentViewCount?: number;
  lastViewedAt?: string | null;
  /** Same excerpt as the detail; null when there is none. */
  contentExcerpt?: string | null;
  /** Empty without a search query. */
  matchedFields?: MatchedField[];
  /** Context around a body match; null without a query or a body match. */
  contentSnippet?: ContentSnippet | null;
};

type LinkScrollResponse = {
  isEmpty: boolean;
  contents: LinkListItem[];
  nextCursor: string | null;
  hasNext: boolean;
};

type GetLinksResponse = ApiEnvelope<LinkScrollResponse>;

type LinkOrderKey = "created_at" | "title" | "recent_view_count" | "last_viewed_at";

type GetLinksParams = {
  orderKey?: LinkOrderKey;
  order?: SortDirection;
  isRecent?: boolean;
  query?: string;
  folderId?: number;
  cursor?: string;
  size?: number;
  isFavorite?: boolean;
  isPublic?: boolean;
  isFrequent?: boolean;
  isForgotten?: boolean;
  status?: LinkStatus;
  isOwner?: boolean;
  includeActions?: boolean;
};

// A link preview holds at most one image: the stored main image (`thumbnailUrl`),
// or, only when there is none, the stored favicon (`faviconUrl`). Both null means
// the card falls back to the domain.
type LinkPreviewImages =
  | { thumbnailUrl: string; faviconUrl: null }
  | { thumbnailUrl: null; faviconUrl: string | null };

type LinkPreview = LinkPreviewImages & {
  title: string | null;
  isVideo: boolean;
};

type LinkPreviewResponse = ApiEnvelope<{
  url: string;
  title: string | null;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  isVideo: boolean;
}>;

export type {
  AiFailure,
  PublicLinkDetail,
  PublicLinkListItem,
  ApiEnvelope,
  CopyLinkRequest,
  CopyLinkResponse,
  CreateLinkRequest,
  CreateLinkResponse,
  ContentSnippet,
  CreateLinkActionRequest,
  DeleteLinkResponse,
  HighlightRange,
  LinkPreview,
  LinkPreviewImages,
  LinkPreviewResponse,
  RepeatDay,
  GetLinksParams,
  GetLinksResponse,
  LinkDetail,
  LinkDetailContent,
  LinkListItem,
  PatchLinkRequest,
  PatchLinkResponse,
  PatchLinkActionsRequest,
  PatchLinkActionsResponse,
  LinkActionCounts,
  LinkOrderKey,
  LinkScrollResponse,
  LinkStatus,
  LinkAction,
  MatchedField,
  SetLinkFavoriteRequest,
  SetLinkFavoriteResponse,
  SetLinkForgottenExclusionRequest,
  SourceType,
  UpdateLinkRequest,
  UpdateLinkResponse,
};
