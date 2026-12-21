import { type Page, expect, test } from "@playwright/test";

import { firstRowCount, isWideProject } from "./support/helpers";
import {
  BROKEN_IMAGE,
  GOOD_FAVICON,
  envelope,
  makeDetail,
  makeLink,
  mockApi,
  settingsHandler,
} from "./support/mock-api";

const title = "자주 찾는 링크";
const introduction = "최근 2주 이내에 자주 찾았던 링크에요";
const moreHint = `더보기를 눌러 ${title} 전체 목록을 확인해보세요`;
const summaryPath = "**/api/users/me/home";
const summary = { linkCount: 5, favoriteCount: 0, recentLinkCount: 5, dueActionCount: 0 };
const section = (page: Page) => page.getByRole("region", { name: title });
const cards = (page: Page) => section(page).getByRole("link");
const more = (page: Page) => section(page).getByRole("button", { name: `${title} 더보기` });
const next = (page: Page) => section(page).getByRole("button", { name: "다음" });
const isFrequentRequest = (url: URL) =>
  url.pathname === "/api/links" && url.searchParams.get("isFrequent") === "true";

function viewedTimes(count: number, daysAgo = 0) {
  return Array.from({ length: count }, () =>
    new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  );
}

function frequentLinks(count: number) {
  const links = Array.from({ length: count }, (_, index) =>
    makeLink({ id: index + 1, title: `자주 연 문서 ${index + 1}` }),
  );
  return {
    links,
    linkViews: Object.fromEntries(links.map(({ id }) => [id, viewedTimes(count - id + 3)])),
  };
}

function deferred() {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release };
}

async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  for (let step = 1; step <= 10; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { x: from.x + ((to.x - from.x) * step) / 10, y: from.y + ((to.y - from.y) * step) / 10 },
      ],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("shows three cards in server order with the recent view count and no card actions", async ({
  page,
}) => {
  const { links, linkViews } = frequentLinks(4);
  const longTitle = "말줄임이 필요한 긴 링크 제목 ".repeat(10).trim();
  Object.assign(links[0], {
    title: longTitle,
    url: "https://long.example.org/article",
    thumbnailUrl: BROKEN_IMAGE,
    faviconUrl: GOOD_FAVICON,
  });
  linkViews[2] = viewedTimes(4);
  linkViews[3] = viewedTimes(4);
  const old = makeLink({ id: 100, title: "15일 전에만 열었던 문서" });
  const twice = makeLink({ id: 101, title: "두 번만 열었던 문서" });
  await mockApi(page, {
    links: [...links, old, twice].reverse(),
    linkViews: { ...linkViews, 100: viewedTimes(10, 15), 101: viewedTimes(2) },
  });

  await page.goto("/home");
  await expect(section(page).getByText(introduction, { exact: true })).toBeVisible();
  const first = section(page).getByRole("link", { name: `${longTitle}, 최근 2주 6번 열람` });
  await expect(first.locator(`img[src="${GOOD_FAVICON}"]`)).toBeVisible();
  await expect(first.getByText("long.example.org", { exact: true }).first()).toBeVisible();
  expect(
    await first.getByText(longTitle).evaluate((node) => getComputedStyle(node).webkitLineClamp),
  ).toBe("2");
  await expect(section(page).getByRole("button", { name: /제외|삭제/ })).toHaveCount(0);
  await expect(section(page).getByText(/15일 전에만 열었던 문서|두 번만 열었던 문서/)).toHaveCount(
    0,
  );
  await expect(more(page)).toBeVisible();
  const sections = page.getByTestId("home-content").getByRole("heading", { level: 2 });
  await expect(sections).toHaveText(["즐겨찾기", title, "최근에 저장한 링크"]);

  const expected = [links[0], links[2], links[1]];
  if (isWideProject()) {
    await expect(cards(page)).toHaveCount(3);
    await expect.poll(() => firstRowCount(cards(page))).toBe(3);
    await expect(next(page)).toHaveCount(0);
    for (const [index, link] of expected.entries()) {
      await expect(cards(page).nth(index)).toContainText(link.title);
    }
  } else {
    await expect(cards(page)).toHaveCount(1);
    const box = (await first.boundingBox())!;
    await swipe(page, { x: 320, y: box.y + 35 }, { x: 50, y: box.y + 35 });
    await expect(cards(page)).toContainText(expected[1].title);
    await expect(cards(page)).toBeInViewport();
    await next(page).click();
    await expect(cards(page)).toContainText(expected[2].title);
    await next(page).click();
    await expect(section(page).getByText(moreHint)).toBeInViewport();
    await expect(cards(page)).toHaveCount(0);
    await expect(next(page)).toHaveCSS("opacity", "0.4");
    await next(page).focus();
    await page.keyboard.press("Enter");
    await expect(section(page).getByText(moreHint)).toBeInViewport();
    await expect(section(page).getByText(/\d+\s*\/\s*\d+/)).toHaveCount(0);
    await section(page).getByRole("button", { name: "이전" }).click();
    await expect(cards(page)).toContainText(expected[2].title);
  }
});

