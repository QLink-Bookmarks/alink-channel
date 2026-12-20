import { type Page, type Route, expect, test } from "@playwright/test";

import { envelope, mockApi } from "./support/mock-api";

const LABEL = "잊고 있던 링크 제외 확인창 생략";
const SETTINGS_PATH = "/api/users/me/settings";
const STORAGE_KEY = "qlink-forgotten-exclusion-confirm-skipped";

function preferenceSwitch(page: Page) {
  return page.getByRole("switch", { name: LABEL, exact: true });
}

function storedPreference(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
}

async function mockGoogleSignIn(page: Page) {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.google = { accounts: { oauth2: { initTokenClient: ({ callback }) => ({
        requestAccessToken: () => callback({ access_token: "google-token" }),
      }) } } };`,
    }),
  );
}

function settingsResponse(isSkipped?: boolean) {
  return envelope({
    display: { theme: "light", accent: "gray" },
    behavior: {
      allowsReminderNotification: false,
      entryScreen: "HOME",
      isForgottenExclusionConfirmSkipped: isSkipped,
    },
    providers: [],
  });
}

test("starts off under the entry screen and saves the same preference on another device", async ({
  page,
  browser,
}) => {
  const state = await mockApi(page);
  await page.goto("/settings");

  const toggle = preferenceSwitch(page);
  await expect(toggle).toBeVisible();
  await expect(toggle).not.toBeChecked();
  const section = page.getByText("화면 표시", { exact: true }).locator("..");
  await expect(section.getByRole("switch", { name: LABEL })).toHaveCount(1);
  const entryRow = section.getByTestId("settings-entry-screen");
  const entryBox = (await entryRow.boundingBox())!;
  const toggleBox = (await toggle.boundingBox())!;
  expect(toggleBox.y).toBeGreaterThanOrEqual(entryBox.y + entryBox.height);
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);
  expect(toggleBox.width).toBeGreaterThanOrEqual(44);

  await toggle.getByText(LABEL, { exact: true }).click();
  await expect(toggle).toBeChecked();
  await expect.poll(() => storedPreference(page)).toBe("true");
  expect(state.isForgottenExclusionConfirmSkipped).toBe(true);

  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport: page.viewportSize() ?? undefined,
  });
  try {
    const other = await context.newPage();
    await mockGoogleSignIn(other);
    await mockApi(other, {
      seedSession: false,
      handlers: {
        "POST /api/auth/token/refresh/web": (route) =>
          route.fulfill({ status: 401, json: { success: false } }),
        "POST /api/auth/sign": (route) =>
          route.fulfill({
            status: 201,
            json: envelope({ accessToken: "same-account-other-device" }),
          }),
        [`GET ${SETTINGS_PATH}`]: (route) =>
          route.fulfill({ json: settingsResponse(state.isForgottenExclusionConfirmSkipped) }),
      },
    });
    await other.goto("/login");
    await other.getByText("Google로 계속하기", { exact: true }).click();
    await expect(other).toHaveURL("/home");
    await other.goto("/settings");
    await expect(preferenceSwitch(other)).toBeChecked();
    await expect.poll(() => storedPreference(other)).toBe("true");
  } finally {
    await context.close();
  }

  await toggle.focus();
  await toggle.press("Space");
  await expect(toggle).not.toBeChecked();
  await expect.poll(() => storedPreference(page)).toBe("false");
  expect(
    state.requests
      .filter(({ path, method }) => path === SETTINGS_PATH && method === "PATCH")
      .map(({ body }) => body),
  ).toEqual([
    { isForgottenExclusionConfirmSkipped: true },
    { isForgottenExclusionConfirmSkipped: false },
  ]);
});

test("clears the device copy on sign-out and uses the other account's missing field as off", async ({
  page,
}) => {
  await mockGoogleSignIn(page);
  let isFirstAccount = true;
  await mockApi(page, {
    seedSession: false,
    handlers: {
      "POST /api/auth/token/refresh/web": (route) =>
        route.fulfill({ status: 401, json: { success: false } }),
      "POST /api/auth/sign": (route) =>
        route.fulfill({
          status: 201,
          json: envelope({ accessToken: isFirstAccount ? "first-account" : "second-account" }),
        }),
      "DELETE /api/auth/signout": (route) => route.fulfill({ json: envelope(null) }),
      [`GET ${SETTINGS_PATH}`]: (route) =>
        route.fulfill({ json: settingsResponse(isFirstAccount ? true : undefined) }),
    },
  });

  async function signInAndOpenSettings() {
    await page.goto("/login");
    await page.getByText("Google로 계속하기", { exact: true }).click();
    await expect(page).toHaveURL("/home");
    await page.goto("/settings");
  }

  await signInAndOpenSettings();
  await expect(preferenceSwitch(page)).toBeChecked();
  await expect.poll(() => storedPreference(page)).toBe("true");
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(page).toHaveURL("/");
  expect(await storedPreference(page)).toBeNull();

  isFirstAccount = false;
  await signInAndOpenSettings();
  await expect(preferenceSwitch(page)).not.toBeChecked();
  await expect.poll(() => storedPreference(page)).toBe("false");
});

test("keeps the device copy until the server responds and restores it on save failure", async ({
  page,
}) => {
  let completeRead!: (route: Route) => void;
  const settingsRequest = new Promise<Route>((resolve) => (completeRead = resolve));
  let releaseRead!: () => void;
  const settingsReady = new Promise<void>((resolve) => (releaseRead = resolve));
  await mockApi(page, {
    handlers: {
      [`GET ${SETTINGS_PATH}`]: async (route) => {
        completeRead(route);
        await settingsReady;
        await route.fulfill({ json: settingsResponse() });
      },
      [`PATCH ${SETTINGS_PATH}`]: (route) =>
        route.fulfill({ status: 500, json: { success: false } }),
    },
  });
  await page.addInitScript((key) => localStorage.setItem(key, "true"), STORAGE_KEY);
  try {
    await page.goto("/settings");
    await settingsRequest;
    expect(await storedPreference(page)).toBe("true");
  } finally {
    releaseRead();
  }

  const toggle = preferenceSwitch(page);
  await expect(toggle).not.toBeChecked();
  await expect.poll(() => storedPreference(page)).toBe("false");
  await toggle.click();
  await expect(page.getByTestId("toast-card").getByText("설정을 저장하지 못했어요.")).toBeVisible();
  await expect(toggle).not.toBeChecked();
  expect(await storedPreference(page)).toBe("false");
});
