import { type Locator, type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { GOOD_IMAGE, envelope, mockApi, settingsHandler } from "./support/mock-api";

const POST_ID = 211;
const TITLE = "공지 링크 확인";
const LINK_LABEL = "기존 공지 링크";
const LONG_LABEL = "긴 공지 링크 제목을 한 줄로 읽을 수 있어야 합니다. ".repeat(12).trim();
const URL = "https://announcement.example/@channel/docs:12?a=one%7Ctwo#details";
const LONG_URL = "https://missing-icon.example/원래/주소?q=one%5Dtwo#details";
const BARE_URL = "https://example.com/bare";
const UNSAFE = "[link:예시|javascript:void(0)]";
const BEFORE = "공지 링크 위의 본문입니다.";
const AFTER = "공지 링크 아래의 본문입니다.";
const FAVICON = "https://announcement.example/favicon.ico";
const MISSING_FAVICON = "https://missing-icon.example/favicon.ico";
const DESTINATIONS = [
  URL,
  new globalThis.URL(LONG_URL).href,
  "https://announcement.example/button",
];
const DESTINATION_REQUESTS = DESTINATIONS.map((destination) => destination.split("#", 1)[0]);

type Accent = "gray" | "pink" | "blue";
type Theme = "light" | "dark";

async function openPost(
  page: Page,
  {
    accent = "gray",
    theme = "light",
    feedback = false,
    faviconReady = Promise.resolve(),
  }: {
    accent?: Accent;
    theme?: Theme;
    feedback?: boolean;
    faviconReady?: Promise<void>;
  } = {},
) {
  await mockApi(page, {
    handlers: {
      "GET /api/users/me": (route) =>
        route.fulfill({
          json: envelope({
            id: 1,
            username: "e2e",
            nickname: "테스터",
            role: "ADMIN",
            allowsPrivacy: true,
            allowsAiUsage: true,
          }),
        }),
      "GET /api/users/me/settings": settingsHandler(theme, accent),
      [`GET /api/posts/${POST_ID}`]: (route) =>
        route.fulfill({
          json: envelope({
            id: POST_ID,
            title: TITLE,
            contents: [
              BEFORE,
              `[link:${LINK_LABEL}|${URL}]`,
              `[link:${LONG_LABEL}|${LONG_URL}]`,
              AFTER,
              BARE_URL,
              UNSAFE,
              `[img:${GOOD_IMAGE}]`,
              `[btn:기존 버튼|${DESTINATIONS[2]}]`,
            ].join("\n"),
            type: feedback ? "FEEDBACK" : "ANNOUNCEMENT",
            authorId: 1,
            author: "테스터",
            imageUrls: [],
            createdAt: "2026-12-21T00:00:00Z",
            updatedAt: "2026-12-21T00:00:00Z",
          }),
        }),
    },
  });
  const faviconSession = await page.context().newCDPSession(page);
  faviconSession.on("Fetch.requestPaused", async ({ request, requestId }) => {
    if (request.url === FAVICON) {
      await faviconReady;
      await faviconSession.send("Fetch.fulfillRequest", {
        requestId,
        responseCode: 200,
        responseHeaders: [{ name: "Content-Type", value: "image/svg+xml" }],
        body: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="blue"/></svg>',
        ).toString("base64"),
      });
      return;
    }
    await faviconSession.send("Fetch.fulfillRequest", { requestId, responseCode: 404 });
  });
  await faviconSession.send("Fetch.enable", {
    patterns: [FAVICON, MISSING_FAVICON].map((urlPattern) => ({ urlPattern })),
  });
  await page.context().route(
    (url) => DESTINATION_REQUESTS.includes(url.href),
    (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<title>Opened announcement destination</title>",
      }),
  );
  await page.goto(`${feedback ? "/feedbacks" : "/announcements"}/${POST_ID}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(TITLE, { exact: true })).toBeVisible();
}

async function boundingBox(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No layout box for ${locator}`);
  return box;
}

async function expectDestination(page: Page, destination: string, activate: () => Promise<void>) {
  const [popup] = await Promise.all([page.waitForEvent("popup"), activate()]);
  await expect(popup).toHaveURL(destination);
  await expect(popup).toHaveTitle("Opened announcement destination");
  expect(await popup.evaluate(() => window.opener)).toBeNull();
  expect(page.context().pages()).toHaveLength(2);
  await popup.close();
}

