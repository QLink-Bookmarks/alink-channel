import { type Page, expect, test } from "@playwright/test";

import { boxOf, firstRowCount, isWideProject } from "./support/helpers";
import {
  BROKEN_IMAGE,
  GOOD_FAVICON,
  GOOD_IMAGE,
  makeDetail,
  makeLink,
  mockApi,
} from "./support/mock-api";

const title = "최근에 저장한 링크";
const intro = "최근 4일 이내에 저장한 링크에요";
const hint = `더보기를 눌러 ${title} 전체 목록을 확인해보세요`;
const empty = `${title}가 아직 없어요. 새로 북마크를 추가해보세요`;
const section = (page: Page) => page.getByRole("region", { name: title });
const more = (page: Page) => section(page).getByRole("button", { name: `${title} 더보기` });
const card = (page: Page) => section(page).getByRole("link");
const next = (page: Page) => section(page).getByRole("button", { name: "다음" });
const previous = (page: Page) => section(page).getByRole("button", { name: "이전" });
const isRecentRequest = (url: URL) =>
  url.pathname === "/api/links" && url.searchParams.get("isRecent") === "true";

function recentLinks(count: number) {
  const now = Date.now();
  return Array.from({ length: count }, (_, index) =>
    makeLink({
      id: index + 1,
      title: `최근 문서 ${index + 1}`,
      createdAt: new Date(now - (index + 1) * 60_000).toISOString(),
    }),
  );
}

const importedLink = () =>
  makeLink({
    id: 500,
    title: "4일이 지난 북마크",
    createdAt: new Date(Date.now() - 97 * 3600_000).toISOString(),
  });

async function swipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  duringSwipe?: () => Promise<void>,
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  try {
    for (let step = 1; step <= 10; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: from.x + ((to.x - from.x) * step) / 10,
            y: from.y + ((to.y - from.y) * step) / 10,
          },
        ],
      });
    }
    await duringSwipe?.();
  } finally {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  }
}

