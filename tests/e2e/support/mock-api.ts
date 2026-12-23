import type { Page, Route } from "@playwright/test";

import type { UserEntryScreen } from "../../../features/account/types";
import { FOLDER_API_ERROR_CODES } from "../../../features/folders/lib/folder-api-errors";
import type { AiFailure, LinkStatus } from "../../../features/links/types";

/**
 * Controlled API responses for web e2e tests. Every request to an `/api/` path on the API
 * host is answered here, so loading, empty, error and broken-image cases are repeatable
 * without a server or an account.
 */

type ActionCounts = { open: number; dueSoon: number; overdue: number; completed: number };

type MockLink = {
  id: number;
  url: string;
  title: string;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  isVideo: boolean;
  tags: string[];
  status: LinkStatus;
  workModel: string | null;
  aiFailure?: AiFailure | null;
  isFavorite: boolean;
  isPublic?: boolean;
  folderId: number | null;
  folderName: string | null;
  folderEmoji: string | null;
  createdAt: string;
  actionCounts: ActionCounts;
  /** Who put the link in; the signed-in user (1) when omitted. */
  ownerId?: number;
};

type MockDetailAction = {
  id: number;
  title: string;
  reminderAt: string | null;
  completedAt: string | null;
  repeatDays?: string[] | null;
  repeatTime?: string | null;
  repeatUntil?: string | null;
  repeatTimezone?: string | null;
};

type MockDetail = Omit<MockLink, "actionCounts"> & {
  access: "MEMBER";
  isOwner?: boolean;
  summary: string | null;
  memo: string | null;
  sourceType: "INPUT" | "QR";
  actions: MockDetailAction[];
};

type MockAction = {
  id: number;
  title: string;
  reminderAt: string | null;
  repeatDays?: string[] | null;
  repeatTime?: string | null;
  repeatUntil?: string | null;
  completedAt: string | null;
  /** Answered as `2026-10-29T10:00:00.000Z` when omitted. */
  createdAt?: string;
  linkId: number;
  linkUrl: string;
  linkTitle: string;
  linkThumbnailUrl: string | null;
  linkFaviconUrl: string | null;
};

type MockActionStatus = "ACTIVE" | "OVERDUE" | "COMPLETED";

/** `GET /api/actions/counts` (#197). */
type ActionStatusCounts = { all: number; active: number; overdue: number; completed: number };

/** A `GET /api/notifications` item. */
type MockNotification = {
  id: number;
  title: string;
  message: string;
  firedAt: string;
  readAt: string | null;
  context: "TODO" | "ANNOUNCE";
  contextId: number;
};

type Handler = (route: Route, request: ReturnType<Route["request"]>) => Promise<unknown> | unknown;

type MockFolder = {
  id: number;
  ownerId: number;
  name: string;
  emoji: string | null;
  isShared: boolean;
  isPublic?: boolean;
  shareCounts: number;
  linkCounts: number;
  /** The signed-in user's links in it. `GET /api/folders` answers `linkCounts` when omitted. */
  myLinkCounts?: number;
};

type MockFolderMember = {
  userId: number;
  role: "OWNER" | "MEMBER";
  userNickname: string;
  avatarEmoji?: string | null;
};

/** `GET /api/folders/{id}/members` data per folder id. */
type MockFolderMembers = {
  ownerId: number;
  ownerNickname: string;
  members: MockFolderMember[];
};

const DEFAULT_FOLDERS: MockFolder[] = [
  {
    id: 1,
    ownerId: 1,
    name: "공부",
    emoji: "📚",
    isShared: false,
    isPublic: false,
    shareCounts: 0,
    linkCounts: 0,
  },
  {
    id: 2,
    ownerId: 1,
    name: "가볼 곳",
    emoji: "☕",
    isShared: false,
    isPublic: false,
    shareCounts: 0,
    linkCounts: 0,
  },
  {
    id: 9,
    ownerId: 2,
    name: "캠핑 모임",
    emoji: "🏕️",
    isShared: true,
    isPublic: false,
    shareCounts: 3,
    linkCounts: 0,
  },
];

/** Per-page control of `GET /api/folders`. Page 0 is the first batch (no cursor). */
type FolderPageControl = {
  /** Pages answered with a 500. Mutable through the returned state to recover later. */
  failPages: Set<number>;
  /** Fails every page, as when the network is down. */
  failAll: boolean;
  /** Delay in ms per page before answering. */
  delayMs: Record<number, number>;
};

/** Controls for moving a link (PATCH folderId) and copying it to a personal folder. */
type LinkMutationControl = {
  failMove: boolean;
  failCopy: boolean;
  delayMs: number;
};

type MockApiOptions = {
  links?: MockLink[];
  linkViews?: Record<number, string[]>;
  linkMutations?: Partial<LinkMutationControl>;
  folders?: MockFolder[];
  folderPages?: Partial<FolderPageControl>;
  details?: Record<number, MockDetail>;
  actions?: MockAction[];
  notifications?: MockNotification[];
  folderMembers?: Record<number, MockFolderMembers>;
  entryScreen?: UserEntryScreen;
  isForgottenExclusionConfirmSkipped?: boolean;
  /** Custom handlers checked first, keyed by `METHOD /api/path` (path without query). */
  handlers?: Record<string, Handler>;
  /** Seed the tab's `qlink-auth` record before every load (default true). */
  seedSession?: boolean;
};

/** The signed-in user (`GET /api/users/me`). */
const ME_ID = 1;

/** Image hosts used by fixtures. Routed to a real PNG or to a 404. */
const IMAGE_HOST = "https://img.alink.test";
const GOOD_IMAGE = `${IMAGE_HOST}/dev-preview-landscape.png`;
const TALL_IMAGE = `${IMAGE_HOST}/dev-preview-tall.png`;
const GOOD_FAVICON = `${IMAGE_HOST}/dev-favicon-site.png`;
const BROKEN_IMAGE = `${IMAGE_HOST}/dev-preview-broken.png`;
const SLOW_IMAGE = `${IMAGE_HOST}/dev-preview-slow.png`;

