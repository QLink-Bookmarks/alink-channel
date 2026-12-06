import { type Locator, type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { buildDetailFixtures, openDetailAt } from "./support/link-detail-fixtures";
import { envelope, mockApi } from "./support/mock-api";

const COPY = "링크가 복사됐어요.";
const ERROR = "새로고침에 실패했어요.";
const INFO = "제목을 입력해주세요.";
const MOVED = "'내 폴더'(으)로 옮겼어요.";
const detailId = 1;

function card(page: Page, title: string) {
  return page.getByTestId("toast-card").filter({ hasText: title });
}

async function settleCard(toast: Locator) {
  await expect
    .poll(() =>
      toast.evaluate((node) => {
        for (let element: Element | null = node; element; element = element.parentElement) {
          if (element.getAnimations().some((animation) => animation.playState === "running"))
            return false;
        }
        return true;
      }),
    )
    .toBe(true);
}

async function setUp(page: Page, { shared = true, nextId = 2 } = {}) {
  const fixture = buildDetailFixtures();
  await mockApi(page, {
    ...fixture,
    folders: [
      {
        id: 1,
        name: "내 폴더",
        ownerId: 1,
        emoji: null,
        isShared: false,
        shareCounts: 0,
        linkCounts: 0,
      },
      {
        id: 2,
        name: "가볼 곳",
        ownerId: shared ? 20 : 1,
        emoji: null,
        isShared: shared,
        shareCounts: 1,
        linkCounts: 1,
      },
    ],
  });
  await page.route("**/api/links/1/copy", (route) =>
    route.fulfill({ json: envelope(nextId === 0 ? {} : { id: nextId }) }),
  );
  await openDetailAt(page, detailId, isWideProject());
}

async function openFolderPicker(
  page: Page,
  title: string,
  opener: () => Promise<void>,
  confirm: string,
) {
  await opener();
  const scope = isWideProject() ? page.getByRole("dialog", { name: title }) : page;
  await scope.getByRole("radio", { name: /내 폴더/ }).click();
  await scope.getByRole("button", { name: confirm, exact: true }).click();
}

async function copyLink(page: Page) {
  await openFolderPicker(
    page,
    "개인 폴더로 추가",
    () => page.getByRole("button", { name: "개인 폴더로 추가" }).click(),
    "추가",
  );
  if (isWideProject()) {
    await expect(page.getByRole("dialog", { name: "개인 폴더로 추가" })).toHaveCount(0);
  }
  await expect(card(page, COPY)).toBeVisible();
}

async function failRefresh(page: Page) {
  let attempts = 0;
  let finishRefresh: () => void = () => {};
  const lastResponse = new Promise<void>((resolve) => {
    finishRefresh = resolve;
  });
  await page.route("**/api/links/1", async (route) => {
    attempts += 1;
    if (attempts === 4) await lastResponse;
    return route.fulfill({ status: 500, json: { success: false } });
  });
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  try {
    await expect.poll(() => attempts).toBeGreaterThanOrEqual(3);
    await copyLink(page);
  } finally {
    finishRefresh();
  }
  await expect(card(page, ERROR)).toBeVisible({ timeout: 12_000 });
}

test("link copy offers one action, clears the old toast when the picker reopens, and moves on activation", async ({
  page,
}) => {
  await setUp(page);
  await copyLink(page);
  const toast = card(page, COPY);
  const picker = page.getByRole("button", { name: "개인 폴더로 추가" });
  await openFolderPicker(
    page,
    "개인 폴더로 추가",
    async () => {
      await picker.click();
      await expect(toast).toHaveCount(0);
    },
    "추가",
  );
  if (isWideProject()) {
    await expect(page.getByRole("dialog", { name: "개인 폴더로 추가" })).toHaveCount(0);
  }
  await expect(page.getByTestId("toast-card")).toHaveCount(1);
  const action = toast.getByRole("button", { name: "이동" });
  const close = toast.getByRole("button", { name: "닫기" });
  await expect(action).toBeVisible();
  await expect(close).toBeVisible();
  await settleCard(toast);
  const actionBox = (await action.boundingBox())!;
  const closeBox = (await close.boundingBox())!;
  expect(
    Math.min(actionBox.width, actionBox.height, closeBox.width, closeBox.height),
  ).toBeGreaterThanOrEqual(44);
  expect(actionBox.y).toBeCloseTo(closeBox.y, 0);
  await expect(toast).toHaveCSS("box-shadow", "none");
  await expect(page.locator('[aria-live="polite"]').getByText(`${COPY} 이동 버튼`)).toHaveCount(1);
  await action.click();
  await expect(toast).toHaveCount(0);
  await expect(page).toHaveURL(isWideProject() ? /[?&]linkId=2/ : /\/links\/2/);
});

test("a success behind an action is announced once without moving the action", async ({ page }) => {
  await setUp(page);
  await page.clock.setFixedTime(new Date());
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator.clipboard, "writeText", { value: async () => {} });
  });
  await copyLink(page);
  const front = card(page, COPY);
  const action = front.getByRole("button", { name: "이동" });
  await expect(action).toBeVisible();
  await settleCard(front);
  const firstBox = await action.boundingBox();
  await page.getByRole("button", { name: "공유", exact: true }).click();
  await page.getByRole("button", { name: "원본 링크 공유" }).click();
  const polite = page.locator('[aria-live="polite"]');
  await expect(polite.getByText(/링크 복사 완료/)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(card(page, "링크 복사 완료").getByRole("button", { name: "닫기" })).toHaveCount(0);
  await expect(action).toBeVisible();
  await settleCard(front);
  const secondBox = await action.boundingBox();
  expect(secondBox?.x).toBeCloseTo(firstBox!.x, 0);
  expect(secondBox?.y).toBeCloseTo(firstBox!.y, 0);
  await page.keyboard.press("Shift");
  await action.focus();
  await expect(card(page, "링크 복사 완료").getByRole("button", { name: "닫기" })).toBeVisible();
  await expect(polite.getByText(/링크 복사 완료/)).toHaveCount(1);
});

