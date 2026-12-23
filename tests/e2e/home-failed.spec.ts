import { type Page, type Route, expect, test } from "@playwright/test";

import { boxOf, isWideProject } from "./support/helpers";
import {
  BROKEN_IMAGE,
  GOOD_FAVICON,
  envelope,
  makeDetail,
  makeLink,
  mockApi,
} from "./support/mock-api";

const heading = "리뷰가 필요한 AI 정리";
const introduction = (count: number) => `AI 정리 실패한 링크가 ${count}개 있어요. 리뷰가 필요해요.`;
const section = (page: Page) => page.getByRole("region", { name: heading });
const rows = (page: Page) => section(page).getByRole("button", { name: /수정해서 다시 정리$/ });
const more = (page: Page) => section(page).getByRole("button", { name: `${heading} 더보기` });
const editor = (page: Page) => page.getByTestId("link-edit-fields");
const previewRequest = (url: URL) =>
  url.pathname === "/api/links" && url.searchParams.get("status") === "F";
const provider = {
  providerId: 1,
  providerType: "OPENAI",
  models: [{ id: 11, model: "gpt-5-mini", priority: 1, userProviderId: 101 }],
};
const models = {
  "GET /api/ai/providers/models": (route: Route) => route.fulfill({ json: envelope([provider]) }),
};

const fixtureLink = (id: number) =>
  makeLink({
    id,
    status: "F",
    title: `AI 생성 실패 - 문서 ${id}`,
    url: `https://www.example.org/notes/${id}`,
    createdAt: new Date(Date.now() - id * 60_000).toISOString(),
  });

const dueAction = () => ({
  id: 90,
  title: "오늘 할 일",
  reminderAt: new Date(Date.now() - 60_000).toISOString(),
  completedAt: null,
  linkId: 1,
  linkUrl: "https://example.org",
  linkTitle: "문서",
  linkThumbnailUrl: null,
  linkFaviconUrl: null,
});

function fixtureLinks(count: number) {
  const links = Array.from({ length: count }, (_, index) => fixtureLink(index + 1));
  const details = Object.fromEntries(
    links.map((link) => [
      link.id,
      makeDetail(link, {
        aiFailure: { reason: "SOURCE_UNREADABLE", providerId: 1 },
        summary: null,
      }),
    ]),
  );
  return { links, details };
}

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

