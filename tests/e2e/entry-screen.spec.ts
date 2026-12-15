import type { UserEntryScreen } from "@/features/account/types";
import { type Page, type Route, expect, test } from "@playwright/test";

import { envelope, makeLink, mockApi } from "./support/mock-api";

const SETTINGS_PATH = "/api/users/me/settings";
const link = makeLink({ id: 7, title: "진입 화면 검증 링크" });

function entryOption(page: Page, name: "홈" | "링크") {
  return page.getByTestId("settings-entry-screen").getByRole("radio", { name, exact: true });
}

function storedEntryScreen(page: Page) {
  return page.evaluate(() => sessionStorage.getItem("qlink-entry-screen"));
}

async function mockGoogleLogin(page: Page) {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
        window.google = { accounts: { oauth2: { initTokenClient: ({ callback }) => ({
          requestAccessToken: () => callback({ access_token: "google-token" }),
        }) } } };
      `,
    }),
  );
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByText("Google로 계속하기", { exact: true }).click();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "로그아웃", exact: true })
    .click();
  await expect(page).toHaveURL("/");
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        const style = document.createElement("style");
        style.textContent = "#error-toast { display: none !important; }";
        document.head.append(style);
      },
      { once: true },
    );
  });
  await mockGoogleLogin(page);
});

test("starts on home, saves links in settings, and opens links next time on either browser", async ({
  page,
  browser,
}) => {
  const handlers = {
    "POST /api/auth/token/refresh/web": (route: Route) =>
      route.fulfill({ status: 401, json: { success: false } }),
    "POST /api/auth/sign": (route: Route) =>
      route.fulfill({ status: 201, json: envelope({ accessToken: "entry-screen-test" }) }),
    "POST /api/auth/signout": (route: Route) => route.fulfill({ json: envelope(null) }),
  };
  const state = await mockApi(page, { seedSession: false, links: [link], handlers });
  await signIn(page);
  await expect(page).toHaveURL("/home");

  await page.goto("/settings");
  await expect(page.getByText("기본 진입 화면", { exact: true })).toBeVisible();
  await expect(entryOption(page, "홈")).toBeChecked();
  await entryOption(page, "링크").click();
  await expect(entryOption(page, "링크")).toBeChecked();
  await expect.poll(() => state.entryScreen).toBe("LINKS");
  await expect.poll(() => storedEntryScreen(page)).toBe("LINKS");
  await expect(page).toHaveURL("/settings");

  await signOut(page);
  await signIn(page);
  await expect(page).toHaveURL("/links");
  await expect(page.getByText(link.title, { exact: true }).first()).toBeVisible();

  const second = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport: page.viewportSize() ?? undefined,
  });
  try {
    const otherPage = await second.newPage();
    await mockGoogleLogin(otherPage);
    await mockApi(otherPage, {
      seedSession: false,
      entryScreen: state.entryScreen,
      links: [link],
      handlers,
    });
    await signIn(otherPage);
    await expect(otherPage).toHaveURL("/links");
    await expect(otherPage.getByText(link.title, { exact: true }).first()).toBeVisible();
  } finally {
    await second.close();
  }

  await page.goto("/home");
  await expect(page).toHaveURL("/home");
  await page.reload();
  await expect(page).toHaveURL("/home");
  await expect(page.getByText("인증 정보를 확인 중입니다…")).toBeHidden();
});

test("enters with the device copy while the settings response is unavailable", async ({ page }) => {
  let rejectSettings!: () => void;
  const settingsUnavailable = new Promise<void>((resolve) => (rejectSettings = resolve));
  const state = await mockApi(page, {
    links: [link],
    handlers: {
      [`GET ${SETTINGS_PATH}`]: async (route) => {
        await settingsUnavailable;
        await route.fulfill({ status: 500, json: { success: false } });
      },
    },
  });
  await page.addInitScript(() => sessionStorage.setItem("qlink-entry-screen", "LINKS"));
  try {
    await page.goto("/login");
    await expect.poll(() => state.requests.some(({ path }) => path === SETTINGS_PATH)).toBe(true);
    await expect(page).toHaveURL("/links");
    await expect(page.getByText(link.title, { exact: true }).first()).toBeVisible();
  } finally {
    rejectSettings();
  }
});

test("finishes with the last choice even when the previous save is still running", async ({
  page,
}) => {
  let releaseFirst!: () => void;
  const firstSave = new Promise<void>((resolve) => (releaseFirst = resolve));
  const state = await mockApi(page, {
    handlers: {
      [`PATCH ${SETTINGS_PATH}`]: async (route, request) => {
        const { entryScreen } = request.postDataJSON() as { entryScreen: UserEntryScreen };
        if (entryScreen === "LINKS") await firstSave;
        state.entryScreen = entryScreen;
        await route.fulfill({ json: envelope(null) });
      },
    },
  });
  const saves = () =>
    state.requests.filter(({ method, path }) => method === "PATCH" && path === SETTINGS_PATH);

  await page.goto("/settings");
  await expect(entryOption(page, "홈")).toBeChecked();
  try {
    await entryOption(page, "링크").click();
    await expect.poll(() => saves().length).toBe(1);
    await entryOption(page, "홈").click();
    await expect(entryOption(page, "홈")).toBeChecked();
    expect(saves()).toHaveLength(1);
  } finally {
    releaseFirst();
  }

  await expect
    .poll(() => saves().map(({ body }) => body))
    .toEqual([{ entryScreen: "LINKS" }, { entryScreen: "HOME" }]);
  await expect.poll(() => storedEntryScreen(page)).toBe("HOME");
  await page.goto("/login");
  await expect(page).toHaveURL("/home");
});

test("restores the previous selection and shows the save error", async ({ page }) => {
  let rejectSave!: () => void;
  const save = new Promise<void>((resolve) => (rejectSave = resolve));
  await mockApi(page, {
    handlers: {
      [`PATCH ${SETTINGS_PATH}`]: async (route) => {
        await save;
        await route.fulfill({ status: 500, json: { success: false } });
      },
    },
  });
  await page.goto("/settings");
  await expect(entryOption(page, "홈")).toBeChecked();
  try {
    await entryOption(page, "링크").click();
    await expect(entryOption(page, "링크")).toBeChecked();
  } finally {
    rejectSave();
  }
  await expect(page.getByTestId("toast-card").getByText("설정을 저장하지 못했어요.")).toBeVisible();
  await expect(entryOption(page, "홈")).toBeChecked();
  await expect.poll(() => storedEntryScreen(page)).toBe("HOME");
});
