import { type Page, expect, test } from "@playwright/test";

import { boxOf, isWideProject } from "./support/helpers";
import { mockActionWrites } from "./support/mock-action-writes";
import {
  GOOD_IMAGE,
  HOUR_MS,
  type MockAction,
  envelope,
  makeDetail,
  makeLink,
  mockApi,
} from "./support/mock-api";

const longText = "좁은 화면에서 항상 한 줄로 표시되는 긴 제목 ".repeat(8).trim();
const link = makeLink({ id: 1, title: longText, isFavorite: true, thumbnailUrl: GOOD_IMAGE });
const section = (page: Page) => page.getByRole("region", { name: "오늘의 액션" });
const rows = (page: Page) => section(page).getByTestId("today-action-row");
const titles = (page: Page) => rows(page).getByTestId("today-action-title");
const row = (page: Page, title: string) =>
  rows(page).filter({
    has: page.getByTestId("today-action-title").getByText(title, { exact: true }),
  });
const check = (page: Page, title: string) =>
  section(page).getByRole("checkbox", { name: `${title} 완료`, exact: true });
const more = (page: Page) => section(page).getByRole("button", { name: "오늘의 액션 더보기" });
const error = "오늘의 액션을 불러오지 못했어요. 잠시 후 다시 시도해주세요.";
const size = () => (isWideProject() ? 5 : 3);

function action(
  id: number,
  title: string,
  reminderAt: Date | null,
  extra?: Partial<MockAction>,
): MockAction {
  return {
    id,
    title,
    reminderAt: reminderAt?.toISOString() ?? null,
    completedAt: null,
    linkId: link.id,
    linkUrl: link.url,
    linkTitle: link.title,
    linkThumbnailUrl: GOOD_IMAGE,
    linkFaviconUrl: null,
    ...extra,
  };
}

function mixedActions() {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(18, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const soon = new Date(now.getTime() + HOUR_MS);
  return [
    action(1, longText, yesterday),
    action(2, "오늘 알림", today),
    action(3, "반복 알림", soon, { repeatDays: ["WED"], repeatTime: "09:00" }),
    action(4, "알림 없음", null),
    action(5, "이틀 뒤", new Date(now.getTime() + 48 * HOUR_MS)),
    action(6, "완료한 액션", yesterday, { completedAt: now.toISOString() }),
  ];
}

function upcomingActions(count: number) {
  return Array.from({ length: count }, (_, index) =>
    action(index + 1, `액션 ${index + 1}`, new Date(Date.now() + (index + 1) * HOUR_MS)),
  );
}

async function setup(page: Page, actions: MockAction[]) {
  const detailActions = actions.map(({ id, title, reminderAt, completedAt }) => ({
    id,
    title,
    reminderAt,
    completedAt,
  }));
  return mockApi(page, {
    links: [link],
    details: { [link.id]: makeDetail(link, { actions: detailActions }) },
    actions,
  });
}

async function goHome(page: Page) {
  if (isWideProject()) await page.getByRole("button", { name: "홈", exact: true }).click();
  else await page.getByText("홈", { exact: true }).last().click();
  await expect(page).toHaveURL(/\/home$/);
}

async function reloadHome(page: Page) {
  if (isWideProject()) return goHome(page);
  const input = await page.context().newCDPSession(page);
  await input.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 180, y: 300 }],
  });
  for (const y of [340, 380, 430, 480]) {
    await input.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 180, y }],
    });
  }
  await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await input.detach();
}

test("shows only due actions in order with the total, dates, icons and a two-line row", async ({
  page,
}) => {
  const actions = mixedActions();
  const state = await setup(page, [...actions].reverse());
  await page.goto("/home");
  await expect(titles(page)).toHaveText([longText, "오늘 알림", "반복 알림"]);
  await expect(section(page).getByText("3개", { exact: true })).toHaveCount(0);
  await expect(section(page).getByText("오늘 확인해야할 액션이 3개 있어요!")).toBeVisible();
  await expect(section(page).getByText(/기한이 지난/)).toHaveCount(0);
  const yesterday = new Date(actions[0].reminderAt!);
  const overdue = rows(page).first();
  await expect(overdue.getByTestId("action-item-reminder-text")).toHaveText(
    `${yesterday.getMonth() + 1}월 ${yesterday.getDate()}일 18:00 (지남)`,
  );
  await expect(row(page, "오늘 알림").getByTestId("action-item-reminder-text")).toHaveText(
    /^00:00(?: \(지남\))?$/,
  );
  const repeat = row(page, "반복 알림");
  await expect(repeat.getByTestId("action-item-reminder-repeat")).toBeVisible();
  await expect(repeat.getByTestId("action-item-reminder-text")).not.toContainText("지남");
  const overdueIcon = overdue.getByTestId("action-item-reminder-once").locator("svg");
  const overdueText = overdue.getByTestId("action-item-reminder-text");
  const color = (node: Element) => getComputedStyle(node).color;
  expect(await overdueIcon.evaluate(color)).toBe(await overdueText.evaluate(color));
  expect(await overdueIcon.evaluate(color)).not.toBe(
    await repeat.locator("svg").last().evaluate(color),
  );
  await expect(page.getByTestId("today-action-thumbnail-image")).toHaveCount(
    isWideProject() ? 3 : 0,
  );
  for (const text of await overdue.getByText(longText, { exact: true }).all()) {
    expect(
      await text.evaluate((node) => ({
        overflow: node.scrollWidth > node.clientWidth,
        ellipsis: getComputedStyle(node).textOverflow,
        whiteSpace: getComputedStyle(node).whiteSpace,
      })),
    ).toEqual({ overflow: true, ellipsis: "ellipsis", whiteSpace: "nowrap" });
    expect((await text.boundingBox())!.x).toBeGreaterThan(
      (await check(page, longText).boundingBox())!.x + 16,
    );
  }
  expect(state.requests).toContainEqual(
    expect.objectContaining({
      path: "/api/actions",
      search: expect.stringContaining("reminderAt=due"),
    }),
  );
  await overdue.getByRole("link").click();
  await expect(page.getByTestId("link-detail-title")).toHaveText(link.title);
});