test("pairs the visible sections on wide home, stacks at 1120 and moves below recent at 768", async ({
  page,
}) => {
  const dueActions = Array.from({ length: 6 }, (_, index) => ({
    ...dueAction(),
    id: 90 + index,
    title: `오늘 할 일 ${index + 1}`,
  }));
  await mockApi(page, { ...fixtureLinks(4), actions: dueActions });
  await page.goto("/home");
  const actions = page.getByRole("region", { name: "오늘의 액션" });
  const recent = page.getByRole("region", { name: "최근에 저장한 링크" });
  await expect(rows(page)).toHaveCount(3);
  await expect(actions).toBeVisible();
  await expect(actions.getByText("오늘 확인해야할 액션이 6개 있어요!")).toBeVisible();
  await expect(actions.getByText("6개", { exact: true })).toHaveCount(0);
  await expect(section(page).getByText(introduction(4))).toBeVisible();
  await expect(section(page).getByText("4개", { exact: true })).toHaveCount(0);
  if (isWideProject()) {
    const actionBox = (await actions.boundingBox())!;
    const failedBox = (await section(page).boundingBox())!;
    expect(failedBox.y).toBe(actionBox.y);
    expect(failedBox.width).toBeLessThan(actionBox.width);
    expect(failedBox.x).toBeGreaterThan(actionBox.x + actionBox.width);
    expect((await boxOf(rows(page).first())).y).toBeGreaterThan(
      (await boxOf(section(page).getByText(introduction(4)))).y,
    );
    const firstAction = actions.getByTestId("today-action-row").first();
    expect((await boxOf(firstAction)).y).toBeGreaterThan(
      (await boxOf(actions.getByText(/오늘 확인해야할 액션이/))).y,
    );
    for (const width of [1280, 1121]) {
      await page.setViewportSize({ width, height: 800 });
      const [actionColumn, reviewColumn] = await Promise.all([
        boxOf(actions),
        boxOf(section(page)),
      ]);
      expect(actionColumn.width / reviewColumn.width).toBeCloseTo(1.16, 2);
      expect(reviewColumn.x - (actionColumn.x + actionColumn.width)).toBeCloseTo(36, 1);
      for (const area of [actions, section(page)]) {
        const headingBox = await boxOf(area.getByRole("heading"));
        const moreBox = await boxOf(area.getByRole("button", { name: /더보기$/ }));
        const chevron = await boxOf(area.getByRole("button", { name: /더보기$/ }).locator("svg"));
        const region = await boxOf(area);
        expect(headingBox.y).toBeGreaterThanOrEqual(moreBox.y);
        expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(moreBox.y + moreBox.height);
        expect(Math.abs(chevron.x + chevron.width - (region.x + region.width))).toBeLessThanOrEqual(
          1,
        );
      }
      expect((await boxOf(firstAction)).y).toBe((await boxOf(rows(page).first())).y);
    }
    for (const width of [1120, 769]) {
      await page.setViewportSize({ width, height: 800 });
      await expect
        .poll(async () => (await section(page).boundingBox())!.y)
        .toBeGreaterThan((await actions.boundingBox())!.y);
      expect((await section(page).boundingBox())!.y).toBeLessThan((await recent.boundingBox())!.y);
    }
    await page.setViewportSize({ width: 768, height: 800 });
  }
  await expect
    .poll(async () => {
      const [failedBox, recentBox] = await Promise.all([
        section(page).boundingBox(),
        recent.boundingBox(),
      ]);
      return !!failedBox && !!recentBox && failedBox.y > recentBox.y;
    })
    .toBe(true);
  await rows(page).last().scrollIntoViewIfNeeded();
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  expect((await rows(page).last().boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("shows the first three owned failures in new-to-old order with the favicon or initial", async ({
  page,
}) => {
  const { links, details } = fixtureLinks(4);
  links[0].title = "한 줄에서 말줄임되는 긴 링크 제목 ".repeat(8).trim();
  links[0].url = `https://www.example.org/${"very-long-path-".repeat(12)}`;
  links[0].faviconUrl = GOOD_FAVICON;
  links[1].faviconUrl = BROKEN_IMAGE;
  await mockApi(page, {
    links: [...links].reverse().concat({ ...fixtureLink(99), ownerId: 2, folderId: 3 }),
    details,
  });
  const request = page.waitForRequest((request) => previewRequest(new URL(request.url())));
  await page.goto("/home");
  expect(new URL((await request).url()).searchParams.get("isOwner")).toBe("true");
  await expect(section(page).getByText(introduction(4))).toBeVisible();
  await expect(section(page).getByText("4개", { exact: true })).toHaveCount(0);
  await expect(rows(page)).toHaveCount(3);
  for (const [index, link] of links.slice(0, 3).entries()) {
    await expect(rows(page).nth(index)).toHaveAccessibleName(
      `${link.title}, AI 정리 실패 - 관리자에게 문의해주세요, 수정해서 다시 정리`,
    );
  }
  await expect(rows(page).first().locator(`img[src="${GOOD_FAVICON}"]`)).toBeVisible();
  await expect(rows(page).nth(1).getByText("E", { exact: true })).toBeVisible();
  for (const text of [links[0].title, links[0].url.replace("https://www.", "")]) {
    await expect(rows(page).first().getByText(text)).toHaveCSS("text-overflow", "ellipsis");
  }
  await expect(section(page).getByRole("button", { name: /다시 시도|AI 제공자/ })).toHaveCount(0);
  await expect(more(page)).toBeVisible();
  if (isWideProject()) {
    const box = await boxOf(section(page));
    const recentBox = await boxOf(page.getByRole("region", { name: "최근에 저장한 링크" }));
    expect(box.width).toBe(recentBox.width);
    const introBox = await boxOf(section(page).getByText(introduction(4)));
    const rowBox = await boxOf(rows(page).first());
    expect(rowBox.x).toBeGreaterThan(introBox.x + introBox.width);
    expect(rowBox.y).toBeLessThan(introBox.y);
    expect((await boxOf(more(page))).y).toBeGreaterThan(introBox.y + introBox.height);
  }
});

test("pages through failed links, opens link detail, supports a direct URL and goes back to home", async ({
  page,
}) => {
  const { links, details } = fixtureLinks(65);
  await mockApi(page, {
    links: [...links].reverse().concat({ ...fixtureLink(66), status: "A" }),
    details,
  });
  await page.goto("/home");
  await more(page).click();
  await expect(page).toHaveURL(/\/home\/failed\/?$/);
  await expect(page.getByText(heading, { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText("AI 정리에 실패한 링크를 확인하고 다시 정리할 수 있어요."),
  ).toBeVisible();
  const titles = page.getByTestId("link-card-title");
  await expect(titles.first()).toHaveText(links[0].title);
  const firstPageSize = isWideProject() ? 60 : 30;
  await expect(titles.nth(firstPageSize)).toHaveCount(0);
  const next = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return previewRequest(url) && url.searchParams.has("cursor");
  });
  await titles.last().scrollIntoViewIfNeeded();
  await next;
  await expect(titles.nth(firstPageSize)).toHaveText(links[firstPageSize].title);
  await titles.first().click();
  await expect(page.getByTestId("link-detail-edit")).toBeVisible();
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.goBack();
  await page.getByRole("button", { name: "뒤로", exact: true }).first().click();
  await expect(page).toHaveURL(/\/home\/?$/);
  await page.goto("/home/failed");
  await page.reload();
  await expect(titles.first()).toHaveText(links[0].title);
  await expect(titles.getByText("AI 생성 실패 - 문서 66", { exact: true })).toHaveCount(0);
});

test("loads the exact link on demand, shows the form skeleton and restores focus when closed", async ({
  page,
}) => {
  const detail = deferred();
  const list = deferred();
  const { links, details } = fixtureLinks(1);
  const api = await mockApi(page, { links, details });
  await page.route(
    (url) => previewRequest(url),
    async (route) => {
      await list.promise;
      await route.fallback();
    },
  );
  await page.route("**/api/links/1", async (route) => {
    await detail.promise;
    await route.fallback();
  });
  await page.route(
    (url) => url.pathname === "/api/links" && url.searchParams.get("isRecent") === "true",
    (route) =>
      route.fulfill({
        json: envelope({ contents: [], isEmpty: true, hasNext: false, nextCursor: null }),
      }),
  );
  await page.goto("/home");
  await expect(section(page).getByTestId("failed-link-row-loading")).toHaveCount(1);
  list.release();
  await expect(rows(page)).toHaveCount(1);
  await expect(more(page)).toHaveCount(0);
  expect(api.requests.some(({ path }) => path === "/api/links/1")).toBe(false);
  await rows(page).first().click();
  await expect(page.getByTestId("failed-link-edit-loading")).toBeVisible();
  await expect(page.getByRole("button", { name: "닫기", exact: true })).toHaveCount(0);
  detail.release();
  await expect(editor(page).getByRole("textbox", { name: "제목" })).toHaveValue(links[0].title);
  await expect(editor(page).getByText(/원본 페이지를 열 수 없었어요/)).toBeVisible();
  if (!isWideProject()) {
    await page.getByRole("button", { name: "닫기", exact: true }).click({ trial: true });
  }
  await page.keyboard.press("Escape");
  await expect(editor(page)).toHaveCount(0);
  await expect(rows(page).first()).toBeFocused();
});

test("isolates a failed preview and uses the list cursor without a count when summary is unavailable", async ({
  page,
}) => {
  const api = await mockApi(page, { ...fixtureLinks(4), actions: [dueAction()] });
  let failPreview = true;
  let failSummary = false;
  await page.route(
    (url) => previewRequest(url),
    (route) => (failPreview ? route.fulfill({ status: 500, json: {} }) : route.fallback()),
  );
  await page.route("**/api/users/me/home", (route) =>
    failSummary ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await page.goto("/home");
  await expect(section(page)).toContainText(
    `${heading}를 불러오지 못했어요. 잠시 후 다시 시도해주세요.`,
  );
  await expect(section(page).getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "오늘의 액션" })).toBeVisible();
  failPreview = false;
  failSummary = true;
  await page.reload();
  await expect(rows(page)).toHaveCount(3);
  await expect(section(page).getByText(/AI 정리 실패한 링크가|^4개$/)).toHaveCount(0);
  await expect(more(page)).toBeVisible();
  api.links = api.links.map((link) => ({ ...link, status: "A" }));
  await page.reload();
  await expect(page.getByRole("region", { name: "최근에 저장한 링크" })).toBeVisible();
  await expect(section(page)).toHaveCount(0);
});

test("reports a detail error and removes a deleted link after refetching", async ({ page }) => {
  const api = await mockApi(page, fixtureLinks(2));
  let missing = false;
  await page.route("**/api/links/1", (route) =>
    route.fulfill({ status: missing ? 404 : 500, json: {} }),
  );
  await page.goto("/home");
  await rows(page).first().click();
  await expect(page.getByTestId("toast-card")).toContainText("링크 상세를 불러오지 못했어요");
  await expect(page.getByTestId("toast-card")).toContainText("잠시 후 다시 시도해주세요.");
  await expect(editor(page)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(2);
  missing = true;
  api.links = api.links.filter(({ id }) => id !== 1);
  const refresh = page.waitForRequest((request) => previewRequest(new URL(request.url())));
  await rows(page).first().click();
  await refresh;
  await expect(
    page.getByTestId("toast-card").filter({ hasText: "찾으시는 링크가 없어요" }),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("문서 2");
});

test("keeps edits after a failed AI request, then removes and replenishes after an accepted request", async ({
  page,
}) => {
  const api = await mockApi(page, { ...fixtureLinks(4), handlers: models });
  let failAi = true;
  await page.route("**/api/links/ai", (route) =>
    failAi ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await page.goto("/home");
  await rows(page).first().click();
  await editor(page).getByRole("textbox", { name: "제목" }).fill("고친 링크 제목");
  const organize = page
    .getByTestId("link-edit-bottom-bar")
    .getByRole("button", { name: /AI 정리$/ });
  await organize.click();
  await expect(page.getByTestId("toast-card")).toContainText("AI 정리를 요청하지 못했어요.");
  await expect(rows(page).first()).toContainText("고친 링크 제목");
  await expect(section(page).getByText(introduction(4))).toBeVisible();
  failAi = false;
  const refills = deferred();
  api.requests.length = 0;
  await page.route(
    (url) => previewRequest(url),
    async (route) => {
      await refills.promise;
      await route.fallback();
    },
  );
  await page.route("**/api/users/me/home", async (route) => {
    await refills.promise;
    await route.fallback();
  });
  await rows(page).first().click();
  await organize.click();
  await expect(rows(page)).toHaveCount(2);
  await expect(section(page).getByText(introduction(3))).toBeVisible();
  await expect(more(page)).toHaveCount(0);
  await expect(rows(page).first()).toBeFocused();
  refills.release();
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).last()).toContainText("문서 4");
  await expect(section(page).getByText(/AI 생성 중|고친 링크 제목/)).toHaveCount(0);
  expect(api.requests.some(({ path }) => path === "/api/users/me/home")).toBe(true);
});

test("hides the review section after its last link is queued and focuses the adjacent heading", async ({
  page,
}) => {
  await mockApi(page, { ...fixtureLinks(1), actions: [dueAction()], handlers: models });
  await page.goto("/home");
  await rows(page).first().click();
  await page
    .getByTestId("link-edit-bottom-bar")
    .getByRole("button", { name: /AI 정리$/ })
    .click();
  await expect(section(page)).toHaveCount(0);
  const recent = page.getByRole("region", { name: "최근에 저장한 링크" });
  await expect(recent.getByRole("heading")).toBeFocused();
  if (isWideProject()) {
    const actions = page.getByRole("region", { name: "오늘의 액션" });
    expect((await actions.boundingBox())!.width).toBe((await recent.boundingBox())!.width);
    expect((await boxOf(actions.getByTestId("today-action-row"))).x).toBeGreaterThan(
      (await boxOf(actions.getByText(/오늘 확인해야할 액션이/))).x,
    );
  }
});

test("updates the list and home when a link is queued from the failed list's detail", async ({
  page,
}) => {
  const api = await mockApi(page, { ...fixtureLinks(4), handlers: models });
  await page.goto("/home");
  await more(page).click();
  const titles = page.getByTestId("link-card-title");
  const card = titles.filter({ hasText: /^AI 생성 실패 - 문서 1$/ });
  await card.click();
  await page.getByTestId("link-detail-edit").click();
  await page
    .getByTestId("link-edit-bottom-bar")
    .getByRole("button", { name: /AI 정리$/ })
    .click();
  await expect(page.getByText(/AI 생성 중/).first()).toBeVisible();
  expect(api.details[1].status).toBe("G");
  await page.goto("/home/failed");
  await expect(titles.first()).toHaveText("AI 생성 실패 - 문서 2");
  await expect(card).toHaveCount(0);
  await page.goto("/home");
  await expect(section(page).getByText(introduction(3))).toBeVisible();
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText("문서 2");
});

test("keeps manual saves in review and shows a new failure after refreshing", async ({ page }) => {
  const api = await mockApi(page, { ...fixtureLinks(2), handlers: models });
  await page.goto("/home");
  await rows(page).first().click();
  await editor(page).getByRole("textbox", { name: "제목" }).fill("검토 메모용 제목");
  await page.getByTestId("link-edit-bottom-bar").getByRole("button", { name: /^저장/ }).click();
  await expect(rows(page).first()).toContainText("검토 메모용 제목");
  await expect(section(page).getByText(introduction(2))).toBeVisible();
  expect(
    api.requests.filter(({ method, path }) => method === "PUT" && path === "/api/links/ai"),
  ).toHaveLength(0);
  await rows(page).first().click();
  const organize = page
    .getByTestId("link-edit-bottom-bar")
    .getByRole("button", { name: /AI 정리$/ });
  await organize.click();
  await expect(rows(page)).toHaveCount(1);
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  api.details[1] = {
    ...api.details[1],
    status: "F",
    aiFailure: { reason: "SOURCE_RESTRICTED", providerId: 1 },
  };
  api.links = api.links.map((link) => (link.id === 1 ? { ...link, status: "F" } : link));
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await rows(page).first().click();
  await expect(editor(page).getByText(/로그인이 필요하거나 접근이 막힌 페이지/)).toBeVisible();
});