test("shows existing links as one line with a stable icon slot and leaves old content usable", async ({
  page,
}) => {
  let releaseFavicon!: () => void;
  const faviconReady = new Promise<void>((resolve) => {
    releaseFavicon = resolve;
  });
  try {
    await openPost(page, { faviconReady });
    const link = page.getByRole("link", { name: LINK_LABEL, exact: true });
    const longLink = page.getByRole("link", { name: LONG_LABEL, exact: true });
    const label = link.getByText(LINK_LABEL, { exact: true });
    const fallback = link.getByTestId("post-link-fallback");
    const missingFavicon = longLink.getByTestId("post-link-fallback");
    const labelBefore = await boundingBox(label);
    const iconSlot = await boundingBox(fallback);
    expect(iconSlot).toMatchObject({ width: 16, height: 16 });
    expect(labelBefore.x).toBeGreaterThan(iconSlot.x + iconSlot.width);
    expect(
      await label.evaluate((el) => ({
        weight: getComputedStyle(el).fontWeight,
        decoration: getComputedStyle(el).textDecorationLine,
        underlineOffset: getComputedStyle(el).textUnderlineOffset,
      })),
    ).toEqual({ weight: "700", decoration: "underline", underlineOffset: "4px" });
    releaseFavicon();
    await expect(fallback).toHaveCount(0);
    expect(await boundingBox(label)).toEqual(labelBefore);
    await expect(missingFavicon).toBeVisible();
    expect(await boundingBox(link.getByTestId("post-link-favicon"))).toEqual(iconSlot);
    expect(await boundingBox(missingFavicon)).toMatchObject({ width: 16, height: 16 });

    const first = await boundingBox(link);
    const second = await boundingBox(longLink);
    expect(first.height).toBeGreaterThanOrEqual(44);
    expect(first.width).toBeCloseTo(labelBefore.x + labelBefore.width - first.x, 0);
    expect(await link.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
    expect(first.x).toBe(second.x);
    expect(second.y - (first.y + first.height)).toBeCloseTo(0, 0);
    const truncated = await longLink.getByText(LONG_LABEL, { exact: true }).evaluate((el) => {
      const style = getComputedStyle(el);
      return (
        style.whiteSpace === "nowrap" &&
        style.textOverflow === "ellipsis" &&
        el.scrollWidth > el.clientWidth
      );
    });
    expect(truncated).toBe(true);
    const before = await boundingBox(page.getByText(BEFORE));
    const after = await boundingBox(page.getByText(AFTER));
    expect(first.y - (before.y + before.height)).toBeCloseTo(8, 0);
    expect(after.y - (second.y + second.height)).toBeCloseTo(8, 0);

    await expect(page.getByText(BARE_URL)).toBeVisible();
    await expect(page.getByText(UNSAFE)).toBeVisible();
    await expect(page.getByRole("link", { name: BARE_URL })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "예시" })).toHaveCount(0);
    await expect(page.locator(`img[src="${GOOD_IMAGE}"]`)).toBeVisible();
    await expectDestination(page, DESTINATIONS[2], () =>
      page.getByRole("button", { name: "기존 버튼" }).click(),
    );
  } finally {
    releaseFavicon();
  }
});

test("uses the browser link for pointer and keyboard navigation", async ({ page }) => {
  test.skip(!isWideProject(), "Pointer and keyboard behavior on desktop");
  await openPost(page);
  const link = page.getByRole("link", { name: LINK_LABEL, exact: true });
  await expect(link).toHaveJSProperty("tagName", "A");
  await expect(link).not.toHaveAttribute("role");
  await expect(link).toHaveAttribute("href", URL);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await link.hover();
  await expect(link).not.toHaveAttribute("title", /.+/);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  for (
    let index = 0;
    index < 40 && !(await link.evaluate((el) => el === document.activeElement));
    index += 1
  ) {
    await page.keyboard.press("Tab");
  }
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  await expect(link).toHaveCSS("outline-width", "2px");
  await expect(link).toHaveCSS("outline-offset", "2px");
  await expectDestination(page, URL, () => page.keyboard.press("Enter"));
  await expectDestination(page, URL, () => link.click({ position: { x: 8, y: 2 } }));
  await page.reload();
  await expect(page.getByText(TITLE, { exact: true })).toBeVisible();
  await expect(link).toBeVisible();
});

test("keeps a mobile deep link and opens the full truncated destination on tap", async ({
  page,
}) => {
  test.skip(isWideProject(), "Touch behavior on mobile");
  await openPost(page);
  const link = page.getByRole("link", { name: LONG_LABEL, exact: true });
  await expect(link).toHaveAttribute("href", LONG_URL);
  await expectDestination(page, new globalThis.URL(LONG_URL).href, () => link.tap());
  await page.bringToFront();
  await expect(page).toHaveURL(`/announcements/${POST_ID}`);
  const linkBox = await boundingBox(link);
  const paragraphBox = await boundingBox(page.getByText(AFTER));
  expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(390);
  expect(paragraphBox.x + paragraphBox.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("keeps the feedback detail's existing link presentation", async ({ page }) => {
  await openPost(page, { feedback: true });
  const link = page.getByRole("link", { name: LINK_LABEL, exact: true });
  await expect(link).toBeVisible();
  await expect(link).not.toHaveAttribute("href", /.+/);
  await expect(link.locator("svg, img")).toHaveCount(0);
  await expect(link.getByText(LINK_LABEL, { exact: true })).toHaveCSS("font-weight", "600");
  await expect(page.getByText(BARE_URL)).toBeVisible();
  await expect(page.getByRole("link", { name: BARE_URL })).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const accent of ["gray", "pink", "blue"] as const) {
    test(`keeps WCAG text contrast in ${theme} ${accent}`, async ({ page }) => {
      test.skip(!isWideProject(), "Theme colors use the same tokens on mobile");
      await openPost(page, { theme, accent });
      const link = page.getByRole("link", { name: LINK_LABEL, exact: true });
      const label = link.getByText(LINK_LABEL, { exact: true });
      await expect(page.locator("html")).toHaveAttribute("data-accent", accent);
      if (theme === "dark") {
        await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      } else {
        await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
      }
      const colors = await label.evaluate((el) => {
        const foreground = getComputedStyle(el).color;
        for (let node: Element | null = el; node; node = node.parentElement) {
          const background = getComputedStyle(node).backgroundColor;
          if (background !== "rgba(0, 0, 0, 0)") return { foreground, background };
        }
        throw new Error("No opaque background behind announcement link");
      });
      function luminance(color: string) {
        const rgb = color
          .match(/[\d.]+/g)
          ?.slice(0, 3)
          .map((value) => Number(value) / 255);
        if (!rgb || rgb.length !== 3) throw new Error(`Expected RGB color, got ${color}`);
        const [red, green, blue] = rgb.map((channel) =>
          channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      }
      const values = [luminance(colors.foreground), luminance(colors.background)];
      expect((Math.max(...values) + 0.05) / (Math.min(...values) + 0.05)).toBeGreaterThanOrEqual(
        4.5,
      );
    });
  }
}