test("shows one row, hides more at the limit, and opens actions above the limit", async ({
  page,
}) => {
  const state = await setup(page, upcomingActions(1));
  await page.goto("/home");
  await expect(titles(page)).toHaveText(["액션 1"]);
  await expect(more(page)).toHaveCount(0);
  state.actions = upcomingActions(size());
  await reloadHome(page);
  await expect(titles(page)).toHaveCount(size());
  await expect(more(page)).toHaveCount(0);
  state.actions = upcomingActions(size() + 1);
  await reloadHome(page);
  await expect(more(page)).toHaveText("액션 전체");
  await expect(more(page).locator('svg[aria-hidden="true"]')).toBeVisible();
  await expect(titles(page)).toHaveCount(size());
  const heading = section(page).getByRole("heading", { name: "오늘의 액션" });
  const introduction = section(page).getByText(/오늘 확인해야할 액션이/);
  const headingBox = await boxOf(heading);
  const introBox = await boxOf(introduction);
  const moreBox = await boxOf(more(page));
  const rowBox = await boxOf(rows(page).first());
  if (isWideProject()) {
    expect(rowBox.x).toBeGreaterThan(introBox.x + introBox.width);
    expect(rowBox.y).toBeLessThan(introBox.y);
    expect(moreBox.y).toBeGreaterThan(introBox.y + introBox.height);
    await page.setViewportSize({ width: 1120, height: 800 });
    expect((await boxOf(rows(page).first())).y).toBeGreaterThan((await boxOf(heading)).y);
  } else {
    expect(headingBox.y).toBeGreaterThanOrEqual(moreBox.y);
    expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(moreBox.y + moreBox.height);
    expect(moreBox.x + moreBox.width).toBeCloseTo(rowBox.x + rowBox.width, 0);
    expect(introBox.y).toBeGreaterThan(moreBox.y + moreBox.height);
  }
  await more(page).click();
  await expect(page).toHaveURL(/\/actions$/);
});

test("moves completed rows after open ones, restores order on undo, and keeps the count until refresh", async ({
  page,
}) => {
  const state = await setup(page, upcomingActions(3));
  await page.goto("/home");
  const toggle = async (name: string, done: boolean) => {
    const saved = page.waitForResponse(
      (response) => response.url().endsWith("/completed") && response.ok(),
    );
    await check(page, name).click();
    await saved;
    if (done) await expect(check(page, name)).toBeChecked();
    else await expect(check(page, name)).not.toBeChecked();
  };
  await toggle("액션 1", true);
  await expect(titles(page)).toHaveText(["액션 2", "액션 3", "액션 1"]);
  await expect(row(page, "액션 1").getByTestId("action-item-reminder")).toHaveCount(0);
  await expect(row(page, "액션 1").getByTestId("today-action-title")).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  await toggle("액션 2", true);
  await expect(titles(page)).toHaveText(["액션 3", "액션 1", "액션 2"]);
  await toggle("액션 3", true);
  await expect(rows(page).getByRole("checkbox", { checked: true })).toHaveCount(3);
  await expect(titles(page)).toHaveCount(3);
  await expect(section(page).getByText("오늘 확인해야할 액션이 3개 있어요!")).toBeVisible();
  await toggle("액션 2", false);
  await expect(titles(page)).toHaveText(["액션 2", "액션 1", "액션 3"]);
  expect(state.actions.map((item) => Boolean(item.completedAt))).toEqual([true, false, true]);
  await reloadHome(page);
  await expect(titles(page)).toHaveText(["액션 2"]);
  await expect(section(page).getByText("오늘 확인해야할 액션이 1개 있어요!")).toBeVisible();
  if (isWideProject()) await page.getByRole("button", { name: "액션", exact: true }).click();
  else await page.getByText("액션", { exact: true }).last().click();
  await expect(page.getByRole("checkbox", { name: "완료 취소, 액션 1" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "완료 표시, 액션 2" })).not.toBeChecked();
});

