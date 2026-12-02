import { expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { mockApi } from "./support/mock-api";

test("폴더 검색은 두 그룹의 이름을 조회하고 지우면 기본 목록으로 돌아간다", async ({ page }) => {
  const folders = [
    {
      id: 1,
      ownerId: 1,
      name: "여행 계획",
      emoji: "📁",
      isShared: false,
      shareCounts: 0,
      linkCounts: 1,
      myLinkCounts: 1,
    },
    {
      id: 2,
      ownerId: 2,
      name: "여행 공유",
      emoji: "📁",
      isShared: true,
      shareCounts: 2,
      linkCounts: 1,
      myLinkCounts: 1,
    },
  ];
  await mockApi(page, {
    folders,
    handlers: {
      "GET /api/folders": async (route, request) => {
        const query = new URL(request.url()).searchParams.get("query")?.trim() ?? "";
        const contents = folders.filter((folder) => folder.name.includes(query));
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: { isEmpty: !contents.length, contents, hasNext: false, nextCursor: null },
          },
        });
      },
    },
  });
  await page.goto("/folders");
  if (!isWideProject()) await page.getByRole("button", { name: "폴더 검색" }).click();
  const search = page.getByPlaceholder("폴더 검색");
  await search.fill("여행");
  await expect(page.getByText("여행 계획")).toBeVisible();
  await expect(page.getByText("여행 공유")).toBeVisible();
  await expect(page.getByRole("button", { name: /^미분류/ })).toBeVisible();
  await search.fill("존재하지않음");
  await expect(page.getByText("일치하는 폴더가 없어요")).toBeVisible();
  await page.getByRole("button", { name: "검색어 지우기" }).click();
  await expect(search).toHaveValue("");
});

test("액션 검색은 제목과 선택 상태를 함께 요청한다", async ({ page }) => {
  const requests: string[] = [];
  await mockApi(page, {
    handlers: {
      "GET /api/todos": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        requests.push(`${params.get("query") ?? ""}|${params.get("status") ?? ""}`);
        const contents =
          params.get("query") === "발표"
            ? [
                {
                  id: 1,
                  title: "발표 준비",
                  status: "ACTIVE",
                  createdAt: "2026-01-01T00:00:00Z",
                  linkId: 1,
                  linkUrl: "https://example.com",
                  linkTitle: "원본 링크",
                  linkThumbnailUrl: null,
                  linkFaviconUrl: null,
                },
              ]
            : [];
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: { isEmpty: !contents.length, contents, hasNext: false, nextCursor: null },
          },
        });
      },
    },
  });
  await page.goto("/todos");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  await page.getByPlaceholder("액션 검색").fill("발표");
  await expect(page.getByText("발표 준비")).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "액션 상태" })
    .getByRole("radio", { name: /진행 중/ })
    .click();
  await expect.poll(() => requests).toContain("발표|active");
  await expect(page.getByText("발표 준비")).toBeVisible();
});
