import { type Page, expect, test } from "@playwright/test";

import { textContrast } from "./support/color";
import { boxOf, firstRowCount, isWideProject } from "./support/helpers";
import {
  GOOD_IMAGE,
  envelope,
  makeDetail,
  makeLink,
  mockApi,
  settingsHandler,
} from "./support/mock-api";

const title = "잊고 있던 링크";
const introduction = "잊고 계셨던 링크들이에요! 오랜만에 열어볼까요?";
const preference = "잊고 있던 링크 제외 확인창 생략";
const summaryPath = "**/api/users/me/home";
const recentlySaved = "최근에 저장한 링크";
const section = (page: Page) => page.getByRole("region", { name: title });
const cards = (page: Page) => section(page).getByRole("link");
const more = (page: Page) => section(page).getByRole("button", { name: `${title} 더보기` });
const next = (page: Page) => section(page).getByRole("button", { name: "다음" });
const exclude = (page: Page, id: number) =>
  section(page).getByRole("button", { name: `오래된 문서 ${id} 제외`, exact: true });
const remove = (page: Page, id: number) =>
  section(page).getByRole("button", { name: `오래된 문서 ${id} 삭제`, exact: true });
const dialog = (page: Page) => page.getByRole("alertdialog");
const checkbox = (page: Page) => dialog(page).getByRole("checkbox", { name: "다음부터 묻지 않기" });
const listRequest = (url: URL) =>
  url.pathname === "/api/links" && url.searchParams.get("isForgotten") === "true";
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000 - 600_000).toISOString();

function fixture(count = 4) {
  const old = Array.from({ length: count }, (_, index) =>
    makeLink({
      id: index + 1,
      title: `오래된 문서 ${index + 1}`,
      createdAt: daysAgo(215 - index * 31),
    }),
  );
  if (old[2]) old[2].createdAt = daysAgo(390);
  const recent = makeLink({ id: 50, title: "오늘의 문서", createdAt: daysAgo(0) });
  const links = [...old.reverse(), recent];
  return {
    links,
    linkViews: { 3: old.some(({ id }) => id === 3) ? [daysAgo(65)] : [] },
    details: Object.fromEntries(links.map((link) => [link.id, makeDetail(link)])),
  };
}

function hold() {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release };
}

test("presents the server order, both reasons and the full list with standard link cards", async ({
  page,
}) => {
  const data = fixture();
  data.links.push(
    makeLink({ id: 51, title: "89일 된 문서", createdAt: daysAgo(89) }),
    makeLink({ id: 52, title: "59일 전 열람", createdAt: daysAgo(180) }),
    makeLink({ id: 53, title: "다른 사람 문서", ownerId: 2, createdAt: daysAgo(500) }),
  );
  await mockApi(page, { ...data, linkViews: { ...data.linkViews, 52: [daysAgo(59)] } });
  await page.goto("/home");
  await expect(section(page).getByText(introduction)).toBeVisible();
  await expect(cards(page).first()).toHaveAccessibleName("오래된 문서 1, 7개월 전 저장");
  if (isWideProject()) {
    await expect.poll(() => firstRowCount(cards(page))).toBe(3);
    await expect(cards(page).nth(1)).toHaveAccessibleName("오래된 문서 2, 6개월 전 저장");
    await expect(cards(page).nth(2)).toHaveAccessibleName("오래된 문서 4, 4개월 전 저장");
  } else {
    await expect(cards(page)).toHaveCount(1);
    await next(page).click();
    await expect(cards(page)).toContainText("오래된 문서 2");
    await next(page).click();
    await expect(cards(page)).toContainText("오래된 문서 4");
    await next(page).click();
    await expect(
      section(page).getByText(`더보기를 눌러 ${title} 전체 목록을 확인해보세요`),
    ).toBeInViewport();
  }
  await more(page).click();
  await expect(page).toHaveURL(/\/home\/forgotten$/);
  const grid = page.getByTestId("link-card-title");
  await expect(grid).toHaveText([
    "오래된 문서 1",
    "오래된 문서 2",
    "오래된 문서 4",
    "오래된 문서 3",
  ]);
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(introduction)).toBeVisible();
  await expect(page.getByRole("button", { name: /제외/ })).toHaveCount(0);
  await grid.first().click();
  await expect(page).toHaveURL(isWideProject() ? /\/home\/forgotten\?linkId=1$/ : /\/links\/1$/);
  if (isWideProject()) await page.getByTestId("link-detail-close").click();
  else await page.goBack();
  await expect(page).toHaveURL(/\/home\/forgotten$/);
  await page.getByRole("button", { name: "뒤로", exact: true }).first().click();
  await expect(page).toHaveURL(/\/home$/);
  await page.goto("/home/forgotten");
  await page.reload();
  await expect(grid).toHaveCount(4);
});

