import { parseProjectEnv } from "@expo/env";
import { type Locator, type Page, expect, test } from "@playwright/test";

import { CHROME_EXTENSION_URL } from "../../lib/download-urls";
import { boxOf } from "./support/helpers";
import { envelope, mockApi, settingsHandler } from "./support/mock-api";

const HERO_TITLE = "Archive Anywhere Ask Anytime";
const FEATURES_TITLE = "반복되는 저장도, 갑작스러운 검색도 더욱 간편하게";
const FINAL_TITLE = "흩어진 북마크, 하나로 Archive";
const INTRO = "한 곳에서 쉽게 찾는 북마크 아카이브";
const EXTENSION_NAME = "Chrome Extension 다운로드 하기 (새 탭)";
const APP_STORE_NAME = "App Store에서 아카링키 다운로드";
const START_NAME = "웹으로 시작하기";
const SUPPORT_EMAIL = "qlinkk1004@gmail.com";
const APP_STORE_URL =
  process.env.EXPO_PUBLIC_IOS_APP_STORE_URL ??
  parseProjectEnv(process.cwd(), { mode: process.env.NODE_ENV || "development" }).env
    .EXPO_PUBLIC_IOS_APP_STORE_URL;
const CARDS = [
  ["어디서든 저장", "데스크탑 PC, 모바일 어디에서든 보던 페이지에서 바로 저장해요"],
  ["AI 정리", "요약도, 태그도, 폴더도 고민할 필요 없이 AI가 정해줘요"],
  [
    "간편한 검색",
    "예전에 저장한 링크, 갑자기 찾으려고 하는데 기억이 안난다면? 요약, 태그, 본문 등 얼핏 기억나는 키워드로 검색해보세요",
  ],
  ["북마크 가져오기", "이미 브라우저에 쌓인 북마크도 옮길 수 있어요"],
] as const;

function getLanding(page: Page) {
  return {
    header: page.getByRole("banner"),
    hero: page.getByRole("region", { name: HERO_TITLE }),
    features: page.getByRole("region", { name: FEATURES_TITLE }),
    final: page.getByRole("region", { name: FINAL_TITLE }),
    footer: page.getByRole("contentinfo"),
    scroll: page.locator("#landing-scroll"),
  };
}

async function openGuestLanding(page: Page) {
  await mockApi(page, { seedSession: false });
  await page.goto("/", { waitUntil: "domcontentloaded" });
}

async function expectTouchTarget(link: Locator) {
  const bounds = await boxOf(link);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.width).toBeGreaterThanOrEqual(44);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
}

async function activate(link: Locator) {
  if (await link.page().evaluate(() => navigator.maxTouchPoints > 0)) {
    await link.tap();
  } else {
    await link.click();
  }
}

async function expectBackAt(page: Page, link: Locator, destination: RegExp, position?: number) {
  const { scroll } = getLanding(page);
  await link.scrollIntoViewIfNeeded();
  if (position !== undefined) {
    await scroll.evaluate((node, top) => {
      node.scrollTop = top;
    }, position);
  }
  const previous = await scroll.evaluate((node) => node.scrollTop);
  expect(previous).toBeGreaterThan(0);
  await activate(link);
  await expect(page).toHaveURL(destination);
  await page.goBack();
  await expect(page.getByRole("heading", { name: HERO_TITLE })).toBeVisible();
  await expect.poll(() => scroll.evaluate((node) => node.scrollTop)).toBe(previous);
}

test("keeps the signed-in root on the landing when links is the entry setting", async ({
  page,
}) => {
  const state = await mockApi(page, { entryScreen: "LINKS" });
  await page.goto("/");
  await expect
    .poll(() => state.requests.some(({ path }) => path === "/api/users/me/settings"))
    .toBe(true);
  const { hero } = getLanding(page);
  await expect(hero.getByRole("heading", { name: HERO_TITLE })).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(hero.getByRole("link", { name: START_NAME })).toHaveAttribute("href", "/home");
});

