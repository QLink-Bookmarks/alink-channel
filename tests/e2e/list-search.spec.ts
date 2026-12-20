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
  await expect(search).toBeFocused();
  await expect(page.getByText("일치하는 폴더가 없어요")).toHaveCount(0);
  await expect(page.getByText("여행 계획")).toBeVisible();
  await page.getByRole("button", { name: "공유 폴더 펼치기" }).click();
  await expect(page.getByText("여행 공유")).toBeVisible();
});

test("액션 검색은 제목과 선택 상태를 함께 요청한다", async ({ page }) => {
  const requests: string[] = [];
  const sortedRequests: string[] = [];
  await mockApi(page, {
    handlers: {
      "GET /api/actions": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        requests.push(`${params.get("query") ?? ""}|${params.get("status") ?? ""}`);
        sortedRequests.push(
          `${params.get("query") ?? ""}|${params.get("status") ?? ""}|${params.get("orderKey") ?? ""}|${params.get("cursor") ?? ""}`,
        );
        const query = params.get("query");
        const contents =
          query === "발표" || (!query && params.get("status") === "active")
            ? [
                {
                  id: 1,
                  title: query ? "발표 준비" : "현재 상태의 전체 액션",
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
  await page.goto("/actions");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  await page.getByPlaceholder("액션 검색").fill("발표");
  await expect(page.getByText("발표 준비")).toBeVisible();
  const statusResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/actions" &&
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
  await page.getByTestId("action-filter-row-button").click();
  await expect(page.getByTestId("action-filter-row-button")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page
    .getByRole("radiogroup", { name: "정렬 기준" })
    .getByRole("radio", { name: "만든 날" })
    .click();
  await expect.poll(() => sortedRequests).toContain("발표|active|created_at|");
  await page.getByRole("button", { name: "검색어 지우기" }).click();
  await expect(page.getByRole("radio", { name: /진행 중/ })).toBeChecked();
  await expect(page.getByText("현재 상태의 전체 액션")).toBeVisible();
  await expect(page.getByPlaceholder("액션 검색")).toBeFocused();
});

test("액션 검색의 다음 페이지 실패는 이전 결과를 유지하고 같은 조건으로 재시도한다", async ({
  page,
}) => {
  let failures = 0;
  const requests: string[] = [];
  const makeAction = (id: number) => ({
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
      "GET /api/actions": async (route, request) => {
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
        const contents = query === "검색" ? [makeAction(cursor ? 2 : 1)] : [];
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
  await page.goto("/actions");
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

test("액션 검색의 로딩과 오류 이후 X로 기본 목록을 복구한다", async ({ page }) => {
  let releaseError: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    releaseError = resolve;
  });
  await mockApi(page, {
    actions: [
      {
        id: 1,
        title: "기본 액션",
        linkId: 1,
        linkUrl: "https://example.com",
        linkTitle: "원본 링크",
        linkThumbnailUrl: null,
        linkFaviconUrl: null,
        reminderAt: null,
        completedAt: null,
      },
    ],
  });
  await page.route(
    (url) => url.pathname === "/api/actions" && url.searchParams.get("query") === "오류",
    async (route) => {
      await pending;
      await route.fulfill({
        status: 500,
        json: { success: false, data: null, error: { message: "failed" } },
      });
    },
  );
  await page.goto("/actions");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  await expect(page.getByText("기본 액션")).toBeVisible();
  await page.getByPlaceholder("액션 검색").fill("오류");
  try {
    await expect(page.getByText("검색 중…")).toBeVisible();
  } finally {
    releaseError();
  }
  await expect(page.getByText("액션 검색 결과를 불러오지 못했어요")).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  await page.getByRole("button", { name: "검색어 지우기" }).click();
  await expect(page.getByText("액션 검색 결과를 불러오지 못했어요")).toHaveCount(0);
  await expect(page.getByText("기본 액션")).toBeVisible();
});

test("모바일 검색은 동작 줄이기에서도 포커스를 옮기고 닫으면 검색 버튼으로 돌려준다", async ({
  page,
}) => {
  test.skip(isWideProject());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockApi(page);
  await page.goto("/actions");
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
  await page.goto("/actions");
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
      "GET /api/actions": async (route, request) => {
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
  await page.goto("/actions");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  const search = page.getByPlaceholder("액션 검색");
  const oldRequest = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("query") === "이전",
  );
  await search.fill("이전");
  await oldRequest;
  await page.getByRole("button", { name: "검색어 지우기" }).click();
  await expect(search).toBeFocused();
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
  const action = {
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
  await mockApi(page, { links: [link], details: { 1: makeDetail(link) }, actions: [action] });
  await page.goto("/actions");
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
  await expect(page.getByRole("button", { name: "검색어 지우기" })).toBeVisible();
  await expect(active).toBeChecked();
  await expect(page.getByText("발표 준비")).toBeVisible();
});

test("웹 와이드 검색바의 높이, 표면과 포커스가 목록에 맞는다", async ({ page }) => {
  test.skip(!isWideProject());
  await mockApi(page, {
    folders: [
      {
        id: 1,
        ownerId: 1,
        name: "여행 계획",
        emoji: "📁",
        linkCounts: 0,
        isShared: false,
        shareCounts: 0,
      },
    ],
  });
  await page.goto("/actions");
  const activeChip = page.getByRole("radio", { name: /진행 중/ });
  const chipSurface = activeChip.locator(":scope > div").first();
  const folder = page.getByRole("button", { name: /여행 계획/ });
  const folderEmoji = folder.getByText("📁");
  const folderSearch = page.getByPlaceholder("폴더 검색");
  const actionSearch = page.getByPlaceholder("액션 검색");
  const actionField = actionSearch.locator("..");
  const folderField = folderSearch.locator("..");
  const fieldStyle = (field: typeof actionField) =>
    field.evaluate((element) => {
      const { backgroundColor, borderTopColor, borderTopWidth, boxShadow } =
        getComputedStyle(element);
      return { backgroundColor, borderTopColor, borderTopWidth, boxShadow };
    });

  await expect(activeChip).toBeVisible();
  const actionStyle = await fieldStyle(actionField);
  expect(actionStyle).toEqual({ ...(await fieldStyle(chipSurface)), boxShadow: "none" });
  expect((await actionField.boundingBox())?.height).toBe(32);
  expect((await chipSurface.boundingBox())?.height).toBe(32);
  expect(await fieldStyle(folderField)).toMatchObject({
    backgroundColor: "rgba(0, 0, 0, 0)",
    borderTopWidth: "1px",
    boxShadow: "none",
  });
  expect((await folderField.boundingBox())?.height).toBe(32);
  const folderIcon = folderField.getByTestId("topbar-search-left-slot");
  expect((await folderIcon.boundingBox())?.x).toBe((await folderEmoji.boundingBox())?.x);

  for (const [input, field, neighbor] of [
    [actionSearch, actionField, activeChip],
    [folderSearch, folderField, folder],
  ]) {
    const box = await field.boundingBox();
    const neighborBox = await neighbor.boundingBox();
    const style = await fieldStyle(field);
    await input.click();
    expect(await field.boundingBox()).toEqual(box);
    expect(await neighbor.boundingBox()).toEqual(neighborBox);
    const focusedStyle = await fieldStyle(field);
    expect(focusedStyle.borderTopColor).not.toBe(style.borderTopColor);
    expect(focusedStyle).toEqual({ ...style, borderTopColor: focusedStyle.borderTopColor });
    await input.fill(" ");
    const clear = field.getByRole("button", { name: "검색어 지우기" });
    expect((await clear.boundingBox())?.width).toBe(32);
    const icon = clear.locator("svg");
    await page.mouse.move(0, 0);
    const muted = await icon.evaluate((element) => getComputedStyle(element).color);
    await clear.hover();
    expect(await icon.evaluate((element) => getComputedStyle(element).color)).not.toBe(muted);
    await clear.click({ clickCount: 2 });
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(activeChip).not.toBeChecked();
    await expect(page).toHaveURL(/\/actions$/);
  }
});

test("모바일 목록 검색의 X와 닫기는 키보드와 터치에서 독립적으로 동작한다", async ({ page }) => {
  test.skip(isWideProject());
  await mockApi(page);
  await page.goto("/actions");
  const open = page.getByRole("button", { name: "액션 검색" });
  await open.tap();
  const input = page.getByPlaceholder("액션 검색");
  const clear = page.getByRole("button", { name: "검색어 지우기" });
  const close = page.getByRole("button", { name: "닫기" });
  const fieldStyle = () =>
    input.evaluate((element) => {
      const { borderRadius, borderTopWidth } = getComputedStyle(element.parentElement!);
      const { fontSize } = getComputedStyle(element);
      return {
        borderRadius,
        borderTopWidth,
        fontSize,
        height: element.parentElement!.offsetHeight,
      };
    });
  await expect(input).toBeFocused();
  const focusedStyle = {
    borderRadius: "9999px",
    borderTopWidth: "2px",
    fontSize: "12px",
    height: 45,
  };
  const idleStyle = { ...focusedStyle, borderTopWidth: "1px", height: 43 };
  expect(await fieldStyle()).toEqual(focusedStyle);
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  expect(await fieldStyle()).toEqual(idleStyle);
  await input.fill(" ");
  await input.blur();
  expect(await fieldStyle()).toEqual(idleStyle);
  await expect(clear).toBeVisible();
  await input.focus();
  expect(await fieldStyle()).toEqual(focusedStyle);
  await page.keyboard.press("Tab");
  await expect(clear).toBeFocused();
  expect(await clear.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe("none");
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await page.keyboard.insertText("끝");
  await page.keyboard.press("Backspace");
  await expect(clear).toHaveCount(0);

  await input.fill("액션".repeat(100));
  const clearBox = (await clear.boundingBox())!;
  const closeBox = (await close.boundingBox())!;
  expect(clearBox.width).toBe(44);
  expect(clearBox.height).toBe(44);
  expect(closeBox.x - (clearBox.x + clearBox.width)).toBe(8);
  await clear.tap();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await page.keyboard.insertText("새 입력");
  await close.tap();
  await expect(open).toBeFocused();
  await open.tap();
  await expect(input).toHaveValue("");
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
        const contents =
          query === "여행"
            ? cursor
              ? [folder(13)]
              : Array.from({ length: 12 }, (_, index) => folder(index + 1))
            : [];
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
  const first = page.getByText("여행 1", { exact: true });
  await expect(first).toBeVisible();
  await expect
    .poll(async () => {
      await first.evaluate((element) => {
        let container = element.parentElement;
        while (container && !/(auto|scroll)/.test(getComputedStyle(container).overflowY)) {
          container = container.parentElement;
        }
        if (!container) throw new Error("search results scroll container missing");
        container.scrollTop = container.scrollHeight;
        container.dispatchEvent(new Event("scroll", { bubbles: true }));
      });
      return requests.includes("여행|next");
    })
    .toBe(true);
  await expect(page.getByText("폴더 검색 결과를 불러오지 못했어요")).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(first).toBeVisible();
  await expect(page.getByText("여행 13", { exact: true })).toBeVisible();
  expect(requests.filter((request) => request === "여행|next")).toHaveLength(5);
});

test("모바일 목록마다 검색 열림과 검색어를 유지한다", async ({ page }) => {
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
  await page.addStyleTag({ content: "#error-toast { pointer-events: none !important; }" });
  await page.getByRole("button", { name: "폴더 검색" }).click();
  await page.getByPlaceholder("폴더 검색").fill("여행");
  await page.getByRole("button", { name: "액션", exact: true }).click();
  await page.getByRole("button", { name: "액션 검색" }).click();
  await page.getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "폴더", exact: true }).click();
  await expect(page.getByPlaceholder("폴더 검색")).toHaveValue("여행");
  await expect(page.getByText("여행 계획")).toBeVisible();
});

test("와이드 액션 검색 뒤 모바일에서도 검색어를 볼 수 있다", async ({ page }) => {
  test.skip(!isWideProject());
  await mockApi(page);
  await page.goto("/actions");
  await page.getByPlaceholder("액션 검색").fill("발표");
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(page.getByPlaceholder("액션 검색")).toHaveValue("발표");
});

test("와이드 액션 검색에서 연속 입력해도 입력 인스턴스와 포커스가 유지된다", async ({ page }) => {
  test.skip(!isWideProject());
  await mockApi(page);
  await page.goto("/actions");
  const input = page.getByPlaceholder("액션 검색");
  await input.focus();
  const original = await input.elementHandle();
  await input.pressSequentially("travel");
  await expect(input).toHaveValue("travel");
  await expect(input).toBeFocused();
  expect(await original?.evaluate((element) => element.isConnected)).toBe(true);
  await input.fill("");
  await input.dispatchEvent("compositionstart", { data: "ㅎ" });
  await input.fill("여");
  await input.dispatchEvent("compositionupdate", { data: "여" });
  await input.fill("여행");
  await input.dispatchEvent("compositionend", { data: "여행" });
  await expect(input).toHaveValue("여행");
  await expect(input).toBeFocused();
  expect(await original?.evaluate((element) => element.isConnected)).toBe(true);
});

test("열린 모바일 검색의 진입 버튼은 탭 순서에서 빠진다", async ({ page }) => {
  test.skip(isWideProject());
  await mockApi(page);
  await page.goto("/actions");
  await page.getByRole("button", { name: "액션 검색" }).click();
  const field = page.getByPlaceholder("액션 검색");
  await field.fill("발표");
  await expect(page.locator('button[aria-label="액션 검색"]')).toHaveAttribute("tabindex", "-1");
  await field.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "검색어 지우기" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "닫기" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "액션 검색" })).toBeFocused();
});

test("키보드로 폴더 검색 입력과 지우기, 결과에 순서대로 접근한다", async ({ page }) => {
  const folder = {
    id: 1,
    ownerId: 1,
    name: "여행 계획",
    emoji: "📁",
    isShared: false,
    shareCounts: 0,
    linkCounts: 0,
    myLinkCounts: 0,
  };
  await mockApi(page, { folders: [folder] });
  await page.goto("/folders");
  if (!isWideProject()) await page.getByRole("button", { name: "폴더 검색" }).click();
  const input = page.getByPlaceholder("폴더 검색");
  await input.fill("여행");
  await expect(page.getByRole("button", { name: /여행 계획/ })).toBeVisible();
  await input.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "검색어 지우기" })).toBeFocused();
  if (!isWideProject()) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "닫기" })).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /여행 계획/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/folders\/1/);
});

