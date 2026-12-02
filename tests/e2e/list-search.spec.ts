import { expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { makeDetail, makeLink, mockApi } from "./support/mock-api";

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
  const sortedRequests: string[] = [];
  await mockApi(page, {
    handlers: {
      "GET /api/todos": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        requests.push(`${params.get("query") ?? ""}|${params.get("status") ?? ""}`);
        sortedRequests.push(
          `${params.get("query") ?? ""}|${params.get("status") ?? ""}|${params.get("orderKey") ?? ""}|${params.get("cursor") ?? ""}`,
        );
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
  const statusResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/todos" &&
      url.searchParams.get("status") === "active" &&
      url.searchParams.get("query") === "발표"
    );
  });
  await page
    .getByRole("radiogroup", { name: "액션 상태" })
    .getByRole("radio", { name: /진행 중/ })
    .click();
  await statusResponse;
  await expect.poll(() => requests).toContain("발표|active");
  await expect(page.getByText("발표 준비")).toBeVisible();
  await page.getByPlaceholder("액션 검색").blur();
  await page.getByTestId("todo-filter-row-button").click();
  await expect(page.getByTestId("todo-filter-row-button")).toHaveAttribute("aria-expanded", "true");
  await page
    .getByRole("radiogroup", { name: "정렬 기준" })
    .getByRole("radio", { name: "만든 날" })
    .click();
  await expect.poll(() => sortedRequests).toContain("발표|active|created_at|");
});

test("액션 검색의 다음 페이지 실패는 이전 결과를 유지하고 같은 조건으로 재시도한다", async ({
  page,
}) => {
  let failures = 0;
  const requests: string[] = [];
  const makeTodo = (id: number) => ({
    id,
    title: `검색 결과 ${id}`,
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    linkId: id,
    linkUrl: "https://example.com",
    linkTitle: `링크 ${id}`,
    linkThumbnailUrl: null,
    linkFaviconUrl: null,
  });
  await mockApi(page, {
    handlers: {
      "GET /api/todos": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        const query = params.get("query");
        const cursor = params.get("cursor");
        requests.push(`${query ?? ""}|${cursor ?? ""}`);
        if (query === "검색" && cursor && failures++ < 4) {
          await route.fulfill({
            status: 500,
            json: { success: false, data: null, error: { message: "failed" } },
          });
          return;
        }
        const contents = query === "검색" ? [makeTodo(cursor ? 2 : 1)] : [];
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: {
              isEmpty: contents.length === 0,
              contents,
              hasNext: query === "검색" && !cursor,
              nextCursor: query === "검색" && !cursor ? "next" : null,
            },
          },
        });
      },
    },
  });
  await page.goto("/todos");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  await page.getByPlaceholder("액션 검색").fill("검색");
  await expect(page.getByText("검색 결과 1")).toBeVisible();
  await expect(page.getByText("액션 검색 결과를 불러오지 못했어요")).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(page.getByText("검색 결과 1")).toBeVisible();
  await expect(page.getByText("검색 결과 2")).toBeVisible();
  expect(requests.filter((request) => request === "검색|next")).toHaveLength(5);
});

test("모바일 검색은 동작 줄이기에서도 포커스를 옮기고 닫으면 검색 버튼으로 돌려준다", async ({
  page,
}) => {
  test.skip(isWideProject());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockApi(page);
  await page.goto("/todos");
  const open = page.getByRole("button", { name: "액션 검색" });
  await open.focus();
  await page.keyboard.press("Enter");
  const search = page.getByPlaceholder("액션 검색");
  await expect(search).toBeFocused();
  await page.getByRole("button", { name: "닫기" }).click();
  await expect(open).toBeFocused();
  await open.click();
  await expect(search).toBeFocused();
});

test("768과 769 경계 및 사이드바 접기 후 검색", async ({ page }) => {
  test.skip(!isWideProject());
  await mockApi(page);
  await page.setViewportSize({ width: 768, height: 800 });
  await page.goto("/todos");
  await page.getByRole("button", { name: "액션 검색" }).click();
  await expect(page.getByPlaceholder("액션 검색")).toBeVisible();
  await page.setViewportSize({ width: 769, height: 800 });
  await expect(page.getByPlaceholder("액션 검색")).toBeVisible();
  await expect(page.getByPlaceholder("폴더 검색")).toBeVisible();
  await page.getByRole("button", { name: "사이드바 줄이기" }).click();
  await page.getByRole("button", { name: "사이드바 펼치기" }).click();
  await expect(page.getByPlaceholder("폴더 검색")).toHaveCount(1);
  await page.getByPlaceholder("폴더 검색").fill("폴더");
});