const HOUR_MS = 60 * 60 * 1000;

function iso(offsetMs: number) {
  return new Date(Date.now() + offsetMs).toISOString();
}

function envelope(data: unknown) {
  return { success: true, data, error: null };
}

function settingsData(
  theme: "light" | "dark",
  accent: "gray" | "pink" | "blue",
  entryScreen: UserEntryScreen,
  isForgottenExclusionConfirmSkipped = false,
) {
  return {
    display: { theme, accent },
    behavior: {
      allowsReminderNotification: false,
      entryScreen,
      isForgottenExclusionConfirmSkipped,
    },
    ai: { defaultProvider: null, defaultModel: null },
    providers: [],
  };
}

/** Serves the settings endpoint with the given theme and accent. */
function settingsHandler(theme: "light" | "dark", accent: "gray" | "pink" | "blue"): Handler {
  return (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(envelope(settingsData(theme, accent, "HOME"))),
    });
}

function scroll(contents: unknown[], nextCursor: string | null = null) {
  return envelope({
    isEmpty: contents.length === 0,
    contents,
    nextCursor,
    hasNext: nextCursor != null,
  });
}

/** Slices `items` by the request's offset `cursor` and `size`, as the server's cursor paging. */
function paginate<T>(items: T[], url: URL) {
  const size = Number(url.searchParams.get("size") ?? "0");
  const offset = Number(url.searchParams.get("cursor") ?? "0") || 0;
  if (!(size > 0)) {
    return { contents: items.slice(offset), nextCursor: null, pageIndex: 0 };
  }
  const end = offset + size;
  return {
    contents: items.slice(offset, end),
    nextCursor: end < items.length ? String(end) : null,
    pageIndex: Math.floor(offset / size),
  };
}

/** `count` folders, newest first: ids count..1, every `sharedEvery`-th one shared. */
function makeFolders(count: number, sharedEvery = 0): MockFolder[] {
  return Array.from({ length: count }, (_, index) => {
    const id = count - index;
    const isShared = sharedEvery > 0 && id % sharedEvery === 0;
    return {
      id,
      ownerId: isShared ? 2 : 1,
      name: `폴더 ${id}`,
      emoji: "📁",
      isShared,
      isPublic: false,
      shareCounts: isShared ? 2 : 0,
      linkCounts: id % 5,
    };
  });
}

function makeLink(overrides: Partial<MockLink> & Pick<MockLink, "id">): MockLink {
  return {
    url: `https://example.com/posts/${overrides.id}`,
    title: `링크 ${overrides.id}`,
    thumbnailUrl: GOOD_IMAGE,
    faviconUrl: null,
    isVideo: false,
    tags: ["태그"],
    status: "A",
    workModel: "gpt-4o-mini",
    isFavorite: false,
    isPublic: false,
    folderId: null,
    folderName: null,
    folderEmoji: null,
    createdAt: "2026-10-29T10:00:00.000Z",
    actionCounts: { open: 0, dueSoon: 0, overdue: 0, completed: 0 },
    ...overrides,
  };
}

function makeDetail(link: MockLink, overrides: Partial<MockDetail> = {}): MockDetail {
  const { actionCounts: _actionCounts, ...rest } = link;
  return {
    ...rest,
    access: "MEMBER",
    isOwner: isMockLinkOwner(link),
    summary: "요약 문장",
    memo: null,
    sourceType: "INPUT",
    actions: [],
    ...overrides,
  };
}

// Tiny solid PNGs: a 16:9 landscape, a 9:16 portrait and a square favicon.
const PNG_LANDSCAPE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAFElEQVR4nGNwa9pCEmIY1TAoNAAA6nLVwY418uoAAAAASUVORK5CYII=",
  "base64",
);
const PNG_TALL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAkAAAAQCAIAAABLKsIUAAAAE0lEQVR4nGM4EVWBCzGMyg16OQAGluahKo5+VwAAAABJRU5ErkJggg==",
  "base64",
);
const PNG_SQUARE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGP4sEADK2IYWhIALU1uAezSWmMAAAAASUVORK5CYII=",
  "base64",
);

async function routeImages(page: Page) {
  await page.route(`${IMAGE_HOST}/**`, async (route) => {
    const url = route.request().url();
    if (url === BROKEN_IMAGE) {
      await route.fulfill({ status: 404, body: "not found" });
      return;
    }
    if (url === SLOW_IMAGE) {
      // Never answers within the test: the image stays loading.
      await new Promise((resolve) => setTimeout(resolve, 30_000));
      await route
        .fulfill({ status: 200, contentType: "image/png", body: PNG_LANDSCAPE })
        .catch(() => {});
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: url === TALL_IMAGE ? PNG_TALL : url === GOOD_FAVICON ? PNG_SQUARE : PNG_LANDSCAPE,
    });
  });
}

/** Same rule as the server (#134): open includes due-soon (within 24 hours) and overdue. */
function countActions(
  actions: { reminderAt: string | null; completedAt: string | null }[],
): ActionCounts {
  const now = Date.now();
  const counts: ActionCounts = { open: 0, dueSoon: 0, overdue: 0, completed: 0 };
  for (const action of actions) {
    if (action.completedAt) {
      counts.completed += 1;
      continue;
    }
    counts.open += 1;
    if (!action.reminderAt) continue;
    const at = new Date(action.reminderAt).getTime();
    if (at < now) counts.overdue += 1;
    else if (at < now + 24 * HOUR_MS) counts.dueSoon += 1;
  }
  return counts;
}

function isRecentLink(link: MockLink, now: number) {
  return Date.parse(link.createdAt) >= now - 96 * HOUR_MS;
}

const DAY_MS = 24 * HOUR_MS;

function withLinkViews(link: MockLink, views: string[], now: number) {
  return {
    ...link,
    recentViewCount: views.filter((viewedAt) => Date.parse(viewedAt) >= now - 14 * DAY_MS).length,
    lastViewedAt: views.reduce<string | null>(
      (latest, viewedAt) =>
        latest === null || Date.parse(viewedAt) > Date.parse(latest) ? viewedAt : latest,
      null,
    ),
  };
}