test("shows both dates and replaces a link only after opening its original", async ({ page }) => {
  const data = fixture();
  const link = data.links.find(({ id }) => id === 1)!;
  link.createdAt = daysAgo(400);
  await mockApi(page, {
    ...data,
    linkViews: { ...data.linkViews, 1: [daysAgo(195)], 2: [daysAgo(65)] },
  });
  await page.goto("/home");
  const first = cards(page).first();
  await expect(first).toHaveAccessibleName("오래된 문서 1, 1년 전 저장 · 6개월 전 열람");
  if (!isWideProject()) {
    await next(page).click();
    await next(page).click();
  }
  await expect(cards(page).filter({ hasText: "오래된 문서 2" })).toHaveAccessibleName(
    "오래된 문서 2, 6개월 전 저장 · 2개월 전 열람",
  );
  if (!isWideProject()) {
    const previous = section(page).getByRole("button", { name: "이전" });
    await previous.click();
    await previous.click();
  }
  await first.click();
  await expect(page).toHaveURL(isWideProject() ? /linkId=1/ : /\/links\/1$/);
  await page.goto("/home");
  await expect(first).toContainText("오래된 문서 1");
  await first.click();
  await page.context().route(link.url, (route) => route.fulfill({ body: "original" }));
  const write = page.waitForResponse((response) => response.url().endsWith("/api/links/1/views"));
  await page.getByTestId("link-detail-source").click();
  expect((await write).ok()).toBe(true);
  await page.goto("/home");
  await expect(section(page).getByText("오래된 문서 1", { exact: true })).toHaveCount(0);
});