test("renders the text-only landing in named regions on direct entry and refresh", async ({
  page,
}) => {
  await openGuestLanding(page);
  const { header, hero } = getLanding(page);

  for (const reload of [false, true]) {
    if (reload) await page.reload({ waitUntil: "domcontentloaded" });
    await expect(header.getByRole("link")).toHaveText(["ArcaLinki", "로그인", "시작하기"]);
    await expect(header.getByRole("navigation")).toHaveCount(0);
    const rows = await Promise.all((await header.getByRole("link").all()).map(boxOf));
    const midpoints = rows.map(({ y, height }) => y + height / 2);
    expect(Math.max(...midpoints) - Math.min(...midpoints)).toBeLessThan(2);
    const heading = hero.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Archive Anywhere\nAsk Anytime");
    await expect(heading).toHaveCSS("text-align", "center");
    await expect(hero.getByText(INTRO)).toHaveCSS("text-align", "center");
    await expect(hero.getByRole("link", { name: START_NAME })).toBeInViewport({ ratio: 1 });
    await expect(hero.getByRole("img", { name: /공유 확장이 열린 화면/ })).toHaveCount(0);
    await expect(hero.locator("img:not([src*='app-store-badge'])")).toHaveCount(0);
    await expect(hero.getByRole("link", { name: /섹션으로/ })).toHaveCount(0);
    const regions = page.getByRole("main").getByRole("region");
    await expect(hero).toBeVisible();
    const names = await regions.evaluateAll((nodes) =>
      nodes.map(
        (node) => document.getElementById(node.getAttribute("aria-labelledby") ?? "")?.textContent,
      ),
    );
    expect(names.map((name) => name?.replace(/\s+/g, " "))).toEqual(
      expect.arrayContaining([HERO_TITLE, "Archive, Ask, Action", FEATURES_TITLE, FINAL_TITLE]),
    );
    expect(names.indexOf(HERO_TITLE)).toBeLessThan(names.indexOf("Archive, Ask, Action"));
    expect(names.indexOf("Archive, Ask, Action")).toBeLessThan(names.indexOf(FEATURES_TITLE));
    expect(names.indexOf(FEATURES_TITLE)).toBeLessThan(names.indexOf(FINAL_TITLE));
    for (const removed of ["AI", "Amigo", "Ask & Access", "Action", "Archive"]) {
      await expect(page.getByRole("region", { name: removed, exact: true })).toHaveCount(0);
    }
    await expect(page.getByTestId("landing-progress-current")).toHaveCount(0);
  }
});

test("opens login from the header and restores the reading position on return", async ({
  page,
}) => {
  await openGuestLanding(page);
  const { header } = getLanding(page);
  const login = header.getByRole("link", { name: "로그인" });
  await expectTouchTarget(login);
  await expectBackAt(page, login, /\/login$/, 240);
});

test("returns to the top from the brand link without adding a history entry", async ({ page }) => {
  await mockApi(page, { seedSession: false });
  await page.goto("/privacy");
  await page.goto("/");
  const { header, scroll } = getLanding(page);
  await scroll.evaluate((node) => {
    node.scrollTop = 240;
  });
  expect(await scroll.evaluate((node) => node.scrollTop)).toBe(240);
  await activate(header.getByRole("link", { name: "ArcaLinki", exact: true }));
  await expect.poll(() => scroll.evaluate((node) => node.scrollTop)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/privacy$/);
});

test("starts in the same tab from the header and restores the reading position", async ({
  page,
}) => {
  await openGuestLanding(page);
  const { header } = getLanding(page);
  const start = header.getByRole("link", { name: "시작하기" });
  await expect(start).toHaveAttribute("href", "/home");
  await expectTouchTarget(start);
  await expectBackAt(page, start, /\/login$/, 240);
  expect(page.context().pages()).toHaveLength(1);
});

