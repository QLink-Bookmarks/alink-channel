import type { LinkCardStatusVariant } from "@/features/links/components/link-card/link-card";
import { getAiFailureCardStatus } from "@/features/links/lib/ai-failure-reason";
import type {
  ContentSnippet,
  LinkActionCounts,
  LinkListItem,
  LinkStatus,
} from "@/features/links/types";

function getDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Card-ready action counts. `normal` excludes the due-soon and overdue actions, so the three
 * kinds never overlap. `allDone` is true when every linked action is completed.
 * `label` is the tooltip text and the accessible name, e.g. "액션 1개, 임박 1개, 기한 지남 1개".
 */
type ActionCountSummary = {
  normal: number;
  dueSoon: number;
  overdue: number;
  allDone: boolean;
  label: string;
};

/** Returns null when the link has no action at all, so the card shows nothing. */
function mapActionCounts(counts: LinkActionCounts | null | undefined): ActionCountSummary | null {
  if (!counts) {
    return null;
  }
  const open = Math.max(counts.open, 0);
  const completed = Math.max(counts.completed, 0);
  if (open + completed === 0) {
    return null;
  }
  if (open === 0) {
    return { normal: 0, dueSoon: 0, overdue: 0, allDone: true, label: "액션 모두 완료" };
  }
  const dueSoon = Math.min(Math.max(counts.dueSoon, 0), open);
  const overdue = Math.min(Math.max(counts.overdue, 0), open - dueSoon);
  const normal = open - dueSoon - overdue;
  const label = [
    [normal, "액션"],
    [dueSoon, "임박"],
    [overdue, "기한 지남"],
  ]
    .filter(([count]) => (count as number) > 0)
    .map(([count, name]) => `${name} ${count}개`)
    .join(", ");
  return { normal, dueSoon, overdue, allDone: false, label };
}

type MappedLink = {
  id: number;
  url: string;
  domain: string;
  title: string;
  tags: string[];
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  isVideo: boolean;
  actionCounts: ActionCountSummary | null;
  statusLabel: string | null;
  statusVariant: LinkCardStatusVariant;
  /** The card's one-line excerpt; null hides the line. */
  excerpt: string | null;
  /** Search context shown instead of the excerpt; only for a body match without a title match. */
  snippet: ContentSnippet | null;
};

/**
 * Returns the in-progress / failed status meta. A (success) is intentionally not surfaced here —
 * successful AI runs are shown via summaryModelLabel ("요약 모델 - {workModel}") on the detail.
 */
function formatLinkStatus(
  status: LinkStatus | null | undefined,
  workModel: string | null | undefined,
): { label: string | null; variant: LinkCardStatusVariant } {
  switch (status) {
    case "G":
      return { label: "AI 생성 중...", variant: "progress" };
    case "F":
      return {
        label: workModel ? `${workModel} 생성 실패` : "AI 생성 실패",
        variant: "error",
      };
    default:
      return { label: null, variant: null };
  }
}

function formatSummaryModelLabel(
  status: LinkStatus | null | undefined,
  workModel: string | null | undefined,
): string | null {
  if (status !== "A" || !workModel) {
    return null;
  }
  return `요약 모델 - ${workModel}`;
}

/**
 * The search context a card shows in place of its excerpt: only when the body matched and
 * the title did not (a title match keeps the excerpt and highlights the title instead).
 * A link that matched the memo and the body still gets it, inside the metadata group.
 */
function getCardSnippet(item: LinkListItem): ContentSnippet | null {
  const matchedFields = item.matchedFields ?? [];
  if (!matchedFields.includes("CONTENT") || matchedFields.includes("TITLE")) {
    return null;
  }
  const snippet = item.contentSnippet;
  return snippet?.text ? snippet : null;
}

function mapLinkListItem(item: LinkListItem): MappedLink {
  const { label, variant } =
    item.status === "F"
      ? getAiFailureCardStatus(item.aiFailure?.reason)
      : formatLinkStatus(item.status, item.workModel);
  return {
    id: item.id,
    url: item.url,
    domain: getDomainFromUrl(item.url),
    title: item.title,
    tags: item.tags,
    thumbnailUrl: item.thumbnailUrl ?? null,
    faviconUrl: item.faviconUrl ?? null,
    isVideo: Boolean(item.isVideo),
    actionCounts: mapActionCounts(item.actionCounts),
    statusLabel: label,
    statusVariant: variant,
    excerpt: item.contentExcerpt || null,
    snippet: getCardSnippet(item),
  };
}

export {
  formatLinkStatus,
  formatSummaryModelLabel,
  getCardSnippet,
  getDomainFromUrl,
  mapLinkListItem,
  mapActionCounts,
};
export type { MappedLink, ActionCountSummary };