test("cancels with keyboard, overlay or cancel button and restores focus", async ({ page }) => {
  const state = await mockApi(page, fixture());
  await page.goto("/home");
  await expect(exclude(page, 1)).toBeVisible();
  for (const closeBy of ["cancel", "escape", "overlay"]) {
    await exclude(page, 1).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveAccessibleName("잊고 있던 링크에서 제외할까요?");
    await expect(dialog(page)).toHaveAccessibleDescription(
      "이 링크는 잊고 있던 링크에 다시 나오지 않아요",
    );
    await expect(checkbox(page)).not.toBeChecked();
    if (closeBy === "escape") {
      await expect(dialog(page).getByRole("button", { name: "취소" })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(checkbox(page)).toBeFocused();
      await page.keyboard.press("Space");
      await expect(checkbox(page)).toBeChecked();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(dialog(page).getByRole("button", { name: "제외" })).toBeFocused();
      await page.keyboard.press("Escape");
    } else {
      await dialog(page).getByText("다음부터 묻지 않기").click();
      await expect(checkbox(page)).toBeChecked();
      if (closeBy === "cancel") await dialog(page).getByRole("button", { name: "취소" }).click();
      else await page.mouse.click(4, 4);
    }
    await expect(dialog(page)).toHaveCount(0);
    await expect(exclude(page, 1)).toBeFocused();
  }
  const box = (await exclude(page, 1).boundingBox())!;
  expect(Math.min(box.height, box.width)).toBeGreaterThanOrEqual(44);
  expect(state.isForgottenExclusionConfirmSkipped).toBe(false);
  expect(state.forgottenExclusions.size).toBe(0);
  await remove(page, 1).focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toHaveAccessibleName("링크를 삭제할까요?");
  await page.keyboard.press("Escape");
  await expect(remove(page, 1)).toBeFocused();
});

test("refills after confirmation and then excludes directly when the preference is saved", async ({
  page,
}) => {
  const state = await mockApi(page, fixture());
  const write = hold();
  const direct = hold();
  const requests: unknown[] = [];
  await page.route("**/api/links/*/forgotten-exclusion", async (route) => {
    requests.push(route.request().postDataJSON());
    await (requests.length === 1 ? write.ready : direct.ready);
    await route.fallback();
  });
  await page.goto("/home");
  await exclude(page, 1).click();
  const checkSize = (await checkbox(page).boundingBox())!;
  expect(Math.min(checkSize.height, checkSize.width)).toBeGreaterThanOrEqual(44);
  await checkbox(page).click();
  await dialog(page).getByRole("button", { name: "제외", exact: true }).dblclick();
  await expect(dialog(page).getByRole("button", { name: "제외 중..." })).toBeDisabled();
  await expect(dialog(page).getByRole("button", { name: "취소" })).toBeDisabled();
  await expect(checkbox(page)).toBeDisabled();
  write.release();
  await expect(dialog(page)).toHaveCount(0);
  await expect(cards(page).first()).toHaveAccessibleName(/오래된 문서 2/);
  await expect(cards(page).first()).toBeFocused();
  await expect(more(page)).toHaveCount(0);
  await expect(section(page).getByText(/전체 목록을 확인해보세요/)).toHaveCount(0);
  await expect(section(page).getByTestId("home-link-card")).toHaveCount(3);
  await expect.poll(() => state.isForgottenExclusionConfirmSkipped).toBe(true);
  await remove(page, 2).click();
  await expect(dialog(page)).toHaveAccessibleName("링크를 삭제할까요?");
  await dialog(page).getByRole("button", { name: "취소" }).click();
  await exclude(page, 2).dblclick();
  await expect(dialog(page)).toHaveCount(0);
  await expect(
    section(page).getByRole("button", { name: "오래된 문서 2 제외 중..." }),
  ).toBeDisabled();
  await expect(remove(page, 2)).toBeDisabled();
  direct.release();
  await expect(cards(page).first()).toHaveAccessibleName(/오래된 문서 4/);
  await expect(cards(page).first()).toBeFocused();
  expect(requests).toEqual([{ isExcluded: true }, { isExcluded: true }]);
  await page.goto("/home/forgotten");
  await expect(page.getByTestId("link-card-title")).toHaveText(["오래된 문서 4", "오래된 문서 3"]);
  await page.goto("/links");
  await expect(
    page.getByTestId("link-card-title").filter({ hasText: "오래된 문서 1" }),
  ).toBeVisible();
  await page.goto("/settings");
  const toggle = page.getByRole("switch", { name: preference });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect.poll(() => state.isForgottenExclusionConfirmSkipped).toBe(false);
  await page.goto("/home");
  await exclude(page, 4).click();
  await expect(dialog(page)).toBeVisible();
});

test("keeps the preference after exclusion fails and shows only a toast for both failure paths", async ({
  page,
}) => {
  const state = await mockApi(page, fixture());
  await page.route("**/api/links/*/forgotten-exclusion", (route) => route.fulfill({ status: 500 }));
  await page.goto("/home");
  await exclude(page, 1).click();
  await checkbox(page).click();
  await dialog(page).getByRole("button", { name: "제외", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(exclude(page, 1)).toBeFocused();
  await expect(page.getByTestId("toast-card").getByText("제외에 실패했어요.")).toBeVisible();
  await expect.poll(() => state.isForgottenExclusionConfirmSkipped).toBe(true);
  const failed = page.waitForResponse((response) =>
    response.url().endsWith("/forgotten-exclusion"),
  );
  await exclude(page, 1).click();
  expect((await failed).status()).toBe(500);
  await expect(dialog(page)).toHaveCount(0);
  await expect(exclude(page, 1)).toBeFocused();
  await expect(page.getByTestId("toast-card").getByText("제외에 실패했어요.").last()).toBeVisible();
  expect(state.forgottenExclusions.size).toBe(0);
});

test("leaves confirmation enabled when only saving the checkbox preference fails", async ({
  page,
}) => {
  await mockApi(page, fixture());
  await page.route("**/api/users/me/settings", (route) =>
    route.request().method() === "PATCH" ? route.fulfill({ status: 500 }) : route.fallback(),
  );
  await page.goto("/home");
  await exclude(page, 1).click();
  await checkbox(page).click();
  await dialog(page).getByRole("button", { name: "제외", exact: true }).click();
  await expect(cards(page).first()).toContainText("오래된 문서 2");
  await expect(page.getByText(/실패했어요|저장하지 못했어요/)).toHaveCount(0);
  await exclude(page, 2).click();
  await expect(dialog(page)).toBeVisible();
  await expect(checkbox(page)).not.toBeChecked();
});

test("uses the shared delete confirmation, preserves failures and moves focus after deletion", async ({
  page,
}) => {
  const state = await mockApi(page, fixture(2));
  const pending = hold();
  let attempts = 0;
  await page.route("**/api/links/*", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 500 });
    await pending.ready;
    await route.fallback();
  });
  await page.goto("/home");
  await remove(page, 1).click();
  await expect(dialog(page)).toHaveAccessibleDescription(
    "삭제하면 이 링크를 다시 되돌릴 수 없습니다.",
  );
  await dialog(page).getByRole("button", { name: "삭제" }).click();
  await expect(page.getByTestId("toast-card").getByText("삭제에 실패했어요.")).toBeVisible();
  await expect(remove(page, 1)).toBeFocused();
  await remove(page, 1).click();
  await dialog(page).getByRole("button", { name: "삭제" }).dblclick();
  await expect(dialog(page).getByRole("button", { name: "삭제 중..." })).toBeDisabled();
  await expect(dialog(page).getByRole("button", { name: "취소" })).toBeDisabled();
  pending.release();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toHaveAccessibleName(/오래된 문서 2/);
  await expect(cards(page)).toBeFocused();
  expect(attempts).toBe(2);
  expect(state.links.some(({ id }) => id === 1)).toBe(false);
  await remove(page, 2).click();
  await dialog(page).getByRole("button", { name: "삭제" }).click();
  await expect(section(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: recentlySaved })).toBeFocused();
});

