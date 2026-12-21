import { type Page, expect, test } from "@playwright/test";

import { boxOf, firstRowCount, isWideProject } from "./support/helpers";
import {
  BROKEN_IMAGE,
  GOOD_FAVICON,
  GOOD_IMAGE,
  envelope,
  makeDetail,
  makeLink,
  mockApi,
} from "./support/mock-api";

const summaryPath = "/api/users/me/home";
const summary = { linkCount: 1, favoriteCount: 0, recentLinkCount: 0, dueActionCount: 0 };
const homeContent = (page: Page) => page.getByTestId("home-content");
const emptyHome = (page: Page) => page.getByTestId("home-empty-state");
const sidebarHome = (page: Page) => page.getByRole("button", { name: "홈", exact: true });

function deferred() {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release };
}

async function pullToRefresh(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 180, y: 310 }],
  });
  for (const y of [330, 370, 420, 485]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 180, y }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

for (const showOptionalSections of [true, false]) {
  test(`keeps equal home section gaps ${showOptionalSections ? "with all sections" : "without AI review or frequent links"}`, async ({
    page,
  }, testInfo) => {
    const now = Date.now();
    const recent = makeLink({
      id: 1,
      title: "새 북마크",
      createdAt: new Date(now).toISOString(),
      isFavorite: true,
    });
    const forgotten = makeLink({
      id: 2,
      title: "오래된 북마크",
      createdAt: new Date(now - 180 * 24 * 60 * 60_000).toISOString(),
    });
    const review = makeLink({ id: 3, title: "검토할 북마크", status: "F" });
    await mockApi(page, {
      links: [recent, forgotten, ...(showOptionalSections ? [review] : [])],
      actions: [
        {
          id: 1,
          title: "오늘 읽을 글",
          reminderAt: new Date(now - 60_000).toISOString(),
          completedAt: null,
          linkId: recent.id,
          linkUrl: recent.url,
          linkTitle: recent.title,
          linkThumbnailUrl: null,
          linkFaviconUrl: null,
        },
      ],
      linkViews: showOptionalSections
        ? {
            [recent.id]: [1, 2, 3].map((days) =>
              new Date(now - days * 24 * 60 * 60_000).toISOString(),
            ),
          }
        : {},
    });

    await page.goto("/home");
    const region = (name: string) => page.getByRole("region", { name, exact: true });
    const favorites = region("즐겨찾기");
    const actions = region("오늘의 액션");
    const aiReview = region("리뷰가 필요한 AI 정리");
    const frequentLinks = region("자주 찾는 링크");
    const forgottenLinks = region("잊고 있던 링크");
    const recentLinks = region("최근에 저장한 링크");
    await expect(favorites.getByText(recent.title, { exact: true })).toBeVisible();
    await expect(actions.getByText("오늘 읽을 글", { exact: true })).toBeVisible();
    await expect(
      forgottenLinks.getByRole("button", { name: `${forgotten.title} 제외` }),
    ).toBeVisible();
    await expect(recentLinks.getByText(recent.title, { exact: true })).toBeVisible();
    if (showOptionalSections) {
      await expect(frequentLinks.getByText(recent.title, { exact: true })).toBeVisible();
      await expect(aiReview.getByRole("button", { name: /검토할 북마크/ })).toBeVisible();
    } else {
      await expect(frequentLinks).toHaveCount(0);
      await expect(aiReview).toHaveCount(0);
    }

    const paired = showOptionalSections && isWideProject();
    const sections = [
      { name: "즐겨찾기", locator: favorites },
      {
        name: paired ? "오늘의 액션 + 리뷰가 필요한 AI 정리" : "오늘의 액션",
        locator: paired
          ? homeContent(page)
              .locator(":scope > *")
              .filter({ has: actions })
              .filter({ has: aiReview })
          : actions,
      },
      ...(showOptionalSections ? [{ name: "자주 찾는 링크", locator: frequentLinks }] : []),
      { name: "잊고 있던 링크", locator: forgottenLinks },
      { name: "최근에 저장한 링크", locator: recentLinks },
      ...(showOptionalSections && !paired
        ? [{ name: "리뷰가 필요한 AI 정리", locator: aiReview }]
        : []),
    ];
    const boxes = await Promise.all(sections.map(({ locator }) => boxOf(locator)));
    const gaps = boxes.slice(1).map((next, index) => ({
      from: sections[index].name,
      to: sections[index + 1].name,
      pixels: next.y - (boxes[index].y + boxes[index].height),
    }));
    await testInfo.attach("home-section-gaps", {
      body: JSON.stringify(gaps, null, 2),
      contentType: "application/json",
    });
    for (const { from, to, pixels } of gaps) {
      expect(pixels, `${from} → ${to}`).toBeCloseTo(isWideProject() ? 32 : 26, 1);
    }
    const padding = isWideProject() ? "32px" : "26px";
    for (const { locator } of sections.slice(1)) {
      await expect(locator).toHaveCSS("padding-top", padding);
    }
    for (const shelf of [
      ...(showOptionalSections ? [frequentLinks] : []),
      forgottenLinks,
      recentLinks,
    ]) {
      await expect(shelf.getByRole("heading")).toHaveCSS(
        "font-size",
        isWideProject() ? "20px" : "19px",
      );
      await expect(shelf.getByRole("heading")).toHaveCSS("font-weight", "700");
      const card = await boxOf(shelf.getByTestId("home-link-card").first());
      const preview = await boxOf(shelf.getByTestId("home-link-preview").first());
      expect(card.width).toBeCloseTo(isWideProject() ? 230 : 354, 1);
      expect(preview.width / preview.height).toBeCloseTo(isWideProject() ? 1.55 : 2, 2);
      const inset = isWideProject() ? 13 : 1;
      expect(preview.x - card.x).toBeCloseTo(inset, 1);
      expect(preview.y - card.y).toBeCloseTo(inset, 1);
      expect(card.x + card.width - (preview.x + preview.width)).toBeCloseTo(inset, 1);
      if (isWideProject()) {
        const footer = await boxOf(
          shelf.getByRole("link").first().locator(":scope > :last-child > :last-child"),
        );
        expect(card.y + card.height - (footer.y + footer.height)).toBeCloseTo(inset, 1);
        const { width: sectionWidth, x: sectionLeft } = await boxOf(shelf);
        expect(card.x - sectionLeft).toBeCloseTo(sectionWidth * (0.22 + 0.03), 1);
      }
    }
  });
}

