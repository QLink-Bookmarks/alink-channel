import type { LinkDetail } from "../types";
import { buildUpdateLinkPayload } from "./use-link-edit";

test("keeps the latest detail metadata in a full replacement", () => {
  const detail: LinkDetail = {
    id: 1,
    access: "MEMBER",
    isOwner: true,
    isPublic: false,
    title: "영상",
    url: "https://example.com/watch",
    summary: "처음 요약",
    folderId: 2,
    tags: ["영상"],
    memo: "기존 메모",
    thumbnailUrl: "https://example.com/thumbnail.jpg",
    faviconUrl: "https://example.com/favicon.ico",
    isVideo: true,
    sourceType: "QR",
    actions: [],
    createdAt: "2026-12-16T01:00:00Z",
    isFavorite: false,
  };

  expect(
    buildUpdateLinkPayload(detail, { title: "고친 영상", summary: null, folderId: null }),
  ).toEqual({
    title: "고친 영상",
    url: detail.url,
    summary: null,
    folderId: null,
    tags: detail.tags,
    memo: detail.memo,
    thumbnailUrl: detail.thumbnailUrl,
    faviconUrl: detail.faviconUrl,
    isVideo: true,
    sourceType: "QR",
  });
});
