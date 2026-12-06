import { type Locator, type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { buildDetailFixtures } from "./support/link-detail-fixtures";
import { envelope, mockApi } from "./support/mock-api";

function tabs(page: Page) {
  return page.getByRole("navigation", { name: "하단 내비게이션" });
}

function toast(page: Page) {
  return page.getByTestId("toast-card");
}

async function expectPosition(card: Locator, width: number, bottom: number) {
  await expect(card).toBeVisible();
  await expect
    .poll(async () => {
      const box = await card.boundingBox();
      const viewport = card.page().viewportSize();
      if (!box || !viewport) return null;

      return {
        width: Math.round(box.width),
        center: Math.round(box.x + box.width / 2),
        bottom: Math.round(viewport.height - box.y - box.height),
      };
    })
    .toEqual({ width, center: Math.round(card.page().viewportSize()!.width / 2), bottom });
}

async function offsetFromTop(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return Math.round(locator.page().viewportSize()!.height - box!.y);
}

for (const width of [390, 768, 769, 1280]) {
  test(`anchors to the window at ${width}px and leaves the new-link control clear`, async ({
    page,
  }) => {
    test.skip(isWideProject() !== width > 768, "해당 너비의 웹 프로젝트에서 실행한다.");
    await page.setViewportSize({ width, height: 844 });
    await mockApi(page, buildDetailFixtures());
    await page.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, "readText", {
        value: () => Promise.reject(new Error("clipboard denied")),
      });
    });
    await page.goto("/home");

    const newLink = isWideProject()
      ? page.getByText("새 링크", { exact: true }).first()
      : page.getByLabel("새 링크");
    await newLink.click();
    const save = page.getByRole("button", { name: "저장", exact: true });
    await expect(save).toBeVisible();
    if (isWideProject()) {
      await expect(page.getByRole("dialog", { name: "새 링크 추가" })).toBeVisible();
      await expectPosition(toast(page), 360, 24);
      await expect(tabs(page)).toHaveCount(0);
    } else {
      const footer = page.getByTestId("sheet-footer");
      await expect
        .poll(async () => {
          const card = await toast(page).boundingBox();
          const box = await footer.boundingBox();
          return card && box ? Math.round(box.y - card.y - card.height) : null;
        })
        .toBe(12);
      await expectPosition(
        toast(page),
        Math.min(width - 32, 384),
        (await offsetFromTop(footer)) + 12,
      );
      await save.click();
      await expect(page.getByText("URL을 입력해주세요.", { exact: true })).toBeVisible();
      const closeSheet = page.getByRole("button", { name: "닫기", exact: true }).first();
      await closeSheet.click();
      await expect(save).toHaveCount(0);
      await expectPosition(
        toast(page),
        Math.min(width - 32, 384),
        (await offsetFromTop(tabs(page))) + 12,
      );
      await tabs(page).getByRole("button", { name: "폴더" }).click();
      await expect(page).toHaveURL(/\/folders$/);
      await expectPosition(
        toast(page),
        Math.min(width - 32, 384),
        (await offsetFromTop(tabs(page))) + 12,
      );
    }
  });
}

test("follows a reported mobile keyboard while keeping the focused input clear", async ({
  page,
}) => {
  test.skip(isWideProject(), "웹 모바일 visualViewport로 확인한다.");
  await page.clock.setFixedTime(new Date());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockApi(page, buildDetailFixtures());
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, "readText", {
      value: () => Promise.reject(new Error("clipboard denied")),
    });
  });
  await page.goto("/home");
  await page.getByLabel("새 링크").click();
  const footer = page.getByTestId("sheet-footer");
  await expect(footer).toBeInViewport({ ratio: 1 });
  const startingOffset = (await offsetFromTop(footer)) + 12;
  await expectPosition(toast(page), 358, startingOffset);
  const field = page.getByRole("textbox", { name: "URL", exact: true });
  await field.focus();
  const keyboardTop = await field.evaluate((input) => {
    const viewport = window.visualViewport!;
    const top = Math.round(input.getBoundingClientRect().bottom + 40);
    Object.defineProperty(viewport, "height", {
      configurable: true,
      value: top - 20,
    });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 20 });
    viewport.dispatchEvent(new Event("resize"));
    return top;
  });

  const fieldTop = (await field.boundingBox())!.y;
  expect(fieldTop).toBeLessThan(keyboardTop);
  await expectPosition(toast(page), 358, Math.round(844 - fieldTop + 12));
  await expect(field).toBeFocused();
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { value: window.innerHeight });
    Object.defineProperty(viewport, "offsetTop", { value: 0 });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expectPosition(toast(page), 358, (await offsetFromTop(footer)) + 12);
});

test("lower save and tab controls still work while collapsing the expanded stack", async ({
  page,
}) => {
  test.skip(isWideProject(), "하단 저장 버튼이 있는 웹 모바일 시트에서 실행한다.");
  await page.clock.setFixedTime(new Date());
  await mockApi(page, {
    ...buildDetailFixtures(),
    handlers: {
      "POST /api/links": (route) =>
        route.fulfill({ status: 400, json: { ...envelope(null), success: false } }),
    },
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, "readText", {
      value: () => Promise.reject(new Error("clipboard denied")),
    });
  });
  await page.goto("/home");
  await page.getByLabel("새 링크").click();
  await page.getByRole("textbox", { name: "URL", exact: true }).fill("https://example.com");
  await page.getByRole("textbox", { name: "제목", exact: true }).fill("위치 검증");
  await page.getByRole("button", { name: "AI 정리", exact: true }).click();

  const front = toast(page).filter({ hasText: "AI 제공자가 필요해요" });
  await front.tap();
  await expect(toast(page).getByRole("button", { name: "닫기" })).toHaveCount(2);
  const saveRequest = page.waitForRequest(
    (request) => request.method() === "POST" && new URL(request.url()).pathname === "/api/links",
  );
  await page.getByRole("button", { name: "저장", exact: true }).tap();
  expect((await saveRequest).postDataJSON()).toMatchObject({
    title: "위치 검증",
    url: "https://example.com",
  });
  await expect(toast(page).getByRole("button", { name: "닫기" })).toHaveCount(1);

  await page.getByRole("button", { name: "닫기", exact: true }).first().click();
  await page.getByRole("button", { name: "저장 안 함", exact: true }).click();
  await expect(page.getByTestId("sheet-footer")).toHaveCount(0);
  await front.tap();
  await expect(toast(page).getByRole("button", { name: "닫기" })).toHaveCount(2);
  await tabs(page).getByRole("button", { name: "폴더" }).tap();
  await expect(page).toHaveURL(/\/folders$/);
  await expect(toast(page).getByRole("button", { name: "닫기" })).toHaveCount(1);
});