type LinkWithViews = ReturnType<typeof withLinkViews>;

function isMockLinkOwner(link: Pick<MockLink, "ownerId">) {
  return (link.ownerId ?? ME_ID) === ME_ID;
}

function isForgottenLink(link: LinkWithViews, exclusions: Set<number>, now: number) {
  return (
    isMockLinkOwner(link) &&
    Date.parse(link.createdAt) <= now - 90 * DAY_MS &&
    (link.lastViewedAt === null || Date.parse(link.lastViewedAt) <= now - 60 * DAY_MS) &&
    !exclusions.has(link.id)
  );
}

function filterLinks(links: MockLink[], url: URL, isRecent: boolean) {
  let result = links;
  const folderId = url.searchParams.get("folderId");
  if (folderId != null) {
    result = result.filter((link) => String(link.folderId ?? 0) === folderId);
  }
  if (url.searchParams.get("isFavorite") === "true") {
    result = result.filter((link) => link.isFavorite);
  }
  const isPublic = url.searchParams.get("isPublic");
  if (isPublic === "true" || isPublic === "false") {
    result = result.filter((link) => link.isPublic === (isPublic === "true"));
  }
  const status = url.searchParams.get("status")?.toUpperCase();
  if (status !== undefined) {
    result = result.filter((link) => link.status === status);
  }
  const isOwner = url.searchParams.get("isOwner");
  if (isOwner != null) {
    result = result.filter((link) => isMockLinkOwner(link) === (isOwner === "true"));
  }
  if (isRecent) {
    const now = Date.now();
    result = result.filter((link) => isRecentLink(link, now));
  }
  return result;
}

const LEGACY_ORDERS: Record<string, { key: string; direction: "asc" | "desc" }> = {
  latest: { key: "created_at", direction: "desc" },
  earliest: { key: "created_at", direction: "asc" },
  laxico: { key: "title", direction: "asc" },
  similar: { key: "similarity", direction: "desc" },
};

/**
 * The sort a list request asks for, as #197: `orderKey` + `order` (`asc`·`desc`), the old single
 * `order` value only without `orderKey`, and per-criterion default directions. Null when the
 * request is a `COMMON_INVALID_SORT_ORDER` (400).
 */
function readListSort(
  url: URL,
  defaults: {
    key: string;
    directions: Record<string, "asc" | "desc">;
    /** The old single values this list still takes; the link ones when omitted. */
    legacy?: Record<string, { key: string; direction: "asc" | "desc" }>;
  },
): { key: string; direction: "asc" | "desc" } | null {
  const orderKey = url.searchParams.get("orderKey")?.toLowerCase() ?? null;
  const order = url.searchParams.get("order")?.toLowerCase() ?? null;
  const isDirection = (value: string | null): value is "asc" | "desc" =>
    value === "asc" || value === "desc";
  if (orderKey == null) {
    if (order == null) return { key: defaults.key, direction: defaults.directions[defaults.key] };
    if (isDirection(order)) return { key: defaults.key, direction: order };
    return (defaults.legacy ?? LEGACY_ORDERS)[order] ?? null;
  }
  if (!(orderKey in defaults.directions)) return null;
  if (order == null) return { key: orderKey, direction: defaults.directions[orderKey] };
  return isDirection(order) ? { key: orderKey, direction: order } : null;
}

const LINK_SORT_DEFAULTS = {
  key: "created_at",
  directions: {
    created_at: "desc",
    title: "asc",
    similarity: "desc",
    recent_view_count: "desc",
    last_viewed_at: "asc",
  } as Record<string, "asc" | "desc">,
};

/** Sorts links as the server; equal values keep the fixture order. */
function compareLinks(sort: { key: string; direction: "asc" | "desc" }) {
  const sign = sort.direction === "asc" ? 1 : -1;
  return (a: LinkWithViews, b: LinkWithViews) => {
    if (sort.key === "title") return sign * a.title.localeCompare(b.title, "ko");
    if (sort.key === "created_at") return sign * a.createdAt.localeCompare(b.createdAt);
    if (sort.key === "recent_view_count") {
      return sign * (a.recentViewCount - b.recentViewCount || a.id - b.id);
    }
    if (sort.key === "last_viewed_at") {
      const difference =
        Date.parse(a.lastViewedAt ?? a.createdAt) - Date.parse(b.lastViewedAt ?? b.createdAt);
      return sign * (difference || a.id - b.id);
    }
    return 0;
  };
}

/** #201: folders keep fixture order (newest first), so only the request is checked. */
const FOLDER_SORT_DEFAULTS = {
  key: "created_at",
  directions: { created_at: "desc", name: "asc", similarity: "desc" } as Record<
    string,
    "asc" | "desc"
  >,
  legacy: {
    latest: { key: "created_at", direction: "desc" },
    earliest: { key: "created_at", direction: "asc" },
    laxico: { key: "name", direction: "asc" },
    similar: { key: "similarity", direction: "desc" },
  } as Record<string, { key: string; direction: "asc" | "desc" }>,
};

const POST_SORT_DEFAULTS = {
  key: "created_at",
  directions: { created_at: "desc" } as Record<string, "asc" | "desc">,
  legacy: { latest: { key: "created_at", direction: "desc" } } as Record<
    string,
    { key: string; direction: "asc" | "desc" }
  >,
};

const NOTIFICATION_SORT_DEFAULTS = {
  key: "created_at",
  directions: { created_at: "desc", fired_at: "desc" } as Record<string, "asc" | "desc">,
  legacy: POST_SORT_DEFAULTS.legacy,
};

/** Sorts notifications as the server: `created_at` is id order, `fired_at` ties go by id. */
function compareNotifications(sort: { key: string; direction: "asc" | "desc" }) {
  const sign = sort.direction === "asc" ? 1 : -1;
  return (a: MockNotification, b: MockNotification) =>
    (sort.key === "fired_at"
      ? sign * (new Date(a.firedAt).getTime() - new Date(b.firedAt).getTime())
      : 0) || sign * (a.id - b.id);
}

