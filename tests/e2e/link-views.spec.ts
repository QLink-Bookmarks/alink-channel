import { type Locator, type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { GOOD_IMAGE, envelope, makeDetail, makeLink, mockApi, scroll } from "./support/mock-api";

const link = makeLink({
  id: 140,
  url: "https://example.com/link-views",
  title: "제주 산책 원본",
  thumbnailUrl: GOOD_IMAGE,
  isFavorite: true,
  createdAt: new Date().toISOString(),
});
const excerpt = "본문을 미리 보는 문장…";
const detail = { ...makeDetail(link), content: { excerpt, isPending: false } };
const viewPath = `/api/links/${link.id}/views`;
const detailTitle = (page: Page) => page.getByTestId("link-detail-title");
const card = (page: Page) => page.getByTestId("link-card").filter({ hasText: link.title });
const cardImage = (page: Page) => card(page).getByRole("link", { name: /^원본 열기,/ });
const favorite = (page: Page) =>
  page.getByRole("link", { name: `${link.title}, example.com 바로 열기` });

test.beforeEach(async ({ context }) => {
  await context.route(link.url, (route) => route.fulfill({ body: "원본" }));
});

async function openOriginal(page: Page, control: Locator) {
  const newTab = page.context().waitForEvent("page");
  await control.click();
  const original = await newTab;
  await expect(original).toHaveURL(link.url);
  await original.close();
}

async function openSearch(page: Page) {
  await page.getByText("⌘/Ctrl + K").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…").fill(link.title);
  await expect(dialog.getByTestId("search-link-result")).toHaveCount(1);
  return dialog;
}

function readFrequentLinks(page: Page, apiOrigin: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url, { headers: { Authorization: "Bearer e2e-access-token" } });
    return (await response.json()).data.contents;
  }, `${apiOrigin}/api/links?isFrequent=true&orderKey=recent_view_count`);
}

test("records each original open across detail, card image and favorite tile", async ({ page }) => {
  const state = await mockApi(page, { links: [link], details: { [link.id]: detail } });

  await page.goto("/links");
  await openOriginal(page, cardImage(page));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(1);
  await expect(detailTitle(page)).toHaveCount(0);

  await card(page).getByTestId("link-card-title").click();
  await expect(detailTitle(page)).toHaveText(link.title);
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(1);

  await openOriginal(page, page.getByTestId("link-detail-image"));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(2);
  await openOriginal(page, page.getByRole("link", { name: "이어 읽기", exact: true }));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(3);
  await openOriginal(page, page.getByTestId("link-detail-source"));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(4);

  await page.goto("/home");
  await openOriginal(page, favorite(page));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(5);
  expect(state.requests.filter(({ path }) => path === viewPath)).toEqual(
    Array.from({ length: 5 }, () => ({ method: "POST", path: viewPath, search: "", body: null })),
  );
});