test("다크 테마에서도 검색 필드와 선택한 액션 상태가 보인다", async ({ page }) => {
  await mockApi(page, {
    links: [makeLink({ id: 1 })],
    handlers: {
      "GET /api/users/me/settings": async (route) =>
        route.fulfill({
          json: {
            success: true,
            error: null,
            data: {
              display: { theme: "dark", accent: "gray" },
              behavior: { allowsReminderNotification: false },
              ai: { defaultProvider: null, defaultModel: null },
              providers: [],
            },
          },
        }),
    },
  });
  await page.goto("/actions");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByPlaceholder("액션 검색")).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "액션 상태" })
    .getByRole("radio", { name: /진행 중/ })
    .click();
  await expect(
    page.getByRole("radiogroup", { name: "액션 상태" }).getByRole("radio", { name: /진행 중/ }),
  ).toBeChecked();
  const checkBackground = async (placeholder: string, transparentField = false) => {
    const input = page.getByPlaceholder(placeholder);
    await expect(input).toBeVisible();
    const colors = await input.evaluate((input) => ({
      input: getComputedStyle(input).backgroundColor,
      field: getComputedStyle(input.parentElement!).backgroundColor,
    }));
    expect(colors.input).toBe("rgba(0, 0, 0, 0)");
    if (transparentField) expect(colors.field).toBe("rgba(0, 0, 0, 0)");
    else expect(colors.field).not.toBe("rgba(0, 0, 0, 0)");
    console.log(JSON.stringify({ placeholder, ...colors }));
  };
  await checkBackground("액션 검색");
  await page.goto("/folders");
  if (!isWideProject()) await page.getByRole("button", { name: "폴더 검색" }).click();
  await checkBackground("폴더 검색", isWideProject());
  await page.goto("/links");
  await checkBackground("링크 · 요약 · 태그 검색…");
});

