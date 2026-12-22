import { type CDPSession, type Locator, type Page, expect, test } from "@playwright/test";

import { boxOf, isWideProject } from "./support/helpers";
import { mockApi, settingsHandler } from "./support/mock-api";

const placeholder = "이모지 검색 (예: 웃음, smile)";
const screens = ["create", "edit", "profile"] as const;
const viewportSizes = [
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
];

async function openPicker(page: Page, screen: (typeof screens)[number], wide: boolean) {
  if (screen === "create") {
    await page.goto(wide ? "/home" : "/folders");
    await page.getByRole("button", { name: "내 폴더에 폴더 추가" }).click();
  } else if (screen === "edit") {
    await page.goto("/folders/1");
    await page.getByRole("button", { name: "폴더 수정", exact: true }).click();
    await expect(page.getByRole("radio", { name: "전체 공개" })).toBeEnabled();
  } else {
    await page.goto("/settings");
    await page.getByText("e2e", { exact: true }).last().click();
  }
  const field = page.getByRole("textbox", { name: placeholder });
  const area = field.locator("xpath=../following-sibling::*[1]");
  const cells = area.locator('[tabindex="0"]');
  await expect(field).toBeVisible();
  return { field, area, cells };
}

async function pickerDimensions(area: Locator) {
  return area.evaluate((node) => {
    const measure = ({ width, height }: DOMRect) => [Math.round(width), Math.round(height)];
    const dialog = node.closest('[role="dialog"]');
    const sheet = node.closest('[role="slider"]');
    const modal = dialog ?? sheet;
    if (!modal) throw new Error("Emoji picker overlay is missing");
    const frame = modal.getBoundingClientRect();
    return {
      modal: dialog
        ? measure(frame)
        : [Math.round(frame.width), Math.round(Math.min(frame.bottom, innerHeight) - frame.top)],
      area: measure(node.getBoundingClientRect()),
    };
  });
}

async function expectTextAboveBackground(cdp: CDPSession, field: Locator) {
  const { documents, strings } = await cdp.send("DOMSnapshot.captureSnapshot", {
    computedStyles: [],
    includePaintOrder: true,
  });
  const { nodes, layout } = documents[0];
  const { nodeName = [], parentIndex = [], attributes = [] } = nodes;
  const input = nodeName.findIndex(
    (name, index) =>
      strings[name] === "INPUT" &&
      attributes[index]?.some(
        (attribute, position) => position % 2 === 1 && strings[attribute] === placeholder,
      ),
  );
  const background = parentIndex.findIndex(
    (parent, index) => parent === parentIndex[input] && strings[nodeName[index]] === "DIV",
  );
  const paintOrder = (index: number) => layout.paintOrders![layout.nodeIndex.indexOf(index)];
  expect(paintOrder(input)).toBeGreaterThan(paintOrder(background));
  await expect(field).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
}

async function waitForOverlayLayout(page: Page) {
  await page.waitForTimeout(450);
}

for (const viewport of viewportSizes) {
  for (const screen of screens) {
    for (const theme of ["light", "dark"] as const) {
      test(`${viewport.width}px ${screen} ${theme} keeps the search text visible and overlay size fixed`, async ({
        page,
      }) => {
        const wide = viewport.width > 768;
        test.skip(wide !== isWideProject(), "Only run each viewport in its matching project");
        await page.setViewportSize(viewport);
        await mockApi(page, {
          handlers: { "GET /api/users/me/settings": settingsHandler(theme, "gray") },
        });
        const { field, area, cells } = await openPicker(page, screen, wide);
        await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/);
        await expect(cells).toHaveCount(150);
        if (wide && screen !== "profile") {
          const dialog = page.getByRole("dialog", {
            name: screen === "create" ? "새 폴더" : "폴더 수정",
          });
          await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeInViewport({
            ratio: 1,
          });
          await expect(dialog.getByRole("button", { name: "저장", exact: true })).toBeInViewport({
            ratio: 1,
          });
          await expect(area).toBeInViewport({ ratio: 1 });
        }
        await field.scrollIntoViewIfNeeded();
        const background = field.locator("xpath=../*[1]");
        const unfocusedBorder = await background.evaluate(
          (node) => getComputedStyle(node).borderColor,
        );
        await field.focus();
        await expect(background).not.toHaveCSS("border-color", unfocusedBorder);
        await waitForOverlayLayout(page);
        const initialSize = await pickerDimensions(area);
        expect(initialSize.modal[0]).toBe(wide ? 576 : viewport.width);
        expect(initialSize.area[1]).toBe(wide && screen === "profile" ? 452 : 222);
        const cdp = await page.context().newCDPSession(page);
        await expectTextAboveBackground(cdp, field);

        await field.pressSequentially("smile");
        await expect(field).toHaveValue("smile");
        await expect(cells).toHaveCount(26);
        await expectTextAboveBackground(cdp, field);
        await waitForOverlayLayout(page);
        expect(await pickerDimensions(area)).toEqual(initialSize);

        const clear = page.getByRole("button", { name: "검색어 지우기" });
        await clear.click();
        await expect(field).toBeFocused();
        await expect(field).toHaveValue("");
        for (const text of ["우", "웃", "웃음"]) {
          await cdp.send("Input.imeSetComposition", {
            text,
            selectionStart: text.length,
            selectionEnd: text.length,
          });
        }
        await expect(field).toHaveValue("웃음");
        await expectTextAboveBackground(cdp, field);
        await cdp.send("Input.insertText", { text: "웃음" });
        await expect(field).toHaveValue("웃음");
        await expect(cells).toHaveCount(11);
        await expectTextAboveBackground(cdp, field);
        await waitForOverlayLayout(page);
        expect(await pickerDimensions(area)).toEqual(initialSize);

        await field.fill("해파리");
        await expect(cells).toHaveCount(1);
        await waitForOverlayLayout(page);
        expect(await pickerDimensions(area)).toEqual(initialSize);
        const areaBox = await boxOf(area);
        const firstCell = await boxOf(cells.first());
        expect(firstCell.y - areaBox.y).toBeLessThan(16);

        await field.fill("zzzxq220");
        await expect(area.getByText("검색 결과가 없어요")).toBeVisible();
        await waitForOverlayLayout(page);
        expect(await pickerDimensions(area)).toEqual(initialSize);

        for (let attempt = 0; attempt < 2; attempt += 1) {
          await clear.click();
          await expect(field).toHaveValue("");
          await expect(field).toBeFocused();
          await expect(cells).toHaveCount(150);
          expect(await pickerDimensions(area)).toEqual(initialSize);
          await field.fill("zzzxq220");
          await expect(area.getByText("검색 결과가 없어요")).toBeVisible();
        }
      });
    }
  }
}

