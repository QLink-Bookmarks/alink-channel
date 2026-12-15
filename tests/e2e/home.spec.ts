import { type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { envelope, makeLink, mockApi } from "./support/mock-api";

const summaryPath = "/api/users/me/home";
const summary = { linkCount: 1, favoriteCount: 0, recentLinkCount: 0, dueTodoCount: 0 };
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
    state.requests.some(({ path, search }) => path === "/api/links" && search === "?size=1"),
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