test("이전에 여러 페이지를 본 액션 검색으로 돌아와도 첫 결과부터 보인다", async ({ page }) => {
  await mockApi(page, {
    handlers: {
      "GET /api/actions": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        const query = params.get("query") ?? "";
        const offset = Number(params.get("cursor") ?? 0);
        const count = query ? 120 : 0;
        const contents = Array.from({ length: Math.min(100, count - offset) }, (_, index) => {
          const id = offset + index + 1;
          return {
            id,
            title: `${query} 결과 ${id}`,
            status: "ACTIVE",
            createdAt: "2026-01-01T00:00:00Z",
            linkId: id,
            linkUrl: "https://example.com",
            linkTitle: `링크 ${id}`,
            linkThumbnailUrl: null,
            linkFaviconUrl: null,
          };
        });
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: {
              isEmpty: contents.length === 0,
              contents,
              hasNext: offset + contents.length < count,
              nextCursor:
                offset + contents.length < count ? String(offset + contents.length) : null,
            },
          },
        });
      },
    },
  });
  await page.goto("/actions");
  if (!isWideProject()) await page.getByRole("button", { name: "액션 검색" }).click();
  const search = page.getByPlaceholder("액션 검색");
  await search.fill("여행");
  const first = page.getByText("여행 결과 1", { exact: true });
  await expect(first).toBeVisible();
  const scrollToEnd = () =>
    first.evaluate((element) => {
      let parent = element.parentElement;
      while (
        parent &&
        !(
          parent.scrollHeight > parent.clientHeight + 10 &&
          /(auto|scroll)/.test(getComputedStyle(parent).overflowY)
        )
      )
        parent = parent.parentElement;
      if (!parent) throw new Error("scroll container missing");
      parent.scrollTop = parent.scrollHeight;
      parent.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
  await scrollToEnd();
  await expect(page.getByText("여행 결과 120", { exact: true })).toBeVisible();
  await search.fill("업무");
  await expect(page.getByText("업무 결과 1", { exact: true })).toBeVisible();
  await expect(page.getByText("업무 결과 1", { exact: true })).toBeInViewport();
  await search.fill("여행");
  await expect(first).toBeInViewport();
  await scrollToEnd();
  await page
    .getByRole("radio", { name: /진행 중/ })
    .evaluate((element: HTMLElement) => element.click());
  await expect(page.getByRole("radio", { name: /진행 중/ })).toBeChecked();
  await expect(first).toBeInViewport();
  await scrollToEnd();
  await page
    .getByRole("radio", { name: /^전체/ })
    .evaluate((element: HTMLElement) => element.click());
  await expect(page.getByRole("radio", { name: /^전체/ })).toBeChecked();
  await expect(first).toBeInViewport();
  await scrollToEnd();
  await page
    .getByTestId("action-filter-row-button")
    .evaluate((element: HTMLElement) => element.click());
  await expect(page.getByTestId("action-filter-row-button")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const sorted = page.waitForResponse(
    (response) => new URL(response.url()).searchParams.get("orderKey") === "created_at",
  );
  await page
    .getByRole("radiogroup", { name: "정렬 기준" })
    .getByRole("radio", { name: "만든 날" })
    .evaluate((element: HTMLElement) => element.click());
  await sorted;
  await expect(first).toBeInViewport();
});

test("이전에 여러 페이지를 본 폴더 검색으로 돌아와도 첫 결과부터 보인다", async ({ page }) => {
  const requests: string[] = [];
  await mockApi(page, {
    handlers: {
      "GET /api/folders": async (route, request) => {
        const params = new URL(request.url()).searchParams;
        const query = params.get("query") ?? "";
        const offset = Number(params.get("cursor") ?? 0);
        requests.push(`${query}|${offset}`);
        const count = query ? 30 : 0;
        const contents = Array.from({ length: Math.min(20, count - offset) }, (_, index) => ({
          id: offset + index + 1,
          ownerId: 1,
          name: `${query} 폴더 ${offset + index + 1}`,
          emoji: "📁",
          isShared: false,
          shareCounts: 0,
          linkCounts: 0,
          myLinkCounts: 0,
        }));
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: {
              isEmpty: contents.length === 0,
              contents,
              hasNext: offset + contents.length < count,
              nextCursor:
                offset + contents.length < count ? String(offset + contents.length) : null,
            },
          },
        });
      },
    },
  });
  await page.goto("/folders");
  if (!isWideProject()) await page.getByRole("button", { name: "폴더 검색" }).click();
  const search = page.getByPlaceholder("폴더 검색");
  await search.fill("여행");
  const first = page.getByText("여행 폴더 1", { exact: true });
  await expect(first).toBeVisible();
  const container = await first.evaluateHandle((element) => {
    let parent = element.parentElement;
    while (
      parent &&
      !(
        parent.scrollHeight > parent.clientHeight + 10 &&
        /(auto|scroll)/.test(getComputedStyle(parent).overflowY)
      )
    )
      parent = parent.parentElement;
    if (!parent) throw new Error("scroll container missing");
    return parent;
  });
  await expect
    .poll(async () => {
      await container.evaluate((parent) => {
        parent.scrollTop = parent.scrollHeight;
        parent.dispatchEvent(new Event("scroll", { bubbles: true }));
      });
      return requests.includes("여행|20");
    })
    .toBe(true);
  await container.evaluate((parent) => {
    parent.scrollTop = parent.scrollHeight;
    parent.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect(page.getByText("여행 폴더 30", { exact: true })).toBeVisible();
  await search.fill("업무");
  await expect(page.getByText("업무 폴더 1", { exact: true })).toBeInViewport();
  await search.fill("여행");
  await expect(first).toBeInViewport();
});