for (const screen of ["create", "edit"] as const) {
  test(`the ${screen} folder actions stay in place when the body scrolls`, async ({ page }) => {
    test.skip(!isWideProject(), "Wide folder dialog");
    await page.setViewportSize({ width: 1280, height: 650 });
    await mockApi(page);
    const { area, cells } = await openPicker(page, screen, true);
    const dialog = page.getByRole("dialog", {
      name: screen === "create" ? "새 폴더" : "폴더 수정",
    });
    const name = dialog.getByPlaceholder("예: 디자인 레퍼런스");
    const cancel = dialog.getByRole("button", { name: "취소", exact: true });
    const save = dialog.getByRole("button", { name: "저장", exact: true });
    await expect(cells).toHaveCount(150);
    await waitForOverlayLayout(page);
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await expect(save).toBeInViewport({ ratio: 1 });
    const initialName = await boxOf(name);
    const initialCancel = await boxOf(cancel);
    const initialSave = await boxOf(save);
    const initialSize = await pickerDimensions(area);

    await name.hover();
    await page.mouse.wheel(0, 600);
    await expect.poll(async () => (await boxOf(name)).y).toBeLessThan(initialName.y);
    await expect(area).toBeInViewport({ ratio: 1 });
    expect(await boxOf(cancel)).toEqual(initialCancel);
    expect(await boxOf(save)).toEqual(initialSave);
    expect(await pickerDimensions(area)).toEqual(initialSize);
    await cancel.click();
    await expect(dialog).toHaveCount(0);
  });
}

test("the emoji area holds its size while the emoji index loads", async ({ page }) => {
  test.skip(!isWideProject(), "Wide folder dialog");
  await mockApi(page);
  let releaseIndex!: () => void;
  const indexCanLoad = new Promise<void>((resolve) => {
    releaseIndex = resolve;
  });
  await page.route(
    (url) => /\/emojibase-data\/(?:ko|en)\/data(?:\.json)?\.bundle$/.test(url.pathname),
    async (route) => {
      await indexCanLoad;
      await route.continue();
    },
  );

  try {
    const { area, cells } = await openPicker(page, "create", true);
    const spinner = area.getByRole("progressbar");
    await expect(spinner).toBeVisible();
    await waitForOverlayLayout(page);
    await expect(spinner).toBeVisible();
    const loadingSize = await pickerDimensions(area);

    releaseIndex();
    await expect(spinner).toHaveCount(0);
    await expect(cells).toHaveCount(150);
    expect(await pickerDimensions(area)).toEqual(loadingSize);
  } finally {
    releaseIndex();
  }
});

test("the emoji area scrolls and loads more results without resizing", async ({ page }) => {
  test.skip(!isWideProject(), "Wide folder dialog");
  await mockApi(page);
  const { area, cells } = await openPicker(page, "create", true);
  await expect(cells).toHaveCount(150);
  await waitForOverlayLayout(page);
  const initialSize = await pickerDimensions(area);
  await area.evaluate((node) => {
    const scroll = node.firstElementChild!;
    scroll.scrollTop = scroll.scrollHeight;
  });
  await expect(cells).toHaveCount(300);
  expect(await pickerDimensions(area)).toEqual(initialSize);
});

test("reopening clears the query and toggling the selected emoji controls what is saved", async ({
  page,
}) => {
  test.skip(!isWideProject(), "Wide folder dialog");
  const data = await mockApi(page);
  const { field, area } = await openPicker(page, "create", true);
  await field.fill("해파리");
  await expect(area.getByText("🪼")).toBeVisible();
  await waitForOverlayLayout(page);
  const initialSize = await pickerDimensions(area);
  const dialog = page.getByRole("dialog", { name: "새 폴더" });
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "내 폴더에 폴더 추가" }).click();
  await expect(field).toHaveValue("");
  await waitForOverlayLayout(page);
  expect(await pickerDimensions(area)).toEqual(initialSize);

  for (const [name, keepSelected] of [
    ["해파리 폴더", true],
    ["이모지 해제 폴더", false],
  ] as const) {
    await dialog.getByPlaceholder("예: 디자인 레퍼런스").fill(name);
    await field.fill("해파리");
    const emoji = area.getByText("🪼");
    await emoji.click();
    if (!keepSelected) await emoji.click();
    await dialog.getByRole("button", { name: "저장", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(data.folders.find((folder) => folder.name === name)?.emoji).toBe(
      keepSelected ? "🪼" : null,
    );
    await expect(page.getByRole("button", { name: `${name}, 링크 0개` })).toBeVisible();
    if (keepSelected) await page.getByRole("button", { name: "내 폴더에 폴더 추가" }).click();
  }
});