test("switches from one card to three columns at the existing breakpoint", async ({ page }) => {
  test.skip(!isWideProject());
  await mockApi(page, frequentLinks(4));
  await page.setViewportSize({ width: 768, height: 800 });
  await page.goto("/home");
  await expect(cards(page)).toHaveCount(1);
  await expect(next(page)).toBeVisible();
  await page.setViewportSize({ width: 769, height: 800 });
  await expect.poll(() => firstRowCount(cards(page))).toBe(3);
  await expect(next(page)).toHaveCount(0);
});

test("updates the home preview on a mobile pull or a return to wide home", async ({ page }) => {
  const { links, linkViews } = frequentLinks(4);
  const state = await mockApi(page, { links, linkViews });
  await page.goto("/home");
  await expect(cards(page).first()).toContainText(links[0].title);
  if (isWideProject()) {
    await page.getByRole("button", { name: "링크", exact: true }).first().click();
  } else {
    await next(page).click();
    await expect(cards(page)).toContainText(links[1].title);
  }
  state.linkViews[1] = [];
  state.linkViews[4] = viewedTimes(10);
  if (isWideProject()) {
    await page.getByRole("button", { name: "홈", exact: true }).click();
  } else {
    await swipe(page, { x: 180, y: 185 }, { x: 180, y: 460 });
  }
  await expect(cards(page).first()).toContainText(links[3].title);
  await expect(more(page)).toHaveCount(0);
});

test("shows the link on home after three original opens within a minute", async ({ page }) => {
  const link = makeLink({ id: 1, title: "다시 찾을 문서" });
  const state = await mockApi(page, { links: [link], details: { [link.id]: makeDetail(link) } });
  await page.context().route(link.url, (route) => route.fulfill({ body: "원본" }));
  async function openOriginal() {
    const popup = page.context().waitForEvent("page");
    await page.getByTestId("link-detail-source").click();
    const original = await popup;
    await expect(original).toHaveURL(link.url);
    await original.close();
  }
  await page.goto("/home");
  for (const count of [2, 3]) {
    await page.goto(`/links/${link.id}`);
    await openOriginal();
    if (count === 2) await openOriginal();
    await expect.poll(() => state.linkViews[link.id]?.length).toBe(count);
    await page.goto("/home");
    await expect(page.getByRole("region", { name: "최근에 저장한 링크" })).toBeVisible();
    if (count === 2) await expect(section(page)).toHaveCount(0);
  }
  const [first, , last] = state.linkViews[link.id];
  expect(Date.parse(last) - Date.parse(first)).toBeLessThan(60_000);
  await expect(cards(page)).toHaveAccessibleName(`${link.title}, 최근 2주 3번 열람`);
  await expect(more(page)).toHaveCount(0);
  await expect(next(page)).toHaveCount(0);
  if (isWideProject()) {
    expect((await cards(page).boundingBox())!.width).toBeLessThan(
      (await section(page).boundingBox())!.width / 2,
    );
  }
  await cards(page).click();
  await expect(page.getByTestId("link-detail-title")).toHaveText(link.title);
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
  await expect(cards(page)).toBeVisible();
  expect(state.linkViews[link.id]).toHaveLength(3);
});

test("shows a skeleton followed by an isolated error and derives visibility if the summary fails", async ({
  page,
}) => {
  const summaryPending = deferred();
  const previewPending = deferred();
  const state = await mockApi(page, frequentLinks(4));
  let summaryFails = false;
  let previewFails = true;
  await page.route(summaryPath, async (route) => {
    await summaryPending.ready;
    return summaryFails ? route.fulfill({ status: 500, json: {} }) : route.fallback();
  });
  await page.route(isFrequentRequest, async (route) => {
    await previewPending.ready;
    return previewFails ? route.fulfill({ status: 500, json: {} }) : route.fallback();
  });

  await page.goto("/home");
  await expect(page.getByTestId("frequent-links-skeleton")).toBeVisible();
  await expect(section(page)).toHaveCount(0);
  summaryPending.release();
  await expect(section(page).getByTestId("frequent-links-skeleton")).toBeVisible();
  previewPending.release();
  await expect(
    section(page).getByText(`${title}를 불러오지 못했어요. 잠시 후 다시 시도해주세요.`),
  ).toBeVisible();
  await expect(section(page).getByText(introduction)).toHaveCount(0);
  await expect(section(page).getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "최근에 저장한 링크" })).toBeVisible();

  summaryFails = true;
  previewFails = false;
  await page.reload();
  await expect(more(page)).toBeVisible();
  state.linkViews = {};
  const empty = page.waitForResponse((response) => isFrequentRequest(new URL(response.url())));
  await page.reload();
  await empty;
  await expect(section(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "최근에 저장한 링크" })).toBeVisible();
});