test("폴더 이름 수정 후 이전 이름과 새 이름으로 다시 검색한다", async ({ page }) => {
  test.skip(isWideProject());
  const folder = {
    id: 1,
    ownerId: 1,
    name: "이전 여행",
    emoji: "📁",
    isShared: false,
    isPublic: false,
    shareCounts: 0,
    linkCounts: 0,
    myLinkCounts: 0,
  };
  await mockApi(page, {
    folders: [folder],
    handlers: {
      "GET /api/folders": async (route, request) => {
        const query = new URL(request.url()).searchParams.get("query")?.trim() ?? "";
        const contents = folder.name.includes(query) ? [folder] : [];
        await route.fulfill({
          json: {
            success: true,
            error: null,
            data: { isEmpty: !contents.length, contents, hasNext: false, nextCursor: null },
          },
        });
      },
      "GET /api/folders/1": async (route) =>
        route.fulfill({ json: { success: true, error: null, data: folder } }),
      "PUT /api/folders/1": async (route, request) => {
        folder.name = (request.postDataJSON() as { name: string }).name;
        await route.fulfill({
          json: { success: true, error: null, data: { id: 1, isPublic: false } },
        });
      },
    },
  });
  await page.goto("/folders");
  await page.getByRole("button", { name: "폴더 검색" }).click();
  const search = page.getByPlaceholder("폴더 검색");
  await search.fill("이전");
  await page.getByRole("button", { name: /이전 여행/ }).click();
  await page.getByRole("button", { name: "폴더 수정" }).click();
  await page.getByPlaceholder("예: 디자인 레퍼런스").fill("새 여행");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByPlaceholder("예: 디자인 레퍼런스")).toHaveCount(0);
  await page.goBack();
  await expect(search).toHaveValue("이전");
  await expect(page.getByText("일치하는 폴더가 없어요")).toBeVisible();
  await search.fill("새 여행");
  await expect(page.getByRole("button", { name: /새 여행/ })).toBeVisible();
});