test("shows the profile in the landing palette, truncates long names, and opens settings", async ({
  page,
}) => {
  const nickname = "북마크를 정말 많이 모으는 사람의 아주 긴 이름";
  const username = "bookmark.collector.2026.long.username@example.com";
  const viewport = page.viewportSize()!;
  const { header, hero } = getLanding(page);
  const gradient = hero.getByRole("link", { name: START_NAME }).locator(":scope > :first-child");
  let theme: "light" | "dark" = "light";
  let accent: "gray" | "pink" | "blue" = "gray";
  await mockApi(page, {
    handlers: {
      "GET /api/users/me": (route) =>
        route.fulfill({
          json: envelope({ id: 1, nickname, username, role: "USER", avatarEmoji: "🌸" }),
        }),
      "GET /api/users/me/settings": (route, request) =>
        settingsHandler(theme, accent)(route, request),
    },
  });
  await page.goto("/");
  const profile = header.getByRole("button", { name: new RegExp(nickname) });
  const name = profile.getByText(nickname);
  const userId = profile.getByText(username);
  await expect(profile.getByText("🌸")).toBeVisible();
  await expect(header.getByRole("link", { name: "로그인" })).toHaveCount(0);
  await expect(profile).toHaveCSS("border-top-width", "1px");
  const readProfileColors = () =>
    profile.evaluate((node) => ({
      background: getComputedStyle(node).backgroundColor,
      text: [...node.querySelectorAll("[dir]")].map((element) => getComputedStyle(element).color),
    }));
  const profileColors = await readProfileColors();
  const startGradient = await gradient.evaluate((node) => getComputedStyle(node).backgroundImage);
  await expect(header).toHaveCSS("background-color", "rgb(244, 237, 246)");
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const start = await boxOf(header.getByRole("link", { name: "시작하기" }));
    const card = await boxOf(profile);
    expect(start.x).toBeGreaterThanOrEqual(card.x + card.width);
    expect(start.x + start.width).toBeLessThanOrEqual(width);
    for (const label of [name, userId]) {
      await expect(label).toHaveCSS("text-overflow", "ellipsis");
      expect(await label.evaluate((node) => node.scrollWidth)).toBeGreaterThan(
        (await boxOf(label)).width,
      );
    }
  }
  for (const [mode, color] of [
    ["dark", "blue"],
    ["light", "pink"],
  ] as const) {
    theme = mode;
    accent = color;
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-accent", accent);
    if (theme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(header).toHaveCSS("background-color", "rgb(244, 237, 246)");
    expect(await readProfileColors()).toEqual(profileColors);
    await expect(gradient).toHaveCSS("background-image", startGradient);
  }
  await page.setViewportSize(viewport);
  await expectBackAt(page, profile, /\/settings(?:\?.*)?$/, 200);
});

test("opens the authenticated home with each web entry", async ({ page }) => {
  await mockApi(page);
  for (const section of ["hero", "features", "final"] as const) {
    await page.goto("/");
    const name = section === "features" ? "Web" : START_NAME;
    const link = getLanding(page)[section].getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", "/home");
    await activate(link);
    await expect(page).toHaveURL(/\/home$/);
    expect(page.context().pages()).toHaveLength(1);
  }
});