test("goes back a page when the active last card is excluded", async ({ page }) => {
  test.skip(isWideProject());
  await mockApi(page, { ...fixture(3), isForgottenExclusionConfirmSkipped: true });
  await page.goto("/home");
  await next(page).click();
  await next(page).click();
  await exclude(page, 3).click();
  await expect(cards(page)).toContainText("오래된 문서 2");
  await expect(cards(page)).toBeFocused();
  await expect(cards(page)).toBeInViewport();
});

test("isolates preview errors and falls back to the list when the summary fails", async ({
  page,
}) => {
  await mockApi(page, fixture());
  const pending = hold();
  let failPreview = true;
  await page.route(listRequest, async (route) => {
    await pending.ready;
    if (failPreview) return route.fulfill({ status: 500 });
    await route.fallback();
  });
  await page.goto("/home");
  await expect(page.getByTestId("forgotten-links-skeleton")).toBeAttached();
  pending.release();
  await expect(
    section(page).getByText(`${title}를 불러오지 못했어요. 잠시 후 다시 시도해주세요.`),
  ).toBeVisible();
  await expect(section(page).getByText(introduction)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: recentlySaved })).toBeVisible();
  failPreview = false;
  await page.route(summaryPath, (route) => route.fulfill({ status: 500 }));
  await page.reload();
  await expect(more(page)).toBeVisible();
  await expect(cards(page).first()).toContainText("오래된 문서 1");
});