for (const [path, label] of [
  ["/folders", "폴더 검색"],
  ["/actions", "액션 검색"],
] as const) {
  test(`모바일 ${label} 돋보기가 이동하고 입력 바가 링크 탭과 같은 너비로 펼쳐진다`, async ({
    page,
  }) => {
    test.skip(isWideProject());
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await mockApi(page, { links: [makeLink({ id: 1 })] });
    await page.goto("/links");
    const homeField = page.getByPlaceholder("링크 · 요약 · 태그 검색…").locator("..");
    await expect(homeField).toBeVisible();
    const homeBounds = (await homeField.boundingBox())!;
    await page.goto(path);
    const button = page.getByRole("button", { name: label });
    await expect(button).toBeVisible();
    await page.evaluate((name) => {
      const state = window as typeof window & {
        motionSamples: {
          x: number;
          y: number;
          centerX: number;
          centerY: number;
          inputWidth: number;
          rowHeight: number;
        }[];
        motionDone: Promise<void>;
      };
      state.motionSamples = [];
      state.motionDone = new Promise((resolve) => {
        const start = performance.now();
        const sample = () => {
          const icon = document
            .querySelector(`button[aria-label="${name}"]`)
            ?.getBoundingClientRect();
          const input = document
            .querySelector(`input[placeholder="${name}"]`)
            ?.getBoundingClientRect();
          const row = document
            .querySelector('[data-testid="mobile-list-search-row"]')
            ?.getBoundingClientRect();
          if (icon)
            state.motionSamples.push({
              x: icon.x,
              y: icon.y,
              centerX: icon.x + icon.width / 2,
              centerY: icon.y + icon.height / 2,
              inputWidth: input?.width ?? 0,
              rowHeight: row?.height ?? 0,
            });
          if (performance.now() - start < 900) requestAnimationFrame(sample);
          else resolve();
        };
        requestAnimationFrame(sample);
      });
    }, label);
    await button.click();
    await expect(page.getByPlaceholder(label)).toBeFocused();
    const samples = await page.evaluate(async () => {
      const state = window as typeof window & {
        motionSamples: {
          x: number;
          y: number;
          centerX: number;
          centerY: number;
          inputWidth: number;
          rowHeight: number;
        }[];
        motionDone: Promise<void>;
      };
      await state.motionDone;
      return state.motionSamples;
    });
    const start = samples[0];
    const final = samples.at(-1)!;
    console.log(JSON.stringify({ label, samples }));
    expect(final.x).toBeLessThan(start.x - 100);
    expect(final.y).toBeGreaterThan(start.y + 40);
    expect(samples.some((sample) => sample.x < start.x - 10 && sample.x > final.x + 10)).toBe(true);
    expect(
      samples.some((sample) => sample.inputWidth > 5 && sample.inputWidth < final.inputWidth - 5),
    ).toBe(true);
    const input = page.getByPlaceholder(label);
    const bounds = (await input.locator("..").boundingBox())!;
    expect(bounds.x).toBe(homeBounds.x);
    expect(bounds.width).toBe(homeBounds.width);
    const slot = await input.evaluate((input) => {
      const rect = input.parentElement
        ?.querySelector('[data-testid="topbar-search-left-slot"]')
        ?.getBoundingClientRect();
      if (!rect) throw new Error("search slot missing");
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    expect(Math.abs(final.centerX - slot.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(final.centerY - slot.y)).toBeLessThanOrEqual(2);
    expect(
      samples.some((sample) => sample.rowHeight > 0 && sample.rowHeight < final.rowHeight),
    ).toBe(true);
    await page.evaluate((name) => {
      const state = window as typeof window & {
        closingSamples: { x: number; y: number; rowHeight: number }[];
        closingDone: Promise<void>;
      };
      state.closingSamples = [];
      state.closingDone = new Promise((resolve) => {
        const start = performance.now();
        const sample = () => {
          const icon = document
            .querySelector(`button[aria-label="${name}"]`)
            ?.getBoundingClientRect();
          const row = document
            .querySelector('[data-testid="mobile-list-search-row"]')
            ?.getBoundingClientRect();
          if (icon)
            state.closingSamples.push({ x: icon.x, y: icon.y, rowHeight: row?.height ?? 0 });
          if (performance.now() - start < 700) requestAnimationFrame(sample);
          else resolve();
        };
        requestAnimationFrame(sample);
      });
    }, label);
    await page.getByRole("button", { name: "닫기" }).click();
    await expect(button).toBeFocused();
    const closing = await page.evaluate(async () => {
      const state = window as typeof window & {
        closingSamples: { x: number; y: number; rowHeight: number }[];
        closingDone: Promise<void>;
      };
      await state.closingDone;
      return state.closingSamples;
    });
    console.log(JSON.stringify({ label, closing }));
    expect(Math.abs(closing[0].x - final.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(closing.at(-1)!.x - start.x)).toBeLessThanOrEqual(2);
    expect(
      closing.some((sample) => sample.rowHeight > 0 && sample.rowHeight < final.rowHeight),
    ).toBe(true);
  });
}
