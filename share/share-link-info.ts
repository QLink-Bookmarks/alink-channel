import {
  getThumbnailCandidatesFromMeta,
  parseLinkPreviewHtml,
  resolveHttpUrl,
} from "@/features/links/lib/link-preview/parse-link-preview-html";
import {
  LINK_PREVIEW_TIME_LIMIT_MS,
  runBeforeDeadline,
  storeLinkPreviewImages,
} from "@/features/links/lib/link-preview/store-link-preview-images";

import { uploadSharedPreviewImage } from "./share-api";

type FetchedPage = {
  title: string | null;
  thumbnailCandidates: string[];
};

type SharedPagePreview = FetchedPage & {
  shouldRefetchTitle: boolean;
  needsThumbnail: boolean;
};

type PageAddress = {
  path: string;
  pathWithoutMobilePrefix: string;
  query: string;
  params: Map<string, string[]>;
};

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "igshid",
  "mc_cid",
  "mc_eid",
  "ref",
]);

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

// AI summary generates its own title, so a "title" that is really just the URL
// (the last-resort fallback, or an extracted title that happens to be
// URL-shaped) should be dropped — otherwise the AI keeps the URL as the title.
// A real web/OG title is kept so the AI can build on it.
function isUrlLikeTitle(title: string, url: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  const strip = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/+$/, "");
  if (strip(trimmed) === strip(url)) return true;
  // A bare host (optionally with a path) and no whitespace, e.g.
  // "developer.apple.com" or "developer.apple.com/wwdc".
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(trimmed)) return true;
  return false;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function readMetaValue(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

function decodeQueryPart(part: string): string {
  try {
    return decodeURIComponent(part.replace(/\+/g, " "));
  } catch {
    return part;
  }
}

function normalizePageAddress(url: string): PageAddress | null {
  const parts = /^(https?):\/\/([^/?#\s]+)([^?#]*)(?:\?([^#]*))?/i.exec(url);
  if (!parts) return null;
  const [, scheme, host, pathname, search = ""] = parts;
  const hostname = host.toLowerCase().replace(/^www\./, "");
  const prefix = `${scheme.toLowerCase()}://`;
  const normalizedPath = pathname.replace(/\/+$/, "");
  const params = new Map<string, string[]>();
  for (const part of search.split("&")) {
    if (!part) continue;
    const [key, ...rest] = part.split("=");
    const name = decodeQueryPart(key);
    const lowerName = name.toLowerCase();
    if (lowerName.startsWith("utm_") || TRACKING_PARAMS.has(lowerName)) continue;
    const values = params.get(name) ?? [];
    values.push(decodeQueryPart(rest.join("=")));
    params.set(name, values);
  }
  const query = [...params].map(([name, values]) => JSON.stringify([name, values.sort()]));
  return {
    path: `${prefix}${hostname}${normalizedPath}`,
    pathWithoutMobilePrefix: `${prefix}${hostname.replace(/^m\./, "")}${normalizedPath}`,
    query: JSON.stringify(query.sort()),
    params,
  };
}

function hasConflictingQueryValues(shared: PageAddress, og: PageAddress): boolean {
  if (shared.pathWithoutMobilePrefix !== og.pathWithoutMobilePrefix) return false;
  return [...shared.params].some(([name, values]) => {
    const ogValues = og.params.get(name);
    return (
      ogValues &&
      (ogValues.length !== values.length || values.some((value, i) => value !== ogValues[i]))
    );
  });
}

function matchMetaAddresses(url: string, ogUrls: string[]) {
  const shared = normalizePageAddress(url);
  if (!shared) return { matchingIndex: null, isStale: false };
  const addresses = ogUrls.flatMap((value, index) => {
    const resolved = value && resolveHttpUrl(value, url);
    const address = resolved ? normalizePageAddress(resolved) : null;
    return address ? [{ index, address }] : [];
  });
  const pathMatches = addresses.filter(({ address }) => address.path === shared.path);
  const exactMatches = pathMatches.filter(({ address }) => address.query === shared.query);
  if (exactMatches.length === 1) return { matchingIndex: exactMatches[0].index, isStale: false };
  return {
    matchingIndex: pathMatches.length === 1 ? pathMatches[0].index : null,
    isStale:
      exactMatches.length === 0 &&
      addresses.some(({ address }) => hasConflictingQueryValues(shared, address)),
  };
}

function getOrderedMetaValues(metaValues: Record<string, unknown> | null, key: string): string[] {
  const values = metaValues?.[key];
  return Array.isArray(values) && values.every((value) => typeof value === "string")
    ? values.map((value: string) => value.trim())
    : [];
}

function getSharedPagePreview(preprocessingResults: unknown, sharedUrl: string): SharedPagePreview {
  const pre = asRecord(preprocessingResults);
  const meta = asRecord(pre?.meta);
  const metaValues = asRecord(pre?.metaValues);
  const baseUrl = readMetaValue(pre?.baseUrl) ?? sharedUrl;
  const ogUrls = getOrderedMetaValues(metaValues, "og:url");
  const legacyOgUrl = readMetaValue(meta?.["og:url"]);
  const { matchingIndex, isStale } = matchMetaAddresses(
    sharedUrl,
    ogUrls.length === 0 && legacyOgUrl ? [legacyOgUrl] : ogUrls,
  );

  function selectValue(key: string): string | null | undefined {
    const values = getOrderedMetaValues(metaValues, key);
    if (values.length === 0) return readMetaValue(meta?.[key]);
    if (values.every((value) => value === values[0])) return values[0] || null;
    if (matchingIndex === null || values.length !== ogUrls.length) return undefined;
    return values[matchingIndex] || null;
  }

  const ogTitle = selectValue("og:title");
  const selectedTitle = ogTitle === null ? selectValue("twitter:title") : ogTitle;
  const documentTitle = readMetaValue(pre?.title);
  const fallbackTitle = readMetaValue(meta?.["og:title"]) ?? readMetaValue(meta?.["twitter:title"]);
  const title = (selectedTitle === undefined ? fallbackTitle : selectedTitle) ?? documentTitle;
  const staleFallbackTitle = isStale ? documentTitle : null;
  const ogImage = selectValue("og:image");
  const twitterImage = selectValue("twitter:image");
  const candidates = getThumbnailCandidatesFromMeta(
    { "og:image": ogImage, "twitter:image": twitterImage },
    baseUrl,
  );
  const needsThumbnail =
    (!meta && !metaValues) ||
    ogImage === undefined ||
    (candidates.length === 0 && twitterImage === undefined);
  const fallbackCandidates = needsThumbnail
    ? getThumbnailCandidatesFromMeta(
        { "og:image": meta?.["og:image"], "twitter:image": meta?.["twitter:image"] },
        baseUrl,
      )
    : candidates;

  return {
    title: staleFallbackTitle ?? title,
    thumbnailCandidates: staleFallbackTitle ? [] : fallbackCandidates,
    shouldRefetchTitle: isStale || selectedTitle === undefined,
    needsThumbnail: isStale || needsThumbnail,
  };
}

function getSharedUrl(url: string | undefined, text: string | undefined, pre: unknown): string {
  if (url?.trim()) return url.trim();
  if (pre && typeof pre === "object") {
    const preUrl = (pre as { url?: unknown }).url;
    if (typeof preUrl === "string" && preUrl.trim()) return preUrl.trim();
  }
  if (text?.trim()) return text.trim();
  return "";
}

function getSharedDomain(url: string): string {
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url.trim());
  if (!match) return url;
  return match[1].toLowerCase().replace(/^www\./, "");
}

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(?:amp|lt|gt|quot|#39|apos|nbsp);/g,
    (entity) => HTML_ENTITIES[entity] ?? entity,
  );
}

// Prefer og:title/twitter:title over <title>. Sites like YouTube's mobile web
// (m.youtube.com) serve a static <title> of just "YouTube" and inject the real
// title via client JS, but their OG tags carry it in the server HTML.
function extractTitleFromHtml(html: string): string | null {
  const ogMatch =
    /<meta[^>]+(?:property|name)=["']og:title["'][^>]*>/i.exec(html) ??
    /<meta[^>]+(?:property|name)=["']twitter:title["'][^>]*>/i.exec(html);
  if (ogMatch) {
    const content = /content=(["'])([\s\S]*?)\1/i.exec(ogMatch[0]);
    const ogTitle = content ? decodeHtmlEntities(content[2]).replace(/\s+/g, " ").trim() : "";
    if (ogTitle) return ogTitle;
  }
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";
  return title || null;
}

// Fallback when the share preprocessing didn't surface a title or meta tags (e.g. a
// bare URL shared from a non-browser app): fetch the page and read its OG/<title>
// and main image candidates. Bounded and best-effort — returns null on any failure.
async function fetchPage(url: string, shouldRefetchTitle: boolean): Promise<FetchedPage | null> {
  const controller = new AbortController();
  const deadlineAt = Date.now() + 5000;
  try {
    const response = await runBeforeDeadline(
      fetch(url, { signal: controller.signal, headers: { Accept: "text/html" } }),
      deadlineAt,
    );
    const contentType = response.headers.get("content-type");
    if (!response.ok || (contentType && !/html|xml/i.test(contentType))) return null;
    const html = await runBeforeDeadline(response.text(), deadlineAt);
    const preview = parseLinkPreviewHtml(html, response.url || url);
    return {
      title: shouldRefetchTitle ? preview.title : extractTitleFromHtml(html),
      thumbnailCandidates: preview.thumbnailCandidates,
    };
  } catch {
    return null;
  } finally {
    controller.abort();
  }
}

// Uploads the first main image candidate that works and returns its URL. Never
// throws: without a stored image the link is saved without one. Favicons are not
// handled in the share sheet.
async function storeSharedThumbnail(pageUrl: string, candidates: string[]): Promise<string | null> {
  if (candidates.length === 0) return null;
  try {
    const images = await storeLinkPreviewImages({
      pageUrl,
      thumbnailCandidates: candidates,
      uploadThumbnail: uploadSharedPreviewImage,
      deadlineAt: Date.now() + LINK_PREVIEW_TIME_LIMIT_MS,
    });
    return images.thumbnailUrl;
  } catch {
    return null;
  }
}

export {
  fetchPage,
  getSharedDomain,
  getSharedPagePreview,
  getSharedUrl,
  isHttpUrl,
  isUrlLikeTitle,
  storeSharedThumbnail,
};
export type { FetchedPage };