test("counts rapid repeat opens and returns the new list fields and home count", async ({
  page,
}) => {
  const shared = { ...link, ownerId: 2, folderId: 19 };
  const state = await mockApi(page, {
    links: [shared],
    details: { [link.id]: detail },
  });
  const detailResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/api/links/${link.id}`,
  );
  await page.goto(`/links/${link.id}`);
  const apiOrigin = new URL((await detailResponse).url()).origin;
  const original = page.getByTestId("link-detail-source");
  await openOriginal(page, original);
  await openOriginal(page, original);
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(2);

  expect(await readFrequentLinks(page, apiOrigin)).toEqual([]);

  await openOriginal(page, original);
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(3);
  const [first, , last] = state.linkViews[link.id];
  expect(Date.parse(last) - Date.parse(first)).toBeLessThan(60_000);

  const summary = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/users/me/home",
  );
  await page.goto("/home");
  expect((await (await summary).json()).data.frequentLinkCount).toBe(1);
  const rows = await readFrequentLinks(page, apiOrigin);
  expect(rows).toEqual([
    expect.objectContaining({ id: link.id, recentViewCount: 3, lastViewedAt: last }),
  ]);
});

test("opens from wide card actions and saved search results, and leaves detail selection uncounted", async ({
  page,
}) => {
  test.skip(!isWideProject(), "Wide actions and dialog");
  const state = await mockApi(page, { links: [link], details: { [link.id]: detail } });
  await page.goto("/links");
  await card(page).hover();
  await openOriginal(page, card(page).getByRole("button", { name: "원본 열기" }));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(1);
  await expect(detailTitle(page)).toHaveCount(0);

  const dialog = await openSearch(page);
  await dialog.getByTestId("search-link-result").click();
  await expect(detailTitle(page)).toHaveText(link.title);
  expect(state.linkViews[link.id]).toHaveLength(1);
  await page.keyboard.press("Escape");
  await expect(detailTitle(page)).toHaveCount(0);

  await openSearch(page);
  await openOriginal(page, dialog.getByRole("link", { name: `원본 열기, ${link.title}` }));
  await expect.poll(() => state.linkViews[link.id]?.length).toBe(2);
  await expect(dialog).toHaveCount(0);
  await expect(detailTitle(page)).toHaveCount(0);
});

test("opens details from home, the recent list, actions and notifications without recording", async ({
  page,
}) => {
  const action = {
    id: 71,
    title: "산책 글 읽기",
    reminderAt: new Date(Date.now() - 60_000).toISOString(),
    completedAt: null,
    linkId: link.id,
    linkUrl: link.url,
    linkTitle: link.title,
    linkThumbnailUrl: link.thumbnailUrl,
    linkFaviconUrl: null,
  };
  const state = await mockApi(page, {
    links: [link],
    details: { [link.id]: detail },
    todos: [action],
    notifications: [
      {
        id: 1,
        title: "산책 알림",
        message: action.title,
        firedAt: action.reminderAt,
        readAt: null,
        context: "TODO",
        contextId: action.id,
      },
    ],
  });

  for (const [path, control] of [
    [
      "/home",
      page
        .getByRole("region", { name: "최근에 저장한 링크" })
        .getByRole("link", { name: new RegExp(link.title) }),
    ],
    ["/home/recent", card(page).getByTestId("link-card-title")],
    ["/home", page.getByTestId("today-action-row").getByRole("link")],
    ["/notifications", page.getByText("산책 알림", { exact: true })],
  ] as const) {
    await page.goto(path);
    await control.click();
    await expect(detailTitle(page)).toHaveText(link.title);
  }
  expect(state.requests.filter(({ path }) => path === viewPath)).toHaveLength(0);
});

test("opens immediately and stays signed in when the view requests fail", async ({ page }) => {
  let pending: Promise<void>;
  let finishRequest = () => {};
  const state = await mockApi(page, {
    links: [link],
    details: { [link.id]: detail },
    handlers: {
      [`POST ${viewPath}`]: async (route) => {
        await pending;
        await route.fulfill({
          status: 401,
          json: { success: false, error: { code: "AUTH_401_0001" } },
        });
      },
    },
  });

  async function openWhileRecordingFails(path: string, original: Locator) {
    pending = new Promise<void>((resolve) => {
      finishRequest = resolve;
    });
    await page.goto(path);
    const response = page.waitForResponse(
      (response) => new URL(response.url()).pathname === viewPath,
    );
    await openOriginal(page, original);
    finishRequest();
    expect((await response).status()).toBe(401);
    await expect(page.getByTestId("toast-card")).toHaveCount(0);
    await expect(page.getByRole("alert", { name: /실패|오류|로그인/ })).toHaveCount(0);
  }

  try {
    await openWhileRecordingFails(`/links/${link.id}`, page.getByTestId("link-detail-image"));
    await openWhileRecordingFails("/links", cardImage(page));
    await openWhileRecordingFails("/home", favorite(page));
    expect(state.requests.filter(({ path }) => path === viewPath)).toHaveLength(3);
    expect(
      state.requests.filter(({ path }) => path.includes("/api/auth/token/refresh")),
    ).toHaveLength(0);
  } finally {
    finishRequest();
  }
});

test("opens non-member public links without recording views even when signed in", async ({
  page,
}) => {
  const folderId = 120;
  const folderName = "공개 산책 폴더";
  const publicDetail = { ...detail, folderId, folderName, access: "PUBLIC", todos: null };
  const state = await mockApi(page);
  await page.route(
    (url) =>
      url.pathname === `/api/folders/${folderId}` ||
      url.pathname === `/api/links/${link.id}` ||
      (url.pathname === "/api/links" && url.searchParams.get("folderId") === String(folderId)),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const payload = path.startsWith("/api/folders/")
        ? envelope({ id: folderId, name: folderName, emoji: "📁", myLinkCounts: 0 })
        : path.endsWith(`/${link.id}`)
          ? envelope(publicDetail)
          : scroll([link]);
      await route.fulfill({ json: payload });
    },
  );

  await page.goto(`/folders/${folderId}`);
  await openOriginal(page, cardImage(page));
  await card(page).getByTestId("link-card-title").click();
  await expect(detailTitle(page)).toHaveText(link.title);
  await openOriginal(page, page.getByTestId("link-detail-image"));
  await openOriginal(page, page.getByRole("link", { name: "이어 읽기", exact: true }));
  await openOriginal(page, page.getByTestId("link-detail-source"));
  expect(state.requests.filter(({ path }) => path === viewPath)).toHaveLength(0);
});