test("handles loading, retry and empty states on direct list entry", async ({ page }) => {
  await mockApi(page, fixture(0));
  const pending = hold();
  let isFailing = true;
  await page.route(listRequest, async (route) => {
    await pending.ready;
    if (isFailing) return route.fulfill({ status: 500 });
    await route.fallback();
  });
  await page.goto("/home/forgotten");
  await expect(page.getByTestId("link-card-grid")).toBeVisible();
  pending.release();
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible({ timeout: 12_000 });
  isFailing = false;
  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(page.getByText("아직 링크가 없어요", { exact: true })).toBeVisible();
  await page.route(summaryPath, (route) =>
    route.fulfill({
      json: envelope({
        linkCount: 1,
        favoriteCount: 0,
        dueTodoCount: 0,
        recentLinkCount: 1,
        forgottenLinkCount: 1,
      }),
    }),
  );
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: recentlySaved })).toBeVisible();
  await expect(section(page)).toHaveCount(0);
});

for (const accent of ["gray", "pink", "blue"] as const) {
  test(`distinguishes forgotten card actions in dark mode with ${accent}`, async ({ page }) => {
    const data = fixture(1);
    data.links.find(({ id }) => id === 1)!.thumbnailUrl = GOOD_IMAGE;
    await mockApi(page, {
      ...data,
      linkViews: { ...data.linkViews, 50: Array(3).fill(daysAgo(0)) },
      handlers: { "GET /api/users/me/settings": settingsHandler("dark", accent) },
    });
    await page.goto("/home");
    await expect(page.locator("html")).toHaveAttribute("data-accent", accent);
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.getByTestId("home-content").getByRole("heading", { level: 2 })).toHaveText([
      "즐겨찾기",
      "자주 찾는 링크",
      title,
      recentlySaved,
    ]);
    const card = section(page).getByTestId("home-link-card");
    await expect(card).toHaveCSS("border-top-width", "1px");
    await expect(card).toHaveCSS("box-shadow", "none");
    const background = await card.evaluate((node) => getComputedStyle(node).backgroundColor);
    await expect(card).not.toHaveCSS("border-top-color", background);
    const recentCard = page
      .getByRole("region", { name: recentlySaved })
      .getByTestId("home-link-card");
    expect((await boxOf(card)).height).toBeCloseTo((await boxOf(recentCard)).height, 0);
    const image = await boxOf(card.getByTestId("home-link-preview"));
    const excludeBox = await boxOf(exclude(page, 1));
    const removeBox = await boxOf(remove(page, 1));
    expect(excludeBox.x + excludeBox.width).toBeLessThanOrEqual(removeBox.x);
    expect(removeBox.x + removeBox.width).toBeLessThanOrEqual(image.x + image.width);
    expect(removeBox.x).toBeGreaterThan(image.x + image.width / 2);
    for (const button of [exclude(page, 1), remove(page, 1)]) {
      const box = await boxOf(button);
      expect(Math.min(box.height, box.width)).toBeGreaterThanOrEqual(44);
      expect(box.y).toBeGreaterThanOrEqual(image.y);
      expect(box.y + box.height).toBeLessThan(image.y + image.height);
      await expect(button).toHaveText("");
      const surface = button.locator('[aria-hidden="true"]');
      const icon = surface.locator("svg");
      await expect(icon).toBeVisible();
      await expect(surface).toHaveCSS("background-color", background);
      await expect(surface).toHaveCSS(
        "box-shadow",
        /^(none|rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, rgba\(0, 0, 0, 0\) 0px 0px 0px 0px)*)$/,
      );
      expect(await textContrast(icon)).toBeGreaterThanOrEqual(3);
    }
    await exclude(page, 1).click();
    await expect(dialog(page)).toHaveAccessibleName("잊고 있던 링크에서 제외할까요?");
    await expect(page).toHaveURL(/\/home$/);
    await dialog(page).getByRole("button", { name: "취소" }).click();
    await remove(page, 1).click();
    await expect(dialog(page)).toHaveAccessibleName("링크를 삭제할까요?");
    await expect(page).toHaveURL(/\/home$/);
    await expect(dialog(page)).toHaveCSS("box-shadow", "none");
  });
}
