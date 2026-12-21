import { parseProjectEnv } from "@expo/env";
import { expect, test } from "@playwright/test";

import { CHROME_EXTENSION_URL } from "../../lib/download-urls";
import { contrast, parseColor } from "./support/color";
import { boxOf } from "./support/helpers";
import { mockApi, settingsHandler } from "./support/mock-api";

const EXTENSION_NAME = "Chrome Extension 다운로드 하기 (새 탭)";
const APP_STORE_NAME = "App Store에서 아카링키 다운로드";
const APP_STORE_URL =
  process.env.EXPO_PUBLIC_IOS_APP_STORE_URL ??
  parseProjectEnv(process.cwd(), {
    mode: process.env.NODE_ENV || "development",
  }).env.EXPO_PUBLIC_IOS_APP_STORE_URL;
const THEMES = ["light", "dark"] as const;
const ACCENTS = ["gray", "pink", "blue"] as const;

test.describe("settings download badges with an App Store URL", () => {
  test.skip(!APP_STORE_URL, "Requires EXPO_PUBLIC_IOS_APP_STORE_URL when building the web app");

  test("shows both badges below App info and opens the correct new tab", async ({
    page,
    context,
  }) => {
    await mockApi(page);
    await context.route(CHROME_EXTENSION_URL, (route) =>
      route.fulfill({ body: "Chrome Web Store" }),
    );
    await context.route(APP_STORE_URL!, (route) => route.fulfill({ body: "App Store" }));
    await page.goto("/settings");

    const extension = page.getByRole("link", { name: EXTENSION_NAME });
    const appStore = page.getByRole("link", { name: APP_STORE_NAME });
    await expect(extension).toBeVisible();
    await expect(appStore).toBeVisible();
    await extension.scrollIntoViewIfNeeded();

    const extensionBox = await boxOf(extension);
    const appStoreBox = await boxOf(appStore);
    const appInfoRow = await boxOf(page.getByText("앱 버전", { exact: true }));
    expect(extensionBox.y).toBeGreaterThan(appInfoRow.y + appInfoRow.height);
    expect(extensionBox.y).toBeCloseTo(appStoreBox.y, 0);
    expect(extensionBox.x).toBeGreaterThanOrEqual(0);
    expect(extensionBox.x + extensionBox.width).toBeLessThanOrEqual(appStoreBox.x);
    expect(appStoreBox.x + appStoreBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(extensionBox.height).toBeGreaterThanOrEqual(44);
    expect(appStoreBox.height).toBeGreaterThanOrEqual(44);
    expect((await boxOf(extension.locator(":scope > *").first())).height).toBeCloseTo(
      (await boxOf(appStore.locator('img[src$="/app-store-badge-ko.svg"]'))).height,
    );

    const extensionTab = page.waitForEvent("popup");
    await extension.click();
    await expect(await extensionTab).toHaveURL(CHROME_EXTENSION_URL);

    const appStoreTab = page.waitForEvent("popup");
    await appStore.click();
    await expect(await appStoreTab).toHaveURL(APP_STORE_URL!);
    await expect(page).toHaveURL(/\/settings$/);
  });

  for (const theme of THEMES) {
    for (const accent of ACCENTS) {
      test(`keeps the title, subtitle and star legible in ${theme}/${accent}`, async ({ page }) => {
        await mockApi(page, {
          handlers: { "GET /api/users/me/settings": settingsHandler(theme, accent) },
        });
        await page.goto("/settings");
        await expect(page.locator("html")).toHaveAttribute("data-accent", accent);
        await expect(page.locator("html")).toHaveClass(
          theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
        );

        const badge = page.getByRole("link", { name: EXTENSION_NAME });
        await expect(badge.getByText("Chrome Extension", { exact: true })).toBeVisible();
        const subtitle = badge.getByText("다운로드 하기", { exact: true });
        const colors = await subtitle.evaluate((node) => {
          const body = node.parentElement!;
          const title = body.firstElementChild!;
          return {
            background: getComputedStyle(body.parentElement!).backgroundColor,
            foregrounds: [...body.children, ...title.children].map(
              (element) => getComputedStyle(element).color,
            ),
            titleSize: Number.parseFloat(getComputedStyle(title).fontSize),
            subtitleSize: Number.parseFloat(getComputedStyle(node).fontSize),
          };
        });
        expect(colors.background).toBe("rgb(255, 255, 255)");
        for (const foreground of colors.foregrounds) {
          expect(
            contrast(parseColor(foreground), parseColor(colors.background)),
          ).toBeGreaterThanOrEqual(4.5);
        }
        expect(colors.subtitleSize).toBeLessThan(colors.titleSize);
        const star = badge.getByTestId("chrome-extension-recommendation").locator("svg");
        await expect(star).toBeVisible();
        const starBox = await boxOf(star);
        expect(starBox.x + starBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        expect(starBox.y).toBeLessThan((await boxOf(badge)).y);
      });
    }
  }
});

test("hides both settings download badges when the App Store URL is unset", async ({ page }) => {
  test.skip(!!APP_STORE_URL, "Requires an export with no EXPO_PUBLIC_IOS_APP_STORE_URL");
  await mockApi(page);
  await page.goto("/settings");
  await expect(page.getByText("앱 버전", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: EXTENSION_NAME })).toHaveCount(0);
  await expect(page.getByRole("link", { name: APP_STORE_NAME })).toHaveCount(0);
});