test("copy without a destination keeps the success notification and reload clears it", async ({
  page,
}) => {
  await setUp(page, { nextId: 0 });
  await copyLink(page);
  await expect(card(page, COPY).getByRole("button", { name: "이동" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("link-detail-title")).toBeVisible();
  await expect(page.getByTestId("toast-card")).toHaveCount(0);
});

test("move displays success and an empty edit displays info with no save", async ({ page }) => {
  await setUp(page, { shared: false });
  await openFolderPicker(
    page,
    "폴더 이동",
    () => page.getByTestId("link-detail-folder-move").click(),
    "확인",
  );
  const success = card(page, MOVED);
  await expect(success).toBeVisible();
  const successColor = await success
    .getByText(MOVED)
    .evaluate((node) => getComputedStyle(node).color);
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page.getByPlaceholder("링크 제목").fill("");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const info = card(page, INFO);
  await expect(info).toBeVisible();
  await expect(info.getByText(INFO)).toHaveCSS("color", successColor);
  await expect(page.getByPlaceholder("링크 제목")).toHaveValue("");
  await expect(info.getByTestId("toast-time-remaining")).toHaveCSS("height", "3px");
  await info.getByRole("button", { name: "닫기" }).click();
  await expect(info).toHaveCount(0);
  await expect(page.getByPlaceholder("링크 제목")).toBeVisible();
});

test("error interrupts an action, keyboard opens the pile, closing restores focus and action", async ({
  page,
}) => {
  await setUp(page);
  await page.clock.setFixedTime(new Date());
  await failRefresh(page);
  const failure = card(page, ERROR);
  const previous = card(page, COPY);
  const closeFailure = failure.getByRole("button", { name: "닫기" });
  const closePrevious = previous.getByRole("button", { name: "닫기" });
  await expect(page.getByTestId("toast-card")).toHaveCount(2, { timeout: 1500 });
  await expect(failure.getByText("잠시 후 다시 시도해주세요.")).toBeVisible();
  await expect(
    page.locator('[aria-live="assertive"]').getByText(/^새로고침에 실패했어요\./),
  ).toHaveCount(1);
  await expect(closePrevious).toHaveCount(0);
  const showAll = failure.getByRole("button", { name: "알림 2개 모두 보기" });
  await expect(showAll).toBeAttached({ timeout: 1500 });
  await page.keyboard.press("Shift");
  await showAll.focus();
  await expect(closePrevious).toHaveCount(0);
  await showAll.press("Enter");
  await expect(closeFailure).toBeFocused();
  await expect(closePrevious).toBeVisible();
  await closeFailure.press("Enter");
  await expect(failure).toHaveCount(0);
  await expect(closePrevious).toBeFocused();
  await expect(previous.getByRole("button", { name: "이동" })).toBeVisible();
});

test("hover pauses progress and moving the mouse away resumes it", async ({ page }) => {
  test.skip(!isWideProject(), "마우스 동작은 웹 와이드에서 확인한다.");
  await setUp(page, { nextId: 0 });
  await copyLink(page);
  const toast = card(page, COPY);
  const bar = toast.getByTestId("toast-time-remaining");
  await toast.hover();
  const value = await bar.evaluate((node) => getComputedStyle(node).transform);
  await page.clock.install();
  await page.clock.runFor(3500);
  await expect(bar).toHaveCSS("transform", value);
  await page.mouse.move(10, 10);
  await page.clock.runFor(3500);
  await expect(toast).toHaveCount(0);
});

test("keyboard focus keeps the copy action available past its deadline", async ({ page }) => {
  await setUp(page);
  await copyLink(page);
  const toast = card(page, COPY);
  const action = toast.getByRole("button", { name: "이동" });
  await page.keyboard.press("Shift");
  await action.focus();
  await expect(action).toBeFocused();
  await page.clock.install();
  await page.clock.runFor(6500);
  await expect(action).toBeVisible();
  await action.press("Enter");
  await expect(toast).toHaveCount(0);
  await expect(page).toHaveURL(isWideProject() ? /[?&]linkId=2/ : /\/links\/2/);
});

test("touch holds the timer, returns from a small drag, and dismisses on a side or downward drag", async ({
  page,
}) => {
  test.skip(isWideProject(), "터치 밀기는 터치가 설정된 웹 모바일에서 확인한다.");
  await setUp(page);
  const session = await page.context().newCDPSession(page);
  const gesture = async (dx: number, dy: number, holdMs = 0) => {
    const bounds = (await card(page, COPY).boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + 9;
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    if (holdMs) {
      await page.clock.runFor(holdMs);
      await expect(card(page, COPY)).toBeVisible();
    }
    for (const fraction of [0.35, 0.7, 1]) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + dx * fraction, y: y + dy * fraction }],
      });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };

  await copyLink(page);
  await page.clock.install();
  await page.clock.runFor(250);
  await gesture(25, 0, 6500);
  await page.clock.runFor(250);
  await expect(card(page, COPY)).toBeVisible();
  await gesture(140, 0);
  await page.clock.runFor(250);
  await expect(card(page, COPY)).toHaveCount(0);
  await copyLink(page);
  await page.clock.runFor(250);
  await gesture(0, 55);
  await page.clock.runFor(250);
  await expect(card(page, COPY)).toHaveCount(0);
});