test("opens the new home on direct entry and reload and shows unnamed skeletons while loading", async ({
  page,
}) => {
  const pending = deferred();
  await mockApi(page, { links: [makeLink({ id: 1 })] });
  await page.route("**" + summaryPath, async (route) => {
    await pending.ready;
    await route.fulfill({ json: envelope(summary) });
  });
  await page.goto("/home");
  await expect(page.getByTestId("home-skeleton")).toBeVisible();
  await expect(page.getByTestId("favorites-skeleton")).toBeVisible();
  const previewSkeletons = page
    .getByTestId("home-skeleton")
    .getByTestId("home-link-preview-skeleton");
  await expect(previewSkeletons).toHaveCount(isWideProject() ? 3 : 1);
  const previewSkeleton = previewSkeletons.first();
  const media = await boxOf(previewSkeleton);
  const shell = await boxOf(previewSkeleton.locator(".."));
  expect(media.width / media.height).toBeCloseTo(isWideProject() ? 1.55 : 2, 2);
  expect(media.x - shell.x).toBeCloseTo(isWideProject() ? 13 : 1, 1);
  await expect(page.getByRole("heading", { name: "홈", level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
  pending.release();

  await expect(homeContent(page)).toBeVisible();
  await expect(page.getByTestId("home-skeleton")).toHaveCount(0);
  await expect(page.getByPlaceholder("웹 검색 또는 내 링크 검색…")).toHaveCount(0);
  await expect(
    page.getByText(/바로가기 추가|📚 전체 보기|지금 봐야 할 것|보면 좋을 것/),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      name: /리뷰가 필요한 AI 정리|제안함|자주 찾는 링크|잊고 있던 링크/,
    }),
  ).toHaveCount(0);
  if (isWideProject()) {
    for (const width of [768, 769]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(homeContent(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
  await page.reload();
  await expect(homeContent(page)).toBeVisible();
});

test("uses the list to decide whether the account is empty when the summary fails", async ({
  page,
}) => {
  const state = await mockApi(page, { links: [] });
  await page.route("**" + summaryPath, (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto("/home");
  await expect(emptyHome(page)).toBeVisible();
  for (const name of ["링크 추가", "브라우저 북마크 가져오기"]) {
    const action = emptyHome(page).getByRole("button", { name, exact: true });
    await expect(action).toBeVisible();
    if (!isWideProject()) expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect(
    state.requests.some(({ path, search }) => {
      const params = new URLSearchParams(search);
      return (
        path === "/api/links" &&
        params.get("size") === "1" &&
        params.get("includeActions") === "false"
      );
    }),
  ).toBe(true);
  state.links = [makeLink({ id: 1 })];
  await page.reload();
  await expect(homeContent(page)).toBeVisible();
  await expect(emptyHome(page)).toHaveCount(0);
});

test("saving the first link replaces the account empty screen", async ({ page }) => {
  const state = await mockApi(page, { links: [] });
  await page.goto("/home");
  await emptyHome(page).getByRole("button", { name: "링크 추가" }).click();
  await page.getByRole("textbox", { name: "URL", exact: true }).fill("https://example.com/new");
  await page.getByRole("textbox", { name: "제목", exact: true }).fill("첫 링크");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => state.links.length).toBe(1);
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.getByText("홈", { exact: true }).last().click();
  await expect(homeContent(page)).toBeVisible();
  await expect(emptyHome(page)).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "최근에 저장한 링크" }).getByRole("link"),
  ).toContainText("첫 링크");
});

test("refreshes on a home navigation or pull and retains content during the request", async ({
  page,
}) => {
  await mockApi(page, { links: [makeLink({ id: 1 })] });
  const response = deferred();
  const request = deferred();
  let refreshes = 0;
  await page.route("**" + summaryPath, async (route) => {
    refreshes += 1;
    if (refreshes > 1) {
      request.release();
      await response.ready;
    }
    await route.fulfill({ json: envelope({ ...summary, linkCount: refreshes > 1 ? 0 : 1 }) });
  });

  await page.goto("/home");
  await expect(homeContent(page)).toBeVisible();
  if (isWideProject()) {
    const other = await page.context().newPage();
    await other.bringToFront();
    await page.bringToFront();
    await other.close();
    expect(refreshes).toBe(1);
    await page.getByRole("button", { name: "링크", exact: true }).first().click();
    await sidebarHome(page).click();
  } else {
    await pullToRefresh(page);
  }

  await request.ready;
  await expect(homeContent(page)).toBeVisible();
  await expect(page.getByTestId("home-skeleton")).toHaveCount(0);
  response.release();
  await expect(emptyHome(page)).toBeVisible();
  if (isWideProject()) {
    await sidebarHome(page).click();
    await expect.poll(() => refreshes).toBe(3);
  }
});

const favorite = makeLink({ id: 1, title: "첫 번째 즐겨찾기", isFavorite: true });
const errorLine = "즐겨찾기를 불러오지 못했어요. 잠시 후 다시 시도해주세요.";
const favorites = (page: Page) => page.getByRole("region", { name: "즐겨찾기" });
const tiles = (page: Page) => favorites(page).getByRole("link");

test("omits action counts from home previews and keeps them on the full list", async ({ page }) => {
  const now = Date.now();
  const recent = Array.from({ length: 4 }, (_, index) =>
    makeLink({
      id: index + 1,
      status: index === 3 ? "F" : "A",
      isFavorite: index === 0,
      createdAt: new Date(now - index * 60_000).toISOString(),
      actionCounts: { open: 2, dueSoon: 0, overdue: 0, completed: 0 },
    }),
  );
  const old = makeLink({
    id: 5,
    createdAt: new Date(now - 180 * 86_400_000).toISOString(),
  });
  const state = await mockApi(page, {
    links: [...recent, old],
    linkViews: { 1: [1, 2, 3].map((days) => new Date(now - days * 86_400_000).toISOString()) },
  });

  await page.goto("/home");
  const filters = ["isFavorite", "isFrequent", "isForgotten", "isRecent", "status"];
  await expect
    .poll(() =>
      state.requests
        .filter(({ path }) => path === "/api/links")
        .map(({ search }) => new URLSearchParams(search))
        .filter((params) => params.get("includeActions") === "false")
        .flatMap((params) => filters.filter((filter) => params.has(filter)))
        .sort(),
    )
    .toEqual(filters.sort());
  await expect(homeContent(page).getByTestId("action-count-badge")).toHaveCount(0);

  await page.getByRole("button", { name: "최근에 저장한 링크 더보기" }).click();
  await expect(page).toHaveURL(/\/home\/recent$/);
  await expect(page.getByTestId("action-count-badge")).toHaveCount(4);
  expect(
    state.requests.some(({ path, search }) => {
      const params = new URLSearchParams(search);
      return path === "/api/links" && params.has("isRecent") && !params.has("includeActions");
    }),
  ).toBe(true);
});

test("reuses wide home results for 30 seconds on return and refreshes on every sidebar Home click", async ({
  page,
}) => {
  test.skip(!isWideProject());
  const now = Date.now();
  const links = Array.from({ length: 4 }, (_, index) =>
    makeLink({
      id: index + 1,
      title: index === 0 ? favorite.title : `문서 ${index + 1}`,
      isFavorite: index === 0,
      createdAt: new Date(now - index * 60_000).toISOString(),
    }),
  );
  const state = await mockApi(page, {
    links,
    actions: [
      {
        id: 1,
        title: "오늘 할 일",
        reminderAt: new Date(now - 60_000).toISOString(),
        completedAt: null,
        linkId: links[0].id,
        linkUrl: links[0].url,
        linkTitle: links[0].title,
        linkThumbnailUrl: null,
        linkFaviconUrl: null,
      },
    ],
  });
  const homeRequests = () =>
    state.requests
      .filter(
        ({ path, search }) =>
          path === summaryPath ||
          (path === "/api/actions" && new URLSearchParams(search).get("reminderAt") === "due") ||
          (path === "/api/links" && new URLSearchParams(search).get("includeActions") === "false"),
      )
      .map(({ path, search }) => path + search);
  const more = page.getByRole("button", { name: "최근에 저장한 링크 더보기" });
  const goToMore = async () => {
    await more.click();
    await expect(page).toHaveURL(/\/home\/recent$/);
    await expect(page.getByTestId("link-card-title")).toHaveCount(4);
  };
  const returnHome = async () => {
    await page.getByRole("button", { name: "뒤로", exact: true }).first().click();
    await expect(page).toHaveURL(/\/home$/);
  };

  await page.clock.setFixedTime(now);
  await page.goto("/home");
  await expect(tiles(page).first()).toContainText(favorite.title);
  await expect(page.getByText("오늘 할 일", { exact: true })).toBeVisible();
  await expect(more).toBeVisible();
  await expect.poll(() => homeRequests().length).toBe(4);
  const initialRequests = homeRequests().sort();
  await goToMore();
  state.links[0] = { ...links[0], title: "새로 받은 즐겨찾기" };

  await page.clock.setFixedTime(now + 29_999);
  await returnHome();
  await expect(tiles(page).first()).toContainText(favorite.title);
  await goToMore();
  expect(homeRequests().sort()).toEqual(initialRequests);

  await page.clock.setFixedTime(now + 30_000);
  await returnHome();
  await expect(tiles(page).first()).toContainText("새로 받은 즐겨찾기");
  await expect
    .poll(() => homeRequests().sort())
    .toEqual([...initialRequests, ...initialRequests].sort());

  state.links[0] = { ...links[0], title: "홈에서 다시 받은 즐겨찾기" };
  await sidebarHome(page).click();
  await expect(tiles(page).first()).toContainText("홈에서 다시 받은 즐겨찾기");
  await expect
    .poll(() => homeRequests().sort())
    .toEqual(
      Array.from({ length: 3 }, () => initialRequests)
        .flat()
        .sort(),
    );

  await goToMore();
  state.links[0] = { ...links[0], title: "다른 화면에서 홈을 눌러 받은 즐겨찾기" };
  await sidebarHome(page).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(tiles(page).first()).toContainText("다른 화면에서 홈을 눌러 받은 즐겨찾기");
  await expect
    .poll(() => homeRequests().sort())
    .toEqual(
      Array.from({ length: 4 }, () => initialRequests)
        .flat()
        .sort(),
    );
});

test("lays out eight favorites with one line each for name and domain", async ({ page }) => {
  const links = Array.from({ length: 8 }, (_, index) =>
    makeLink({ id: index + 1, isFavorite: true, title: `즐겨찾기 ${index + 1}` }),
  );
  links[0].title = "폭이 좁아도 한 줄에 머무르는 제목 ".repeat(8).trim();
  const longDomain = "extremely-long-subdomain-for-favorite-preview.example.com";
  links[0].url = `https://www.${longDomain}/article`;
  await mockApi(page, { links });
  await page.goto("/home");
  await expect(tiles(page)).toHaveCount(8);
  const longTile = tiles(page).filter({ hasText: longDomain });
  for (const value of [links[0].title, longDomain]) {
    const clipped = await longTile.getByText(value, { exact: true }).evaluate((node) => ({
      overflow: node.scrollWidth > node.clientWidth,
      ellipsis: getComputedStyle(node).textOverflow,
    }));
    expect(clipped).toEqual({ overflow: true, ellipsis: "ellipsis" });
  }
  await expect.poll(() => firstRowCount(tiles(page))).toBe(isWideProject() ? 8 : 4);
  await expect(favorites(page).getByRole("button")).toHaveCount(0);
  const sectionText = await favorites(page).innerText();
  expect(sectionText.replace(/\s+/g, "")).toBe(
    ["즐겨찾기", ...(await tiles(page).allInnerTexts())].join("").replace(/\s+/g, ""),
  );
  expect(await favorites(page).evaluate((section) => getComputedStyle(section).boxShadow)).toBe(
    "none",
  );
  if (isWideProject()) {
    const title = await favorites(page).getByRole("heading").boundingBox();
    const tile = await tiles(page).first().boundingBox();
    expect(tile!.x).toBeGreaterThan(title!.x + title!.width);
    for (const [width, columns] of [
      [768, 4],
      [769, 8],
    ]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => firstRowCount(tiles(page))).toBe(columns);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
  await page.reload();
  await expect(tiles(page)).toHaveCount(8);
});

test("falls back from a broken thumbnail to a favicon, then to a domain letter", async ({
  page,
}) => {
  const links = [
    makeLink({
      id: 2,
      isFavorite: true,
      url: "https://www.example.com/story",
      title: "대표 이미지",
      thumbnailUrl: GOOD_IMAGE,
    }),
    makeLink({
      id: 3,
      isFavorite: true,
      title: "깨진 대표 이미지",
      thumbnailUrl: BROKEN_IMAGE,
      faviconUrl: GOOD_FAVICON,
    }),
    makeLink({
      id: 4,
      isFavorite: true,
      title: "깨진 파비콘",
      url: "https://www.notion.so/team",
      thumbnailUrl: null,
      faviconUrl: BROKEN_IMAGE,
    }),
  ];
  await mockApi(page, { links });
  await page
    .context()
    .route("https://www.example.com/story", (route) => route.fulfill({ body: "원본 링크" }));
  await page.goto("/home");
  const original = favorites(page).getByRole("link", {
    name: "대표 이미지, example.com 바로 열기",
    exact: true,
  });
  await expect(original.locator(`img[src="${GOOD_IMAGE}"]`)).toBeVisible();
  await expect(
    favorites(page)
      .getByRole("link", { name: /^깨진 대표 이미지,/ })
      .locator(`img[src="${GOOD_FAVICON}"]`),
  ).toBeVisible();
  await expect(
    favorites(page)
      .getByRole("link", { name: /^깨진 파비콘,/ })
      .getByText("N", { exact: true }),
  ).toBeVisible();
  const previews = await favorites(page)
    .getByTestId("favorite-preview")
    .evaluateAll((nodes) => nodes.map((node) => [node.clientWidth, node.clientHeight]));
  expect(previews).toEqual([previews[0], previews[0], previews[0]]);
  const popup = page.waitForEvent("popup");
  await original.click();
  await expect(await popup).toHaveURL("https://www.example.com/story");
  await expect(page).toHaveURL(/\/home$/);
});

for (const summaryFails of [false, true]) {
  test(`more uses the favorites filter when the summary ${summaryFails ? "fails" : "succeeds"}`, async ({
    page,
  }) => {
    const links = Array.from({ length: 9 }, (_, index) =>
      makeLink({ id: index + 1, isFavorite: true, title: `즐겨찾기 ${index + 1}` }),
    );
    const state = await mockApi(page, {
      links: [...links, makeLink({ id: 99, title: "일반 링크" })],
    });
    if (summaryFails) {
      await page.route("**/api/users/me/home", (route) => route.fulfill({ status: 500, json: {} }));
    }
    await page.goto("/home");
    await expect(tiles(page)).toHaveCount(8);
    expect(
      state.requests
        .filter(
          ({ path, search }) =>
            path === "/api/links" &&
            !search.includes("size=100") &&
            !search.includes("isRecent=true") &&
            !search.includes("isFrequent=true") &&
            !search.includes("isForgotten=true") &&
            !search.includes("status=F"),
        )
        .map(({ search }) => new URLSearchParams(search).get("size"))
        .sort(),
    ).toEqual(summaryFails ? ["1", "8"] : ["8"]);
    const more = favorites(page).getByRole("button", { name: "즐겨찾기 더보기" });
    if (!summaryFails) {
      const heading = (await favorites(page).getByRole("heading").boundingBox())!;
      const button = (await more.boundingBox())!;
      const first = (await tiles(page).first().boundingBox())!;
      if (isWideProject()) {
        expect(button.y).toBeGreaterThan(heading.y + heading.height);
        expect(button.x + button.width).toBeLessThan(first.x);
      } else {
        expect(heading.y).toBeGreaterThanOrEqual(button.y);
        expect(heading.y + heading.height).toBeLessThanOrEqual(button.y + button.height);
        expect(button.x + button.width).toBeCloseTo(
          (await favorites(page).boundingBox())!.width + first.x,
          0,
        );
      }
    }
    await more.click();
    await expect(page).toHaveURL(/\/links$/);
    await expect(page.getByTestId("link-card")).toHaveCount(9);
    await page.getByTestId("link-filter-row-button").click();
    await expect(page.getByRole("switch", { name: "바로가기만 보기" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
}

test("distinguishes no favorites from an empty account", async ({ page }) => {
  const state = await mockApi(page, { links: [makeLink({ id: 1 })] });
  await page.goto("/home");
  await expect(favorites(page).getByText("즐겨찾기가 아직 없어요.")).toBeVisible();
  await expect(favorites(page).getByRole("img", { name: "별" })).toBeVisible();
  await expect(favorites(page).getByText("을 눌러 추가해보세요")).toBeVisible();
  await expect(tiles(page)).toHaveCount(0);
  await expect(favorites(page).getByRole("button")).toHaveCount(0);
  expect(
    state.requests.some(
      ({ path, search }) => path === "/api/links" && search.includes("isFavorite=true"),
    ),
  ).toBe(false);
  state.links = [];
  await page.reload();
  for (const name of ["링크 추가", "브라우저 북마크 가져오기"]) {
    const action = page.getByRole("button", { name, exact: true });
    await expect(action).toBeVisible();
    if (!isWideProject()) expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(favorites(page)).toHaveCount(0);
});

test("reloads favorites after the summary changes from zero to a positive count", async ({
  page,
}) => {
  const state = await mockApi(page, { links: [favorite] });
  await page.goto("/home");
  await expect(tiles(page)).toHaveCount(1);

  const refresh = async () => {
    if (isWideProject()) await sidebarHome(page).click();
    else await pullToRefresh(page);
  };
  state.links = [{ ...favorite, isFavorite: false }];
  const emptied = page.waitForResponse(
    (response) => new URL(response.url()).searchParams.get("size") === "8",
  );
  await refresh();
  await emptied;
  await expect(favorites(page).getByText("즐겨찾기가 아직 없어요.")).toBeVisible();

  state.links = [favorite];
  await refresh();
  await expect(tiles(page).first()).toContainText(favorite.title);
});

test("refreshes a failed section and keeps the last content visible until the next result", async ({
  page,
}) => {
  const state = await mockApi(page, { links: [favorite] });
  let fail = true;
  let response = deferred();
  let request = deferred();
  await page.route(
    (url) => url.pathname === "/api/links" && url.searchParams.get("size") === "8",
    async (route) => {
      if (fail) return route.fulfill({ status: 500, json: {} });
      request.release();
      await response.ready;
      return route.fallback();
    },
  );
  await page.goto("/home");
  await expect(favorites(page).getByText(errorLine)).toBeVisible();
  await expect(favorites(page).getByRole("button")).toHaveCount(0);
  fail = false;
  if (isWideProject()) {
    await page.getByRole("button", { name: "링크", exact: true }).first().click();
    await sidebarHome(page).click();
  } else {
    await pullToRefresh(page);
  }
  await request.ready;
  await expect(favorites(page).getByText(errorLine)).toBeVisible();
  await expect(page.getByTestId("home-skeleton")).toHaveCount(0);
  response.release();
  await expect(tiles(page)).toHaveCount(1);

  state.links = [{ ...favorite, title: "새로 받은 즐겨찾기" }];
  response = deferred();
  request = deferred();
  const previousRefreshes = state.requests.filter(
    ({ path }) => path === "/api/users/me/home",
  ).length;
  if (isWideProject()) {
    const other = await page.context().newPage();
    await other.bringToFront();
    await page.bringToFront();
    await other.close();
  }
  await expect(tiles(page).first()).toContainText(favorite.title);
  expect(state.requests.filter(({ path }) => path === "/api/users/me/home")).toHaveLength(
    previousRefreshes,
  );
  if (isWideProject()) await sidebarHome(page).click();
  else await pullToRefresh(page);
  await request.ready;
  await expect(tiles(page).first()).toContainText(favorite.title);
  await expect(page.getByTestId("home-skeleton")).toHaveCount(0);
  response.release();
  await expect(tiles(page).first()).toContainText("새로 받은 즐겨찾기");
});

test("adding and removing a favorite in link detail is reflected on home", async ({ page }) => {
  await mockApi(page, { links: [favorite], details: { 1: makeDetail(favorite) } });
  const detailUrl = isWideProject() ? "/home?linkId=1" : "/links/1";
  await page.goto(detailUrl);
  await expect(page.getByTestId("link-detail-title")).toHaveText(favorite.title);
  await page.getByRole("button", { name: /바로가기.*해제|즐겨찾기.*해제/ }).click();
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.getByText("홈", { exact: true }).last().click();
  await expect(favorites(page).getByText("즐겨찾기가 아직 없어요.")).toBeVisible();

  await page.goto(detailUrl);
  await page.getByRole("button", { name: /^(바로가기|즐겨찾기) 추가$/ }).click();
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.getByText("홈", { exact: true }).last().click();
  await expect(tiles(page).first()).toContainText(favorite.title);
});