for (const count of [1, 2, 3, 4]) {
  test(`${count} recent links use the appropriate columns and paging controls`, async ({
    page,
  }) => {
    const links = recentLinks(count);
    await mockApi(page, { links: [...links].reverse().concat(importedLink()) });
    await page.goto("/home");
    const heading = section(page).getByRole("heading", { name: title });
    await expect(heading).toBeVisible();
    await expect(section(page).getByText(intro, { exact: true })).toHaveCount(0);
    await expect(more(page)).toHaveCount(count > 3 ? 1 : 0);
    if (count > 3) {
      const chevron = more(page).locator("svg");
      await expect(chevron).toBeVisible();
      await expect(chevron).toHaveAttribute("aria-hidden", "true");
      await expect(more(page).getByText("더보기", { exact: true })).toHaveCSS("font-size", "13px");
    }
    if (isWideProject()) {
      await expect(card(page)).toHaveCount(Math.min(count, 3));
      await expect.poll(() => firstRowCount(card(page))).toBe(Math.min(count, 3));
      expect((await card(page).first().boundingBox())!.width).toBeLessThan(
        (await section(page).boundingBox())!.width / 2,
      );
      for (const [index, expected] of links.slice(0, 3).entries()) {
        await expect(card(page).nth(index)).toContainText(expected.title);
      }
      if (count > 3) {
        expect((await more(page).boundingBox())!.y).toBeGreaterThan(
          (await heading.boundingBox())!.y,
        );
        const label = await boxOf(more(page).getByText("더보기", { exact: true }));
        expect(Math.abs(label.x - (await boxOf(heading)).x)).toBeLessThanOrEqual(1);
        for (const width of [1121, 1120]) {
          await page.setViewportSize({ width, height: 800 });
          const preview = await boxOf(section(page).getByTestId("home-link-preview").first());
          expect(preview.width / preview.height).toBeCloseTo(width === 1121 ? 1.55 : 2, 2);
          if (width === 1120) {
            const arrow = await boxOf(more(page).locator("svg"));
            const content = await boxOf(section(page));
            expect(
              Math.abs(arrow.x + arrow.width - (content.x + content.width)),
            ).toBeLessThanOrEqual(1);
          }
        }
      }
      await expect(next(page)).toHaveCount(0);
      return;
    }
    await expect(card(page)).toHaveCount(1);
    await expect(card(page)).toContainText(links[0].title);
    if (count === 1) {
      await expect(next(page)).toHaveCount(0);
      return;
    }
    await expect(section(page).getByRole("group", { name: `${title} 넘기기` })).toBeVisible();
    await expect(previous(page)).toBeDisabled();
    const headingBox = await boxOf(heading);
    const nextBox = await boxOf(next(page));
    const cardBox = await boxOf(section(page).getByTestId("home-link-card").first());
    expect(headingBox.y).toBeGreaterThanOrEqual(nextBox.y);
    expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(nextBox.y + nextBox.height);
    if (count > 3) {
      const moreBox = await boxOf(more(page));
      const moreLabel = await boxOf(more(page).getByText("더보기", { exact: true }));
      const arrow = await boxOf(more(page).locator("svg"));
      const gap = moreLabel.x - (nextBox.x + nextBox.width);
      expect(gap).toBeCloseTo(4, 1);
      expect(Math.min(moreBox.width, moreBox.height)).toBeGreaterThanOrEqual(44);
      expect(moreBox.y).toBe(nextBox.y);
      expect(Math.abs(arrow.x + arrow.width - (cardBox.x + cardBox.width))).toBeLessThanOrEqual(1);
      for (const button of [previous(page), next(page)]) {
        await expect(button).toHaveCSS("width", "44px");
        await expect(button).toHaveCSS("height", "44px");
        await expect(button).toHaveCSS("border-radius", "12px");
        await expect(button).toHaveCSS("border-top-width", "0px");
        await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      }
    } else {
      expect(nextBox.x + nextBox.width).toBeCloseTo(cardBox.x + cardBox.width, 0);
    }
    await previous(page).focus();
    await page.keyboard.press("Enter");
    await expect(previous(page)).toBeFocused();
    await expect(card(page)).toContainText(links[0].title);
    for (const link of links.slice(1, 3)) {
      await next(page).click();
      await expect(card(page)).toContainText(link.title);
      await expect(card(page)).toBeInViewport();
    }
    if (count > 3) {
      await next(page).click();
      await expect(section(page).getByText(hint)).toBeInViewport();
      await expect(card(page)).toHaveCount(0);
    }
    await expect(next(page)).toBeDisabled();
    await next(page).focus();
    await page.keyboard.press("Enter");
    await expect(next(page)).toBeFocused();
    await expect(section(page).getByText(/\d+\s*\/\s*\d+/)).toHaveCount(0);
    await expect(section(page).getByText(hint)).toHaveCount(count > 3 ? 1 : 0);
    await previous(page).click();
    await expect(card(page)).toContainText(links[Math.min(count - 2, 2)].title);
  });
}