const DEFAULT_ACTION_CREATED_AT = "2026-10-29T10:00:00.000Z";

function isDueAction(action: MockAction, now: number) {
  return (
    !action.completedAt &&
    action.reminderAt != null &&
    Date.parse(action.reminderAt) < now + 24 * HOUR_MS
  );
}

function matchesActionReminder(action: MockAction, reminderAt: string, now: number) {
  if (reminderAt === "due") return isDueAction(action, now);
  if (action.completedAt || action.reminderAt == null) return false;
  const at = Date.parse(action.reminderAt);
  return reminderAt === "overdue" ? at < now : at >= now;
}

/** #197: done → COMPLETED, not done with a reminder already past → OVERDUE, else ACTIVE. */
function actionStatusOf(action: { reminderAt: string | null; completedAt: string | null }) {
  if (action.completedAt) return "COMPLETED" as MockActionStatus;
  if (action.reminderAt && new Date(action.reminderAt).getTime() < Date.now()) {
    return "OVERDUE" as MockActionStatus;
  }
  return "ACTIVE" as MockActionStatus;
}

function countActionStatuses(actions: MockAction[]): ActionStatusCounts {
  const counts: ActionStatusCounts = { all: actions.length, active: 0, overdue: 0, completed: 0 };
  for (const action of actions) {
    const status = actionStatusOf(action);
    if (status === "COMPLETED") counts.completed += 1;
    else if (status === "OVERDUE") counts.overdue += 1;
    else counts.active += 1;
  }
  return counts;
}

const ACTION_SORT_DEFAULTS = {
  key: "created_at",
  directions: { reminder_at: "asc", created_at: "desc", completed_at: "desc" } as Record<
    string,
    "asc" | "desc"
  >,
};

/**
 * Sorts actions as the server: `created_at` is id order, and a missing reminder / completion goes
 * last either way.
 */
function compareActions(sort: { key: string; direction: "asc" | "desc" }) {
  const sign = sort.direction === "asc" ? 1 : -1;
  if (sort.key === "created_at") {
    return (a: MockAction, b: MockAction) => sign * (a.id - b.id);
  }
  const valueOf = (action: MockAction) =>
    sort.key === "reminder_at" ? action.reminderAt : action.completedAt;
  return (a: MockAction, b: MockAction) => {
    const left = valueOf(a);
    const right = valueOf(b);
    if (left == null || right == null) return left == null ? (right == null ? 0 : 1) : -1;
    return sign * (new Date(left).getTime() - new Date(right).getTime());
  };
}

/**
 * Signs the page in with a fake token and answers the API. Returns the mutable state, so a
 * test can change server data between requests (e.g. after a action is completed).
 */