test("skips the preview for zero and legacy summaries and hides an empty preview", async ({
  page,
}) => {
  const state = await mockApi(page, frequentLinks(1));
  let response: typeof summary & { frequentLinkCount?: number } = summary;
  await page.route(summaryPath, (route) => route.fulfill({ json: envelope(response) }));
  for (const count of [undefined, 0]) {
    response = { ...summary, frequentLinkCount: count };
    await page.goto("/home");
    await expect(page.getByRole("region", { name: "최근에 저장한 링크" })).toBeVisible();
    await expect(section(page)).toHaveCount(0);
    expect(state.requests.some(({ search }) => search.includes("isFrequent"))).toBe(false);
  }
  response = { ...summary, frequentLinkCount: 1 };
  state.linkViews = {};
  await page.reload();
  await expect
    .poll(() => state.requests.some(({ search }) => search.includes("isFrequent")))
    .toBe(true);
  await expect(page.getByTestId("frequent-links-skeleton")).toHaveCount(0);
  await expect(section(page)).toHaveCount(0);
});

test("opens the full list, loads another page in order, and returns from a detail", async ({
  page,
}) => {
  const fixtures = frequentLinks(65);
  await mockApi(page, {
    ...fixtures,
    links: [...fixtures.links].reverse(),
    details: { [fixtures.links[0].id]: makeDetail(fixtures.links[0]) },
  });
  const pending = deferred();
  let fail = true;
  await page.route(isFrequentRequest, async (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("orderKey")).toBe("recent_view_count");
    if (params.get("size") === "3") return route.fallback();
    await pending.ready;
    return fail ? route.fulfill({ status: 500, json: {} }) : route.fallback();
  });

  await page.goto("/home");
  await more(page).click();
  await expect(page).toHaveURL(/\/home\/frequent$/);
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(introduction, { exact: true })).toBeVisible();
  await expect(page.getByTestId("link-card-skeleton").first()).toBeVisible();
  pending.release();
  const retry = page.getByRole("button", { name: "다시 시도" });
  await expect(retry).toBeVisible({ timeout: 12_000 });
  fail = false;
  await retry.click();
  const listed = page.getByTestId("link-card-title");
  const firstTitle = fixtures.links[0].title;
  await expect(listed.first()).toHaveText(firstTitle);
  await listed.last().scrollIntoViewIfNeeded();
  await expect(listed.nth(isWideProject() ? 60 : 30)).toBeAttached();
  await listed.last().scrollIntoViewIfNeeded();
  await expect(listed).toHaveText(fixtures.links.map((link) => link.title));
  await expect(page.getByRole("button", { name: "제외" })).toHaveCount(0);

  await listed.first().click();
  await expect(page.getByTestId("link-detail-title")).toHaveText(firstTitle);
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.goBack();
  await expect(page).toHaveURL(/\/home\/frequent$/);
  await expect(listed.first()).toHaveText(firstTitle);
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(more(page)).toBeVisible();
});

test("direct entry and reload retain the list route, including the empty state", async ({
  page,
}) => {
  const state = await mockApi(page, frequentLinks(1));
  await page.goto("/home/frequent");
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("link-card-title")).toHaveText("자주 연 문서 1");
  await page.reload();
  await expect(page.getByTestId("link-card-title")).toHaveText("자주 연 문서 1");
  state.links = [];
  await page.reload();
  await expect(page).toHaveURL(/\/home\/frequent$/);
  await expect(page.getByText("아직 링크가 없어요", { exact: true })).toBeVisible();
});

for (const accent of ["gray", "pink", "blue"] as const) {
  test(`uses distinct card borders without shadows in dark mode with ${accent}`, async ({
    page,
  }) => {
    await mockApi(page, {
      ...frequentLinks(1),
      handlers: { "GET /api/users/me/settings": settingsHandler("dark", accent) },
    });
    await page.goto("/home");
    await expect(page.locator("html")).toHaveAttribute("data-accent", accent);
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    const card = section(page).getByTestId("home-link-card");
    await expect(card).toHaveCSS("border-top-width", "1px");
    await expect(card).toHaveCSS("box-shadow", "none");
    const { border, background } = await card.evaluate((node) => {
      const style = getComputedStyle(node);
      return { border: style.borderTopColor, background: style.backgroundColor };
    });
    expect(border).not.toBe(background);
  });
}