test("mobile home cards fill the tallest page without clipping or shifting the section below", async ({
  page,
}, testInfo) => {
  test.skip(isWideProject());
  const links = recentLinks(4).map((link) => ({ ...link, thumbnailUrl: GOOD_IMAGE }));
  const details = Object.fromEntries(
    links.map((link, index) => [
      link.id,
      makeDetail(link, {
        summary: index === 1 ? "두 줄에 걸쳐 표시되는 링크 요약 ".repeat(8) : null,
      }),
    ]),
  );
  await mockApi(page, { links: [...links, { ...importedLink(), status: "F" }], details });
  await page.goto("/home");

  const recent = section(page);
  const pager = recent.getByTestId("home-card-pager");
  const cards = pager.getByTestId("home-link-card");
  const review = page.getByRole("region", { name: "리뷰가 필요한 AI 정리" });
  await expect(card(page)).toContainText(links[0].title);
  await expect(review.getByRole("button", { name: /수정해서 다시 정리/ })).toBeVisible();
  await pager.scrollIntoViewIfNeeded();
  const initial = await boxOf(pager);
  const reviewOffset = (await boxOf(review)).y - initial.y;
  const bottom = (box: { y: number; height: number }) => box.y + box.height;
  const evidence: {
    stage: string;
    pagerHeight: number;
    reviewOffset: number;
    sectionEndGap: number;
    cardEndGap: number | null;
  }[] = [];

  async function expectFixedLayout(stage: string, index?: number) {
    const [track, region, below] = await Promise.all([boxOf(pager), boxOf(recent), boxOf(review)]);
    const current = index === undefined ? null : await boxOf(cards.nth(index));
    const sectionEndGap = bottom(region) - bottom(track);
    const cardEndGap = current && bottom(track) - bottom(current);
    expect(track.height).toBe(initial.height);
    expect(below.y - track.y).toBe(reviewOffset);
    expect(below.y - bottom(region)).toBe(26);
    expect(sectionEndGap).toBe(0);
    if (current) expect(cardEndGap).toBe(0);
    evidence.push({
      stage,
      pagerHeight: track.height,
      reviewOffset: below.y - track.y,
      sectionEndGap,
      cardEndGap,
    });
  }

  const firstCard = await boxOf(cards.first());
  const tallCard = await boxOf(cards.nth(1));
  expect(firstCard.height).toBe(tallCard.height);
  expect(firstCard.width).toBe(354);
  const preview = cards.first().getByTestId("home-link-preview");
  const image = preview.locator(`img[src="${GOOD_IMAGE}"]`);
  await expect(image).toBeVisible();
  const [mediaBox, imageBox] = await Promise.all([boxOf(preview), boxOf(image)]);
  expect(mediaBox.width / mediaBox.height).toBeCloseTo(2, 1);
  expect(imageBox).toEqual(mediaBox);
  expect(
    Math.abs(imageBox.x + imageBox.width - (firstCard.x + firstCard.width)),
  ).toBeLessThanOrEqual(1);
  const firstBody = await boxOf(cards.first().getByRole("link").locator(":scope > :last-child"));
  expect(bottom(firstCard) - bottom(firstBody)).toBe(1);
  await expectFixedLayout("first card", 0);
  await swipe(
    page,
    { x: initial.x + initial.width - 30, y: initial.y + 48 },
    { x: initial.x + 42, y: initial.y + 48 },
    async () => {
      await expect.poll(() => pager.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
      await expect(card(page)).toContainText(links[0].title);
      const [track, incoming] = await Promise.all([boxOf(pager), boxOf(cards.nth(1))]);
      expect(incoming.x).toBeGreaterThan(track.x);
      expect(incoming.x).toBeLessThan(track.x + track.width);
      await expectFixedLayout("taller card during swipe", 1);
    },
  );
  await expect(card(page)).toContainText(links[1].title);
  await expectFixedLayout("taller card after swipe", 1);
  await next(page).click();
  await expect(card(page)).toContainText(links[2].title);
  await expectFixedLayout("third card", 2);
  await next(page).click();
  const message = recent.getByText(hint);
  await expect(message).toBeInViewport();
  const [track, messageBox] = await Promise.all([boxOf(pager), boxOf(message)]);
  expect(
    Math.abs(messageBox.y + messageBox.height / 2 - (track.y + track.height / 2)),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(messageBox.x + messageBox.width / 2 - (track.x + track.width / 2)),
  ).toBeLessThanOrEqual(1);
  await expectFixedLayout("centered guidance page");
  await previous(page).click();
  await expect(card(page)).toContainText(links[2].title);
  await expectFixedLayout("back from guidance", 2);
  await testInfo.attach("fixed-home-pager", {
    body: JSON.stringify(evidence, null, 2),
    contentType: "application/json",
  });
});

test("a swipe advances one card, and a pull refreshes and fills the preview after a removal", async ({
  page,
}) => {
  test.skip(isWideProject());
  const links = recentLinks(4);
  const state = await mockApi(page, { links });
  await page.goto("/home");
  await expect(card(page)).toContainText(links[0].title);
  await expect(card(page)).toBeInViewport();
  const box = (await card(page).boundingBox())!;
  await swipe(page, { x: 320, y: box.y + 35 }, { x: 50, y: box.y + 35 });
  await expect(card(page)).toContainText(links[1].title);
  await expect(card(page)).toBeInViewport();
  expect((await card(page).boundingBox())!.width).toBeCloseTo(box.width, 0);
  const refreshed = page.waitForResponse((response) => isRecentRequest(new URL(response.url())));
  await swipe(page, { x: 180, y: 185 }, { x: 180, y: 460 });
  await refreshed;
  await expect(card(page)).toContainText(links[0].title);
  state.links = links.slice(1);
  await swipe(page, { x: 180, y: 185 }, { x: 180, y: 460 });
  await expect(card(page)).toContainText(links[1].title);
  await expect(more(page)).toHaveCount(0);
  await next(page).click();
  await next(page).click();
  await expect(card(page)).toContainText(links[3].title);
});

test("the summary can fail with a populated or empty preview, and list errors can recover", async ({
  page,
}) => {
  const state = await mockApi(page, { links: [...recentLinks(4), importedLink()] });
  await page.route("**/api/users/me/home", (route) => route.fulfill({ status: 500, json: {} }));
  let fail = true;
  await page.route(isRecentRequest, (route) =>
    fail ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  );
  await page.goto("/home");
  await expect(
    section(page).getByText(`${title}를 불러오지 못했어요. 잠시 후 다시 시도해주세요.`),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "즐겨찾기" })).toBeVisible();
  await expect(section(page).getByText(intro)).toHaveCount(0);
  await expect(section(page).getByRole("button")).toHaveCount(0);
  fail = false;
  if (isWideProject()) {
    await page.getByRole("button", { name: "링크", exact: true }).first().click();
    await page.getByRole("button", { name: "홈", exact: true }).click();
  } else {
    await swipe(page, { x: 180, y: 185 }, { x: 180, y: 460 });
  }
  await expect(more(page)).toBeVisible();
  state.links = [importedLink()];
  await page.reload();
  await expect(section(page).getByText(empty)).toBeVisible();
  await expect(section(page).getByRole("button")).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
});