test("places the CTA rows and feature grid at the correct breakpoint without overflow", async ({
  page,
}) => {
  test.skip(!APP_STORE_URL, "Requires EXPO_PUBLIC_IOS_APP_STORE_URL when building the web app");
  await openGuestLanding(page);
  const { hero, features, final, scroll } = getLanding(page);
  const heading = hero.getByRole("heading");
  const cards = CARDS.map(([title]) => features.getByRole("heading", { name: title }));
  for (const width of [320, 390, 768, 769, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const title = await boxOf(heading);
    const lineHeight = await heading.evaluate((node) =>
      parseFloat(getComputedStyle(node).lineHeight),
    );
    expect(title.height / lineHeight).toBeCloseTo(2, 0);
    for (const section of [hero, final]) {
      const extension = section.getByRole("link", { name: EXTENSION_NAME });
      const appStore = section.getByRole("link", { name: APP_STORE_NAME });
      const start = section.getByRole("link", { name: START_NAME });
      await expect(section.getByRole("link")).toHaveCount(3);
      const [chromeBox, iosBox, webBox] = await Promise.all(
        [extension, appStore, start].map(boxOf),
      );
      expect(chromeBox.y).toBeCloseTo(iosBox.y, 0);
      expect(chromeBox.x + chromeBox.width).toBeLessThan(iosBox.x);
      if (width < 769) {
        expect(iosBox.y + iosBox.height).toBeLessThan(webBox.y);
      } else {
        expect(Math.abs(webBox.y - iosBox.y)).toBeLessThan(3);
        expect(iosBox.x + iosBox.width).toBeLessThan(webBox.x);
      }
      const star = await boxOf(extension.getByTestId("chrome-extension-recommendation"));
      expect(star.x + star.width).toBeLessThanOrEqual(width);
      const artwork = extension.locator(":scope > :first-child");
      await expect(artwork).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(artwork.getByText("Chrome Extension")).toBeVisible();
      await expect(artwork.getByText("다운로드 하기")).toBeVisible();
      await expect(artwork).toHaveCSS("height", "40px");
      await expect(appStore.locator("img")).toHaveCSS("height", "40px");
    }
    const [first, second, third, fourth] = await Promise.all(cards.map(boxOf));
    if (width < 769) {
      expect(first.x).toBeCloseTo(second.x, 0);
      expect(second.y).toBeGreaterThan(first.y);
      expect(third.y).toBeGreaterThan(second.y);
      expect(fourth.y).toBeGreaterThan(third.y);
    } else {
      expect(first.y).toBeCloseTo(second.y, 0);
      expect(third.y).toBeCloseTo(fourth.y, 0);
      expect(third.y).toBeGreaterThan(first.y);
      expect(first.x).toBeCloseTo(third.x, 0);
      expect(second.x).toBeGreaterThan(first.x);
    }
    expect(await scroll.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("renders the approved features and footer in the normal scroll flow", async ({ page }) => {
  await openGuestLanding(page);
  const { hero, features, final, footer } = getLanding(page);
  const wide = page.viewportSize()!.width >= 769;
  for (const [section, title] of [
    [features, FEATURES_TITLE],
    [final, FINAL_TITLE],
  ] as const) {
    await expect(section.getByRole("heading", { name: title, level: 2 })).toBeVisible();
  }
  for (const [title, description] of CARDS) {
    const heading = features.getByRole("heading", { name: title, level: 3 });
    const icon = heading.locator("xpath=preceding-sibling::*").locator("svg");
    await expect(icon).toBeVisible();
    expect((await boxOf(icon)).x).toBeLessThan((await boxOf(heading)).x);
    const copy = features.getByText(description, { exact: true });
    await expect(copy).toBeVisible();
    expect(
      await copy.evaluate((node) => node.scrollHeight - node.clientHeight),
    ).toBeLessThanOrEqual(1);
  }

  const heights = (sections: Locator[]) =>
    Promise.all(sections.map(async (section) => (await boxOf(section)).height));
  const originalHeights = await heights([hero, features, final]);
  await page.setViewportSize({ width: wide ? 1280 : 390, height: 620 });
  expect(await heights([hero, features, final])).toEqual(originalHeights);
  for (const section of [features, final, footer]) {
    await section.scrollIntoViewIfNeeded();
    await expect(section).toHaveCSS("transform", "none");
    await expect(section).toHaveCSS("opacity", "1");
  }
  await expect(features).toHaveCSS("background-color", "rgb(225, 237, 252)");
  await expect(final).toHaveCSS("background-color", "rgb(251, 228, 239)");
  for (const section of [features, final]) {
    const circles = section.locator(":scope > [aria-hidden=true] > *");
    await expect(circles).toHaveCount(2);
    for (const circle of await circles.all()) {
      await expect(circle).toHaveCSS("border-radius", "9999px");
      await expect(circle).toHaveCSS("pointer-events", "none");
    }
  }
  await expect(footer.getByText("아카링키 ArcaLinki")).toBeInViewport();
  const mail = footer.getByRole("link", { name: new RegExp(SUPPORT_EMAIL) });
  await expect(mail).toHaveAttribute("href", `mailto:${SUPPORT_EMAIL}`);
  await expect(mail).toBeInViewport();
  await expectTouchTarget(mail);
  const privacy = footer.getByRole("link", { name: "개인정보처리방침" });
  await expectTouchTarget(privacy);
  await expectBackAt(page, privacy, /\/privacy$/);
});

test("opens each download in a new tab and keeps the landing open", async ({ page, context }) => {
  test.skip(!APP_STORE_URL, "Requires EXPO_PUBLIC_IOS_APP_STORE_URL when building the web app");
  await openGuestLanding(page);
  const { hero, features, final } = getLanding(page);
  for (const [label, name, url] of [
    ["Chrome Extension", EXTENSION_NAME, CHROME_EXTENSION_URL],
    ["iOS", APP_STORE_NAME, APP_STORE_URL!],
  ] as const) {
    await context.route(url, (route) => route.fulfill({ body: label }));
    for (const section of [hero, features, final]) {
      const link = section.getByRole("link", {
        name: section === features ? label : name,
        exact: true,
      });
      await expectTouchTarget(link);
      await expect(link).toHaveAttribute("href", url);
      await expect(link).toHaveAttribute("target", "_blank");
      const popupPromise = page.waitForEvent("popup", { timeout: 5_000 });
      await activate(link);
      const popup = await popupPromise;
      await expect(popup).toHaveURL(url);
      await expect(page).toHaveURL(/\/$/);
      await popup.close();
    }
  }
});

test("keeps the brand CTA gradient, shape and white label without shadows", async ({ page }) => {
  await openGuestLanding(page);
  const { header, hero, final } = getLanding(page);
  for (const [section, label, height, radius] of [
    [header, "시작하기", /^(44|48)px$/, "12px"],
    [hero, START_NAME, "48px", "14px"],
    [final, START_NAME, "48px", "14px"],
  ] as const) {
    const link = section.getByRole("link", { name: label, exact: true });
    const gradient = link.locator(":scope > :first-child");
    await expectTouchTarget(link);
    await expect(link).toHaveCSS("height", height);
    await expect(link).toHaveCSS("border-radius", radius);
    await expect(gradient).toHaveCSS("background-image", /^linear-gradient/);
    await expect(gradient).toHaveCSS("box-shadow", "none");
    await expect(link).toHaveCSS("box-shadow", "none");
    await expect(link.getByText(label, { exact: true })).toHaveCSS("color", "rgb(255, 255, 255)");
  }
});

test("tabs through the landing controls in visual order with a visible outline", async ({
  page,
  isMobile,
}) => {
  test.skip(!APP_STORE_URL, "Requires EXPO_PUBLIC_IOS_APP_STORE_URL when building the web app");
  await openGuestLanding(page);
  const { header, hero, features, final, footer } = getLanding(page);
  const showcase = page.getByRole("region", { name: "Archive, Ask, Action" });
  const controls = [
    header.getByRole("link"),
    hero.getByRole("link"),
    showcase.getByRole("tab", { name: "Archive" }),
    showcase.getByRole("radio", { name: isMobile ? "모바일" : "익스텐션" }),
    showcase.getByRole("button", { name: /눌러서 멈추거나 재생/ }),
    features.getByRole("link"),
    final.getByRole("link"),
    footer.getByRole("link"),
  ];
  for (const group of controls) {
    for (const control of await group.all()) {
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS("outline-style", "solid");
    }
  }
});

test("allows entry while session restoration is pending", async ({ page }) => {
  let releaseRefresh!: () => void;
  const pending = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  await mockApi(page, {
    seedSession: false,
    handlers: {
      "POST /api/auth/token/refresh/web": async (route) => {
        await pending;
        await route.fulfill({ status: 401, json: envelope(null) });
      },
    },
  });
  try {
    const refresh = page.waitForRequest((request) =>
      request.url().endsWith("/api/auth/token/refresh/web"),
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await refresh;
    const { header, hero } = getLanding(page);
    await expect(header.getByRole("link", { name: "로그인" })).toBeVisible();
    await expect(hero.getByRole("link", { name: START_NAME })).toHaveAttribute("href", "/home");
    await hero.getByRole("link", { name: START_NAME }).click();
    await expect(page).toHaveURL(/\/(home|login)$/);
    expect(page.context().pages()).toHaveLength(1);
  } finally {
    releaseRefresh();
  }
  await expect(page).toHaveURL(/\/login$/);
});