async function mockApi(page: Page, options: MockApiOptions = {}) {
  const state = {
    links: options.links ?? [],
    linkViews: options.linkViews ?? ({} as Record<number, string[]>),
    forgottenExclusions: new Set<number>(),
    details: options.details ?? {},
    actions: options.actions ?? [],
    notifications: options.notifications ?? [],
    folders: options.folders ?? DEFAULT_FOLDERS,
    folderMembers: options.folderMembers ?? {},
    entryScreen: options.entryScreen ?? "HOME",
    isForgottenExclusionConfirmSkipped: options.isForgottenExclusionConfirmSkipped ?? false,
    folderPages: {
      failPages: new Set<number>(),
      failAll: false,
      delayMs: {},
      ...options.folderPages,
    } as FolderPageControl,
    linkMutations: {
      failMove: false,
      failCopy: false,
      delayMs: 0,
      ...options.linkMutations,
    } as LinkMutationControl,
    requests: [] as { method: string; path: string; search: string; body: unknown }[],
  };

  const shiftFolderCount = (folderId: number | null | undefined, delta: number) => {
    if (folderId == null) return;
    state.folders = state.folders.map((folder) =>
      folder.id === folderId
        ? { ...folder, linkCounts: Math.max(0, folder.linkCounts + delta) }
        : folder,
    );
  };
  const waitForLinkMutation = async () => {
    if (state.linkMutations.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, state.linkMutations.delayMs));
    }
  };

  const placeLink = (link: MockLink, folderId: number | null): MockLink => {
    const folder = state.folders.find((item) => item.id === folderId);
    return {
      ...link,
      folderId: folder ? folder.id : null,
      folderName: folder?.name ?? null,
      folderEmoji: folder?.emoji ?? null,
    };
  };
  const removeLinks = (ids: Set<number>) => {
    state.links = state.links.filter((link) => !ids.has(link.id));
    for (const id of ids) {
      delete state.details[id];
      delete state.linkViews[id];
      state.forgottenExclusions.delete(id);
    }
    state.actions = state.actions.filter((action) => !ids.has(action.linkId));
  };
  /** `DELETE /api/folders/{id}` as #165: detach, `move` (own links) or `cascade`. */
  const deleteFolder = (id: number, onDelete: string | null, targetId: number | null) => {
    const folder = state.folders.find((item) => item.id === id);
    if (!folder) return;
    const inFolder = state.links.filter((link) => link.folderId === id);
    const isMine = (link: MockLink) => (link.ownerId ?? ME_ID) === ME_ID;
    const deleted = new Set<number>();
    if (onDelete === "cascade") {
      for (const link of inFolder) {
        if (folder.isShared || isMine(link)) deleted.add(link.id);
      }
    }
    let movedCount = 0;
    state.links = state.links.map((link) => {
      if (link.folderId !== id || deleted.has(link.id)) return link;
      const isMoved = onDelete === "move" && isMine(link);
      if (isMoved) movedCount += 1;
      return placeLink(link, isMoved ? targetId : null);
    });
    for (const [linkId, detail] of Object.entries(state.details)) {
      const link = state.links.find((item) => item.id === Number(linkId));
      if (link && detail.folderId === id) {
        state.details[Number(linkId)] = {
          ...detail,
          folderId: link.folderId,
          folderName: link.folderName,
          folderEmoji: link.folderEmoji,
        };
      }
    }
    removeLinks(deleted);
    state.folders = state.folders.filter((item) => item.id !== id);
    delete state.folderMembers[id];
    state.folders = state.folders.map((item) =>
      item.id === targetId
        ? {
            ...item,
            linkCounts: item.linkCounts + movedCount,
            myLinkCounts: (item.myLinkCounts ?? item.linkCounts) + movedCount,
          }
        : item,
    );
  };
  const errorJson = (code: string, status: number) => ({
    status,
    body: { success: false, data: null, error: { code, message: code } },
  });

  if (options.seedSession !== false) {
    await page.addInitScript(() => {
      window.sessionStorage.setItem(
        "qlink-auth",
        JSON.stringify({ accessToken: "e2e-access-token", refreshToken: "e2e-refresh-token" }),
      );
    });
  }
  await routeImages(page);

  await page.route(
    (url) => url.pathname.startsWith("/api/") && !url.host.startsWith("localhost:80"),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const method = request.method();
      const path = url.pathname;
      let body: unknown = null;
      try {
        body = request.postDataJSON();
      } catch {
        body = request.postData();
      }
      state.requests.push({ method, path, search: url.search, body });

      const custom = options.handlers?.[`${method} ${path}`];
      if (custom) {
        await custom(route, request);
        return;
      }

      const json = (data: unknown, status = 200) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });

      if (method === "GET" && path === "/api/users/me") {
        return json(
          envelope({
            id: 1,
            username: "e2e",
            nickname: "테스터",
            role: "USER",
            avatarEmoji: "🌸",
            allowsPrivacy: true,
            allowsAiUsage: true,
          }),
        );
      }
      if (method === "GET" && path === "/api/users/me/settings") {
        return json(
          envelope(
            settingsData(
              "light",
              "gray",
              state.entryScreen,
              state.isForgottenExclusionConfirmSkipped,
            ),
          ),
        );
      }
      if (method === "PATCH" && path === "/api/users/me/settings") {
        const { entryScreen, isForgottenExclusionConfirmSkipped } =
          (body as {
            entryScreen?: unknown;
            isForgottenExclusionConfirmSkipped?: unknown;
          } | null) ?? {};
        if (
          isForgottenExclusionConfirmSkipped != null &&
          typeof isForgottenExclusionConfirmSkipped !== "boolean"
        ) {
          const error = errorJson("COMMON_BAD_REQUEST", 400);
          return json(error.body, error.status);
        }
        if (entryScreen != null) {
          if (entryScreen !== "HOME" && entryScreen !== "LINKS") {
            const error = errorJson("USER_400_0010", 400);
            return json(error.body, error.status);
          }
          state.entryScreen = entryScreen;
        }
        if (typeof isForgottenExclusionConfirmSkipped === "boolean") {
          state.isForgottenExclusionConfirmSkipped = isForgottenExclusionConfirmSkipped;
        }
        return json(envelope(null));
      }
      if (method === "GET" && path === "/api/users/me/home") {
        const now = Date.now();
        const links = state.links.map((link) =>
          withLinkViews(link, state.linkViews[link.id] ?? [], now),
        );
        return json(
          envelope({
            linkCount: state.links.length,
            favoriteCount: state.links.filter((link) => link.isFavorite).length,
            recentLinkCount: state.links.filter((link) => isRecentLink(link, now)).length,
            dueActionCount: state.actions.filter((action) => isDueAction(action, now)).length,
            failedLinkCount: state.links.filter(
              (link) => link.status === "F" && isMockLinkOwner(link),
            ).length,
            frequentLinkCount: links.filter((link) => link.recentViewCount >= 3).length,
            forgottenLinkCount: links.filter((link) =>
              isForgottenLink(link, state.forgottenExclusions, now),
            ).length,
          }),
        );
      }
      const folderDetailMatch = path.match(/^\/api\/folders\/(\d+)$/);
      if (method === "GET" && folderDetailMatch) {
        const folder = state.folders.find((entry) => entry.id === Number(folderDetailMatch[1]));
        if (!folder || !request.headers().authorization) {
          const error = errorJson("FOLDER_404_0001", 404);
          return json(error.body, error.status);
        }
        return json(
          envelope({ ...folder, myLinkCounts: folder.myLinkCounts ?? folder.linkCounts }),
        );
      }
      if (method === "GET" && path === "/api/folders") {
        if (!readListSort(url, FOLDER_SORT_DEFAULTS)) {
          const error = errorJson("COMMON_INVALID_SORT_ORDER", 400);
          return json(error.body, error.status);
        }
        const isOwner = url.searchParams.get("isOwner");
        const folders = state.folders.filter(
          (folder) => isOwner == null || (folder.ownerId === ME_ID) === (isOwner === "true"),
        );
        const page = paginate(folders, url);
        const delay = state.folderPages.delayMs[page.pageIndex];
        if (delay) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        if (state.folderPages.failAll || state.folderPages.failPages.has(page.pageIndex)) {
          return json({ success: false, data: null, error: { message: "SERVER_ERROR" } }, 500);
        }
        return json(
          scroll(
            page.contents.map((folder) => ({
              ...folder,
              myLinkCounts: folder.myLinkCounts ?? folder.linkCounts,
            })),
            page.nextCursor,
          ),
        );
      }
      const folderMatch = path.match(/^\/api\/folders\/(\d+)$/);
      if (folderMatch && method === "DELETE") {
        const id = Number(folderMatch[1]);
        const folder = state.folders.find((item) => item.id === id);
        // A missing source folder succeeds without option checks (#165 M2).
        if (!folder) return json(envelope(null));
        if (folder.ownerId !== ME_ID) {
          const error = errorJson(FOLDER_API_ERROR_CODES.differentOwner, 403);
          return json(error.body, error.status);
        }
        const onDelete = url.searchParams.get("onDelete")?.toLowerCase() ?? null;
        const targetParam = url.searchParams.get("targetFolderId");
        const targetId = targetParam == null ? null : Number(targetParam);
        if (onDelete === "move") {
          const target = state.folders.find((item) => item.id === targetId);
          if (!target) {
            const error = errorJson(FOLDER_API_ERROR_CODES.deleteTargetNotFound, 404);
            return json(error.body, error.status);
          }
          const targetMembers = state.folderMembers[target.id];
          const canWrite =
            target.ownerId === ME_ID ||
            (target.isShared &&
              (!targetMembers || targetMembers.members.some((member) => member.userId === ME_ID)));
          if (!canWrite) {
            const error = errorJson(FOLDER_API_ERROR_CODES.deleteTargetAccessDenied, 403);
            return json(error.body, error.status);
          }
        }
        deleteFolder(id, onDelete, targetId);
        return json(envelope(null));
      }
      const membersMatch = path.match(/^\/api\/folders\/(\d+)\/members$/);
      if (membersMatch && method === "GET") {
        const id = Number(membersMatch[1]);
        const members = state.folderMembers[id];
        if (!members) {
          const error = errorJson(FOLDER_API_ERROR_CODES.folderNotFound, 404);
          return json(error.body, error.status);
        }
        return json(envelope(members));
      }
      const memberMatch = path.match(/^\/api\/folders\/(\d+)\/members\/(\d+)$/);
      if (memberMatch && method === "DELETE") {
        const id = Number(memberMatch[1]);
        const memberId = Number(memberMatch[2]);
        const folder = state.folders.find((item) => item.id === id);
        if (!folder) {
          const error = errorJson(FOLDER_API_ERROR_CODES.folderNotFound, 404);
          return json(error.body, error.status);
        }
        if (memberId === ME_ID && folder.ownerId === ME_ID) {
          const error = errorJson(FOLDER_API_ERROR_CODES.ownerCannotLeave, 422);
          return json(error.body, error.status);
        }
        const members = state.folderMembers[id];
        if (members) {
          members.members = members.members.filter((member) => member.userId !== memberId);
        }
        if (memberId === ME_ID) {
          state.folders = state.folders.filter((item) => item.id !== id);
        }
        return json(envelope(null));
      }
      const ownerMatch = path.match(/^\/api\/folders\/(\d+)\/owner$/);
      if (ownerMatch && method === "PUT") {
        const id = Number(ownerMatch[1]);
        const nextOwnerId = (body as { ownerId?: number } | null)?.ownerId;
        const folder = state.folders.find((item) => item.id === id);
        if (!folder) {
          const error = errorJson(FOLDER_API_ERROR_CODES.transferFolderNotFound, 404);
          return json(error.body, error.status);
        }
        if (folder.ownerId !== ME_ID) {
          const error = errorJson(FOLDER_API_ERROR_CODES.differentOwner, 403);
          return json(error.body, error.status);
        }
        const members = state.folderMembers[id];
        const nextOwner = members?.members.find((member) => member.userId === nextOwnerId);
        if (!members || !nextOwner) {
          const error = errorJson(FOLDER_API_ERROR_CODES.transferMemberNotFound, 404);
          return json(error.body, error.status);
        }
        state.folderMembers[id] = {
          ownerId: nextOwner.userId,
          ownerNickname: nextOwner.userNickname,
          members: members.members
            .filter((member) => member.userId !== ME_ID)
            .map((member) =>
              member.userId === nextOwner.userId ? { ...member, role: "OWNER" } : member,
            ),
        };
        state.folders = state.folders.filter((item) => item.id !== id);
        return json(envelope(null));
      }
      if (method === "POST" && path === "/api/folders") {
        const payload = (body ?? {}) as {
          name?: string;
          emoji?: string | null;
          isShared?: boolean;
          isPublic?: boolean;
        };
        const id = Math.max(0, ...state.folders.map((folder) => folder.id)) + 1;
        state.folders = [
          {
            id,
            ownerId: 1,
            name: payload.name ?? `폴더 ${id}`,
            emoji: payload.emoji ?? null,
            isShared: Boolean(payload.isShared),
            isPublic: payload.isPublic === true,
            shareCounts: payload.isShared ? 1 : 0,
            linkCounts: 0,
          },
          ...state.folders,
        ];
        return json(envelope({ id }), 201);
      }
      if (method === "GET" && path === "/api/notifications/unread") {
        return json(envelope({ unreadCount: 0 }));
      }
      if (method === "GET" && path === "/api/notifications") {
        const sort = readListSort(url, NOTIFICATION_SORT_DEFAULTS);
        if (!sort) {
          const error = errorJson("COMMON_INVALID_SORT_ORDER", 400);
          return json(error.body, error.status);
        }
        const type = url.searchParams.get("type");
        const items = type
          ? state.notifications.filter((item) => item.context === type)
          : state.notifications;
        const page = paginate([...items].sort(compareNotifications(sort)), url);
        return json(scroll(page.contents, page.nextCursor));
      }
      if (method === "GET" && path === "/api/posts") {
        if (!readListSort(url, POST_SORT_DEFAULTS)) {
          const error = errorJson("COMMON_INVALID_SORT_ORDER", 400);
          return json(error.body, error.status);
        }
        return json(scroll([]));
      }
      if (method === "GET" && path === "/api/links") {
        const isRecent = url.searchParams.get("isRecent");
        const frequent = url.searchParams.getAll("isFrequent");
        const forgotten = url.searchParams.getAll("isForgotten");
        const owner = url.searchParams.getAll("isOwner");
        const status = url.searchParams.getAll("status");
        const includeActions = url.searchParams.getAll("includeActions");
        if (
          (isRecent != null && isRecent !== "true" && isRecent !== "false") ||
          status.length > 1 ||
          status.some((value) => !["G", "A", "C", "F"].includes(value.toUpperCase())) ||
          [frequent, forgotten, owner, includeActions].some(
            (values) =>
              values.length > 1 || values.some((value) => value !== "true" && value !== "false"),
          )
        ) {
          const error = errorJson("COMMON_INVALID_FILTER", 400);
          return json(error.body, error.status);
        }
        const sort = readListSort(url, LINK_SORT_DEFAULTS);
        if (!sort || (sort.key === "recent_view_count" && sort.direction !== "desc")) {
          const error = errorJson("COMMON_INVALID_SORT_ORDER", 400);
          return json(error.body, error.status);
        }
        const now = Date.now();
        const sorted = filterLinks(state.links, url, isRecent === "true")
          .map((link) => withLinkViews(link, state.linkViews[link.id] ?? [], now))
          .filter(
            (link) =>
              (frequent.length === 0 || link.recentViewCount >= 3 === (frequent[0] === "true")) &&
              (forgotten.length === 0 ||
                isForgottenLink(link, state.forgottenExclusions, now) ===
                  (forgotten[0] === "true")),
          )
          .sort(compareLinks(sort));
        const page = paginate(sorted, url);
        const contents =
          includeActions[0] === "false"
            ? page.contents.map((link) => ({
                ...link,
                actionCounts: { open: 0, dueSoon: 0, overdue: 0, completed: 0 },
              }))
            : page.contents;
        return json(scroll(contents, page.nextCursor));
      }
      if (method === "POST" && path === "/api/links") {
        const payload = (body ?? {}) as {
          url?: string;
          title?: string;
          folderId?: number | null;
          isPublic?: boolean;
        };
        const folder = state.folders.find(({ id }) => id === payload.folderId);
        const id = Math.max(0, ...state.links.map((link) => link.id)) + 1;
        const link = placeLink(
          makeLink({
            id,
            url: payload.url ?? `https://example.com/posts/${id}`,
            title: payload.title ?? `링크 ${id}`,
            isPublic: folder?.isPublic === true && payload.isPublic !== false,
            createdAt: new Date().toISOString(),
          }),
          payload.folderId ?? null,
        );
        state.links = [link, ...state.links];
        state.details[id] = makeDetail(link);
        shiftFolderCount(link.folderId, 1);
        return json(envelope({ id }), 201);
      }
      if (method === "PUT" && path === "/api/links/ai") {
        const id = (body as { id?: number } | null)?.id;
        if (id != null) {
          const detail = state.details[id];
          const link = state.links.find((item) => item.id === id);
          if (!detail && !link) {
            const error = errorJson("LINK_404_0001", 404);
            return json(error.body, error.status);
          }
          const isOwner = detail?.isOwner ?? (link ? isMockLinkOwner(link) : false);
          if (!isOwner) {
            const error = errorJson("LINK_403_0001", 403);
            return json(error.body, error.status);
          }
          if (detail) {
            state.details[id] = { ...detail, status: "G", aiFailure: null };
          }
          state.links = state.links.map((item) =>
            item.id === id ? { ...item, status: "G" } : item,
          );
          return json(envelope({ id }));
        }
      }
      const detailMatch = path.match(/^\/api\/links\/(\d+)$/);
      if (detailMatch) {
        const id = Number(detailMatch[1]);
        const detail = state.details[id];
        if (method === "GET") {
          if (!detail || !request.headers().authorization) {
            return json(
              {
                success: false,
                data: null,
                error: { code: "LINK_404_0001", message: "LINK_NOT_FOUND" },
              },
              404,
            );
          }
          return json(
            envelope({
              ...detail,
              aiFailure:
                detail.status === "F"
                  ? (detail.aiFailure ?? { reason: "LEGACY", providerId: null })
                  : null,
            }),
          );
        }
        if (method === "DELETE") {
          removeLinks(new Set([id]));
          return json(envelope(null));
        }
        if (method === "PATCH") {
          const payload = body as { folderId?: number | null; title?: string };
          const current = detail ?? state.links.find((link) => link.id === id);
          if (detail && payload?.title !== undefined) {
            const title = payload.title;
            state.details[id] = { ...detail, title };
            state.links = state.links.map((link) => (link.id === id ? { ...link, title } : link));
          }
          if (payload && payload.folderId != null) {
            await waitForLinkMutation();
            if (state.linkMutations.failMove) {
              return json({ success: false, data: null, error: { message: "SERVER_ERROR" } }, 500);
            }
            const targetId = payload.folderId === 0 ? null : payload.folderId;
            const folder = state.folders.find((item) => item.id === targetId);
            const moved = {
              folderId: targetId,
              folderName: folder?.name ?? null,
              folderEmoji: folder?.emoji ?? null,
              isPublic: current?.isPublic === true && folder?.isPublic === true,
            };
            if (current && current.folderId !== moved.folderId) {
              shiftFolderCount(current.folderId, -1);
              shiftFolderCount(moved.folderId, 1);
            }
            if (detail) {
              state.details[id] = { ...detail, ...moved };
            }
            state.links = state.links.map((link) =>
              link.id === id ? { ...link, ...moved } : link,
            );
          }
          return json(envelope(state.details[id] ?? null));
        }
        if (method === "PUT" && detail) {
          const payload = body as Partial<Omit<MockDetail, "isPublic">>;
          // PUT is a full replace (#134): omitted preview fields are cleared.
          const next: MockDetail = {
            ...detail,
            ...payload,
            isPublic: detail.isPublic,
            thumbnailUrl: payload.thumbnailUrl ?? null,
            faviconUrl: payload.faviconUrl ?? null,
            isVideo: payload.isVideo ?? false,
          };
          state.details[id] = next;
          state.links = state.links.map((link) =>
            link.id === id
              ? {
                  ...link,
                  title: next.title,
                  tags: next.tags,
                  thumbnailUrl: next.thumbnailUrl,
                  faviconUrl: next.faviconUrl,
                  isVideo: next.isVideo,
                }
              : link,
          );
          // The PUT response does not echo the preview fields (#134).
          const { thumbnailUrl: _t, faviconUrl: _f, isVideo: _v, ...echo } = next;
          return json(envelope(echo));
        }
      }
      const copyMatch = path.match(/^\/api\/links\/(\d+)\/copy$/);
      if (copyMatch && method === "POST") {
        await waitForLinkMutation();
        if (state.linkMutations.failCopy) {
          return json({ success: false, data: null, error: { message: "SERVER_ERROR" } }, 500);
        }
        const sourceId = Number(copyMatch[1]);
        const source = state.links.find((link) => link.id === sourceId);
        const toFolderId = (body as { toFolderId?: number | null })?.toFolderId ?? null;
        const folder = state.folders.find((item) => item.id === toFolderId);
        const newId = Math.max(0, ...state.links.map((link) => link.id)) + 1;
        if (source) {
          state.links = [
            {
              ...source,
              id: newId,
              folderId: toFolderId,
              folderName: folder?.name ?? null,
              folderEmoji: folder?.emoji ?? null,
            },
            ...state.links,
          ];
        }
        shiftFolderCount(toFolderId, 1);
        return json(envelope({ id: newId }), 201);
      }
      const favoriteMatch = path.match(/^\/api\/links\/(\d+)\/favorite$/);
      if (favoriteMatch && method === "PUT") {
        const id = Number(favoriteMatch[1]);
        const next = Boolean((body as { isFavorite?: boolean })?.isFavorite);
        state.links = state.links.map((link) =>
          link.id === id ? { ...link, isFavorite: next } : link,
        );
        if (state.details[id]) {
          state.details[id] = { ...state.details[id], isFavorite: next };
        }
        return json(envelope(null));
      }
      const viewMatch = path.match(/^\/api\/links\/(\d+)\/views$/);
      if (viewMatch && method === "POST") {
        const id = Number(viewMatch[1]);
        if (
          !request.headers().authorization ||
          !(state.details[id] || state.links.some((link) => link.id === id))
        ) {
          const error = errorJson("LINK_NOT_FOUND", 404);
          return json(error.body, error.status);
        }
        (state.linkViews[id] ??= []).push(new Date().toISOString());
        return json(envelope(null), 201);
      }
      const exclusionMatch = path.match(/^\/api\/links\/(\d+)\/forgotten-exclusion$/);
      if (exclusionMatch && method === "PUT") {
        const id = Number(exclusionMatch[1]);
        const link = state.links.find((item) => item.id === id);
        const isExcluded = (body as { isExcluded?: unknown } | null)?.isExcluded;
        if (!request.headers().authorization || !link) {
          const error = errorJson("LINK_NOT_FOUND", 404);
          return json(error.body, error.status);
        }
        if ((link.ownerId ?? ME_ID) !== ME_ID) {
          const error = errorJson("LINK_DIFFERENT_OWNER", 403);
          return json(error.body, error.status);
        }
        if (typeof isExcluded !== "boolean") {
          const error = errorJson("COMMON_BAD_REQUEST", 400);
          return json(error.body, error.status);
        }
        if (isExcluded) state.forgottenExclusions.add(id);
        else state.forgottenExclusions.delete(id);
        return json(envelope(null));
      }
      if (method === "GET" && path === "/api/actions/counts") {
        return json(envelope(countActionStatuses(state.actions)));
      }
      if (method === "GET" && path === "/api/actions") {
        const isCompleted = url.searchParams.get("isCompleted");
        const reminderAt = url.searchParams.get("reminderAt")?.toLowerCase() ?? null;
        const status = url.searchParams.get("status")?.toUpperCase() ?? null;
        const isKnownStatus = status === "ACTIVE" || status === "OVERDUE" || status === "COMPLETED";
        const isKnownReminder =
          reminderAt === "overdue" || reminderAt === "upcoming" || reminderAt === "due";
        if (
          (status != null && !isKnownStatus) ||
          (reminderAt != null && !isKnownReminder) ||
          (status != null && (isCompleted != null || reminderAt != null))
        ) {
          const error = errorJson("COMMON_INVALID_FILTER", 400);
          return json(error.body, error.status);
        }
        const sort = readListSort(url, ACTION_SORT_DEFAULTS);
        if (!sort) {
          const error = errorJson("COMMON_INVALID_SORT_ORDER", 400);
          return json(error.body, error.status);
        }
        const now = Date.now();
        const actions = state.actions
          .filter(
            (action) =>
              isCompleted == null || Boolean(action.completedAt) === (isCompleted === "true"),
          )
          .filter((action) => status == null || actionStatusOf(action) === status)
          .filter((action) => reminderAt == null || matchesActionReminder(action, reminderAt, now))
          .sort(compareActions(sort))
          .map((action) => ({
            ...action,
            createdAt: action.createdAt ?? DEFAULT_ACTION_CREATED_AT,
            status: actionStatusOf(action),
          }));
        if (reminderAt !== "due") return json(scroll(actions));
        const page = paginate(actions, url);
        return json(scroll(page.contents, page.nextCursor));
      }
      const completeMatch = path.match(/^\/api\/actions\/(\d+)\/completed$/);
      if (completeMatch && method === "PUT") {
        const id = Number(completeMatch[1]);
        const done = Boolean((body as { isCompleted?: boolean })?.isCompleted);
        const completedAt = done ? new Date().toISOString() : null;
        state.actions = state.actions.map((action) =>
          action.id === id ? { ...action, completedAt } : action,
        );
        for (const detail of Object.values(state.details)) {
          if (!detail.actions.some((action) => action.id === id)) continue;
          detail.actions = detail.actions.map((action) =>
            action.id === id ? { ...action, completedAt } : action,
          );
          state.links = state.links.map((link) =>
            link.id === detail.id ? { ...link, actionCounts: countActions(detail.actions) } : link,
          );
        }
        return json(envelope({ completedAt }));
      }
      return json(envelope(null));
    },
  );

  return state;
}

export {
  BROKEN_IMAGE,
  GOOD_FAVICON,
  ME_ID,
  GOOD_IMAGE,
  HOUR_MS,
  SLOW_IMAGE,
  TALL_IMAGE,
  countActionStatuses,
  countActions,
  envelope,
  iso,
  makeDetail,
  makeFolders,
  makeLink,
  mockApi,
  readListSort,
  scroll,
  settingsHandler,
  actionStatusOf,
};
export type {
  FolderPageControl,
  LinkMutationControl,
  MockDetail,
  MockFolder,
  MockFolderMember,
  MockFolderMembers,
  MockLink,
  MockNotification,
  MockAction,
  MockActionStatus,
  ActionCounts,
  ActionStatusCounts,
};