test("cards use matching media frames, show actual AI summaries and open link detail", async ({
  page,
}) => {
  const [first, second, third] = recentLinks(3);
  const longTitle = "말줄임이 필요한 긴 문서 제목 ".repeat(14).trim();
  const summary = "두 줄까지만 보이는 AI 요약 문장 ".repeat(18).trim();
  Object.assign(first, { title: longTitle, thumbnailUrl: GOOD_IMAGE });
  Object.assign(second, { thumbnailUrl: BROKEN_IMAGE, faviconUrl: GOOD_FAVICON });
  Object.assign(third, {
    status: "G",
    thumbnailUrl: null,
    url: "https://article.example.org/page",
  });
  await mockApi(page, {
    links: [first, second, third],
    details: {
      1: makeDetail(first, { summary }),
      2: makeDetail(second, { summary: null }),
      3: makeDetail(third),
    },
  });
  await page.goto("/home");
  const recent = section(page);
  const firstCard = recent.getByRole("link", { name: new RegExp(`^${longTitle}, .+ 저장$`) });
  await expect(firstCard.locator(`img[src="${GOOD_IMAGE}"]`)).toBeVisible();
  for (const text of [longTitle, summary]) {
    const line = firstCard.getByText(text, { exact: true });
    expect(await line.evaluate((node) => getComputedStyle(node).webkitLineClamp)).toBe("2");
  }
  const frames = recent.getByTestId("home-link-preview");
  expect(
    await frames.evaluateAll((nodes) => new Set(nodes.map((node) => node.clientHeight)).size),
  ).toBe(1);
  expect(
    await recent.getByTestId("home-link-card").evaluateAll((nodes) =>
      nodes.every((node) => {
        const style = getComputedStyle(node);
        return style.borderTopWidth === "1px" && style.boxShadow === "none";
      }),
    ),
  ).toBe(true);
  if (!isWideProject()) await next(page).click();
  const broken = recent.getByRole("link", { name: /^최근 문서 2,/ });
  await expect(broken.locator(`img[src="${GOOD_FAVICON}"]`)).toBeVisible();
  if (!isWideProject()) await next(page).click();
  const pending = recent.getByRole("link", { name: /^최근 문서 3,/ });
  await expect(pending.getByText("article.example.org", { exact: true })).toHaveCount(2);
  await pending.click();
  await expect(page.getByTestId("link-detail-title")).toHaveText(third.title);
});