test("늦게 도착한 이전 액션 검색이 마지막 검색을 덮지 않는다", async ({ page }) => {
  await mockApi(page, {
    handlers: {
      "GET /api/todos": async (route, request) => {
        const query = new URL(request.url()).searchParams.get("query");
        if (query === "이전") await new Promise((resolve) => setTimeout(resolve, 500));
        const contents = query
          ? [
              {
                id: query === "이전" ? 1 : 2,
                title: `${query} 결과`,
                status: "ACTIVE",
                createdAt: "2026-01-01T00:00:00Z",
                linkId: 1,
                linkUrl: "https://example.com",
                linkTitle: "링크",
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
  const search = page.getByPlaceholder("액션 검색");
  const oldRequest = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("query") === "이전",
  );
  await search.fill("이전");
  await oldRequest;
  await search.fill("마지막");
  await expect(page.getByText("마지막 결과")).toBeVisible();
  await expect(page.getByText("이전 결과")).toHaveCount(0);
});

test("모바일 폴더 상세에서 돌아오면 검색어와 결과가 유지된다", async ({ page }) => {
  test.skip(isWideProject());
  const folders = [
    {
      id: 1,
      ownerId: 1,
      name: "여행 계획",
      emoji: "📁",
      isShared: false,
      shareCounts: 0,
      linkCounts: 0,
      myLinkCounts: 0,
    },
  ];
  await mockApi(page, { folders });
  await page.goto("/folders");
  await page.getByRole("button", { name: "폴더 검색" }).click();
  await page.getByPlaceholder("폴더 검색").fill("여행");
  await page.getByRole("button", { name: /여행 계획/ }).click();
  await expect(page).toHaveURL(/\/folders\/1/);
  await page.goBack();
  await expect(page.getByPlaceholder("폴더 검색")).toHaveValue("여행");
  await expect(page.getByRole("button", { name: /여행 계획/ })).toBeVisible();
});

test("모바일 액션 상세 복귀에서 검색어와 선택한 상태를 유지한다", async ({ page }) => {
  test.skip(isWideProject());
  const link = makeLink({ id: 1, title: "원본 링크" });
  const todo = {
    id: 1,
    title: "발표 준비",
    reminderAt: null,
    completedAt: null,
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    linkId: 1,
    linkUrl: link.url,
    linkTitle: link.title,
    linkThumbnailUrl: null,
    linkFaviconUrl: null,
  };
  await mockApi(page, { links: [link], details: { 1: makeDetail(link) }, todos: [todo] });
  await page.goto("/todos");
  await page.getByRole("button", { name: "액션 검색" }).click();
  await page.getByPlaceholder("액션 검색").fill("발표");
  const active = page
    .getByRole("radiogroup", { name: "액션 상태" })
    .getByRole("radio", { name: /진행 중/ });
  await active.click();
  await page.getByText("발표 준비").click();
  await expect(page).toHaveURL(/\/links\/1/);
  await page.goBack();
  await expect(page.getByPlaceholder("액션 검색")).toHaveValue("발표");
  await expect(active).toBeChecked();
  await expect(page.getByText("발표 준비")).toBeVisible();
});

test("폴더 검색 다음 페이지 실패 후 같은 조건으로 다시 불러온다", async ({ page }) => {
  let failures = 0;
  const requests: string[] = [];
  const folder = (id: number) => ({
    id,
    ownerId: 1,
    name: `여행 ${id}`,
    emoji: "📁",
    isShared: false,
    shareCounts: 0,
    linkCounts: 0,
    myLinkCounts: 0,
  });
  await mockApi(page, {
    handlers: {
      "GET /api/folders": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        const query = params.get("query");
        const cursor = params.get("cursor");
        requests.push(`${query ?? ""}|${cursor ?? ""}`);
        if (query === "여행" && cursor && failures++ < 4) {
          await route.fulfill({
            status: 500,
            json: { success: false, data: null, error: { message: "failed" } },
          });
          return;
        }
        const contents = query === "여행" ? [folder(cursor ? 2 : 1)] : [];
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: {
              isEmpty: contents.length === 0,
              contents,
              hasNext: query === "여행" && !cursor,
              nextCursor: query === "여행" && !cursor ? "next" : null,
            },
          },
        });
      },
    },
  });
  await page.goto("/folders");
  if (!isWideProject()) await page.getByRole("button", { name: "폴더 검색" }).click();
  await page.getByPlaceholder("폴더 검색").fill("여행");
  await expect(page.getByText("여행 1")).toBeVisible();
  await expect(page.getByText("폴더 검색 결과를 불러오지 못했어요")).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(page.getByText("여행 1")).toBeVisible();
  await expect(page.getByText("여행 2")).toBeVisible();
  expect(requests.filter((request) => request === "여행|next")).toHaveLength(5);
});