test("rolls back a failed check and keeps rapid presses consistent with the actions screen", async ({
  page,
}) => {
  await setup(page, upcomingActions(size() + 1));
  await page.goto("/home");
  const checkbox = check(page, "액션 1");
  await expect(titles(page).first()).toHaveText("액션 1");
  await page.route(
    "**/api/actions/1/completed",
    (route) => route.fulfill({ status: 500, json: {} }),
    { times: 1 },
  );
  await checkbox.click();
  await expect(
    page.getByTestId("toast-card").getByText("액션을 저장하지 못했어요.", { exact: true }),
  ).toBeVisible();
  await expect(titles(page).first()).toHaveText("액션 1");
  await expect(checkbox).not.toBeChecked();

  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/actions/1/completed", async (route) => {
    await ready;
    await route.fallback();
  });
  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/1/completed") && response.ok(),
  );
  await checkbox.press("Space");
  await expect(checkbox).toBeChecked();
  await checkbox.press("Space");
  release();
  await saved;
  const done = await checkbox.isChecked();
  await more(page).click();
  const changed = page.getByRole("checkbox", { name: /완료 (취소|표시), 액션 1$/ });
  if (done) await expect(changed).toBeChecked();
  else await expect(changed).not.toBeChecked();
  await changed.click();
  if (done) await expect(changed).not.toBeChecked();
  else await expect(changed).toBeChecked();
  await goHome(page);
  if (done) await expect(check(page, "액션 1")).not.toBeChecked();
  else await expect(check(page, "액션 1")).toHaveCount(0);
});

test("mobile home keeps its completed row after returning from a linked detail", async ({
  page,
}) => {
  test.skip(isWideProject(), "Wide home refreshes on return.");
  await setup(page, upcomingActions(1));
  await page.goto("/home");
  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/1/completed") && response.ok(),
  );
  await check(page, "액션 1").click();
  await saved;
  await row(page, "액션 1").getByRole("link").click();
  await expect(page.getByTestId("link-detail-title")).toHaveText(link.title);
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(titles(page)).toHaveText(["액션 1"]);
  await expect(check(page, "액션 1")).toBeChecked();
  await expect(section(page).getByText("오늘 확인해야할 액션이 1개 있어요!")).toBeVisible();
  await reloadHome(page);
  await expect(section(page)).toHaveCount(0);
});

test("skips the action request at zero and hides the section if the fetched list is empty", async ({
  page,
}) => {
  const state = await setup(page, []);
  await page.goto("/home");
  await expect(page.getByRole("region", { name: "즐겨찾기" })).toBeVisible();
  await expect(section(page)).toHaveCount(0);
  expect(state.requests.filter(({ path }) => path === "/api/actions")).toHaveLength(0);
  await page.route("**/api/users/me/home", (route) =>
    route.fulfill({
      json: envelope({
        linkCount: 1,
        favoriteCount: 1,
        recentLinkCount: 0,
        dueActionCount: 1,
      }),
    }),
  );
  const requested = page.waitForResponse((response) => response.url().includes("reminderAt=due"));
  await reloadHome(page);
  await requested;
  await expect(section(page)).toHaveCount(0);
});

test("removing a reminder from the actions screen removes the row on return", async ({ page }) => {
  const state = await setup(page, upcomingActions(size() + 1));
  await mockActionWrites(page, state);
  await page.goto("/home");
  await more(page).click();
  await page.getByTestId("action-item-title").getByText("액션 1", { exact: true }).click();
  const detail = page.getByTestId("link-detail-actions");
  await detail.getByTestId("action-item-title").getByText("액션 1", { exact: true }).click();
  await page.getByTestId("action-schedule-panel").getByText("알림 없음", { exact: true }).click();
  await page.getByTestId("link-detail-actions-save").click();
  await expect.poll(() => state.actions.find(({ id }) => id === 1)?.reminderAt).toBeNull();
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.getByRole("button", { name: "뒤로" }).click();
  await goHome(page);
  await expect(titles(page).first()).toHaveText("액션 2");
  await expect(more(page)).toHaveCount(0);
});

test("isolates the list error and retries via home refresh even when the summary fails", async ({
  page,
}) => {
  await setup(page, upcomingActions(6));
  await page.route("**/api/users/me/home", (route) => route.fulfill({ status: 500, json: {} }));
  await page.route(
    (url) => url.pathname === "/api/actions" && url.searchParams.get("reminderAt") === "due",
    (route) => route.fulfill({ status: 500, json: {} }),
    { times: 1 },
  );
  await page.goto("/home");
  await expect(page.getByText(error)).toBeVisible();
  await expect(page.getByRole("region", { name: "즐겨찾기" })).toBeVisible();
  await expect(section(page).getByRole("button")).toHaveCount(0);
  await reloadHome(page);
  await expect(titles(page)).toHaveCount(size());
  await expect(more(page)).toBeVisible();
  await expect(section(page).getByText(/오늘 확인해야할 액션이|\d+개$/)).toHaveCount(0);
});