test("the more list uses recent ordering and retries an appended page", async ({ page }) => {
  const links = recentLinks(65);
  await mockApi(page, { links: [...links].reverse().concat(importedLink()) });
  let release!: () => void;
  const firstResponse = new Promise<void>((resolve) => {
    release = resolve;
  });
  let failFirst = true;
  let failNext = true;
  await page.route(isRecentRequest, async (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.has("createdAt")).toBe(false);
    expect([params.get("orderKey"), params.get("order")]).toEqual(["created_at", "desc"]);
    if (params.get("size") === "3") return route.fallback();
    if (params.has("cursor"))
      return failNext ? route.fulfill({ status: 500, json: {} }) : route.fallback();
    await firstResponse;
    return failFirst ? route.fulfill({ status: 500, json: {} }) : route.fallback();
  });
  await page.goto("/home");
  await more(page).click();
  await expect(page).toHaveURL(/\/home\/recent$/);
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(intro, { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("link-card-skeleton").first()).toBeVisible();
  release();
  const retry = page.getByRole("button", { name: "다시 시도" });
  await expect(retry).toBeVisible({ timeout: 12_000 });
  failFirst = false;
  await retry.click();
  const listed = page.getByTestId("link-card-title");
  await expect(listed.first()).toHaveText(links[0].title);
  await listed.last().scrollIntoViewIfNeeded();
  await expect(page.getByText("링크를 불러오지 못했어요")).toBeVisible();
  failNext = false;
  await retry.click();
  await expect(listed.nth(isWideProject() ? 60 : 30)).toBeAttached();
  await listed.last().scrollIntoViewIfNeeded();
  await expect(listed).toHaveText(links.map((link) => link.title));
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(card(page).first()).toContainText(links[0].title);
});

test("the wide breakpoint changes the preview from one page to three columns", async ({ page }) => {
  test.skip(!isWideProject());
  await mockApi(page, { links: recentLinks(4) });
  await page.setViewportSize({ width: 768, height: 800 });
  await page.goto("/home");
  await expect(card(page)).toHaveCount(1);
  await expect(next(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
  await page.setViewportSize({ width: 769, height: 800 });
  await expect.poll(() => firstRowCount(card(page))).toBe(3);
  await expect(next(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(769);
});

test("saving a link in a populated account puts it first on home and in the link list", async ({
  page,
}) => {
  await mockApi(page, { links: recentLinks(3) });
  await page.goto("/home");
  await expect(card(page).first()).toContainText("최근 문서 1");
  if (isWideProject()) {
    await page
      .getByTestId("wide-sidebar-column")
      .getByRole("button", { name: /새 링크/ })
      .click();
  } else {
    await page
      .getByTestId("app-header")
      .getByRole("button", { name: "새 링크", exact: true })
      .click();
  }
  await page.getByRole("textbox", { name: "URL", exact: true }).fill("https://example.com/latest");
  await page.getByRole("textbox", { name: "제목", exact: true }).fill("새로 저장한 문서");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByTestId("link-detail-title")).toHaveText("새로 저장한 문서");
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.getByText("홈", { exact: true }).last().click();
  await expect(card(page).first()).toContainText("새로 저장한 문서");
  if (isWideProject())
    await page.getByRole("button", { name: "링크", exact: true }).first().click();
  else await page.getByText("링크", { exact: true }).last().click();
  await expect(page.getByTestId("link-card-title").first()).toHaveText("새로 저장한 문서");
});
