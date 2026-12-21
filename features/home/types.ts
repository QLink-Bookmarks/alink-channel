import type { ApiEnvelope } from "@/features/links/types";

type HomeSummary = {
  linkCount: number;
  favoriteCount: number;
  recentLinkCount: number;
  dueActionCount: number;
};

type GetHomeSummaryResponse = ApiEnvelope<HomeSummary>;

export type { GetHomeSummaryResponse, HomeSummary };
