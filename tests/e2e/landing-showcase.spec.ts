import { type Locator, type Page, expect, test } from "@playwright/test";

import { boxOf } from "./support/helpers";
import { mockApi } from "./support/mock-api";

const TITLE = "Archive, Ask, Action";
const SCENES = [
  [
    "Archive",
    "흩어지는 링크, 어디서든 간단하게 에이링크로 아카이브",
    "rgb(233, 236, 243)",
    "rgb(174, 184, 212)",
  ],
  [
    "Ask",
    "잊고 있던 링크, 기억나는 키워드로 간편하게 검색",
    "rgb(238, 230, 251)",
    "rgb(196, 169, 238)",
  ],
  ["Action", "액션과 알림을 더해 저장을 넘어 행동으로", "rgb(252, 239, 222)", "rgb(242, 200, 137)"],
] as const;
const MEDIA = /\/showcase\/.*\.(webm|mp4)(?:\?|$)/;
const STILLS = /\/showcase\/.*\.png(?:\?|$)/;

function getShowcase(page: Page) {
  const section = page.getByRole("region", { name: TITLE });
  return {
    section,
    picker: section.getByRole("tablist"),
    tab: (name: string) => section.getByRole("tab", { name }),
    platform: (name: string) => section.getByRole("radio", { name, exact: true }),
    frame: (type: string) =>
      section.getByTestId(`showcase-frame-${type}`).filter({ visible: true }),
    progress: section.getByTestId("showcase-progress"),
    features: page.locator("#landing-features"),
  };
}

async function openShowcase(page: Page) {
  await mockApi(page, { seedSession: false });
  await page.goto("/");
  const showcase = getShowcase(page);
  await showcase.picker.scrollIntoViewIfNeeded();
  return showcase;
}

async function readProgress(progress: Locator) {
  return progress.evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a);
}

async function expectStill(frame: Locator) {
  await expect
    .poll(() => frame.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
}

async function expectActionExtensionCrop(crop: Locator) {
  await expect(crop.locator("..")).toHaveCSS("overflow", "hidden");
  const visibleRegion = await crop.evaluate((node) => {
    const source = node.getBoundingClientRect();
    const viewport = node.parentElement!.getBoundingClientRect();
    const scaleX = 1280 / source.width;
    const scaleY = 800 / source.height;
    return [
      (viewport.left - source.left) * scaleX,
      (viewport.top - source.top) * scaleY,
      viewport.width * scaleX,
      viewport.height * scaleY,
    ].map(Math.round);
  });
  expect(visibleRegion).toEqual([828, 432, 452, 352]);
}

async function isPaused(video: Locator) {
  return video.evaluate((node: HTMLVideoElement) => node.paused);
}

async function offsetTop(locator: Locator) {
  return locator.evaluate((node: HTMLElement) => node.offsetTop);
}

async function expectExposedActionPanel(desktop: Locator, phone: Locator, width: number) {
  await expectStill(desktop);
  const crop = desktop.getByTestId("showcase-crop");
  await expectActionExtensionCrop(crop);
  const frame = await boxOf(desktop);
  const foreground = await boxOf(phone);
  const exposedLeft = foreground.x + foreground.width;
  const exposedRight = Math.min(frame.x + frame.width, width);
  const source = await boxOf(crop);
  const actionPanelCenter = source.x + (1050 / 1280) * source.width;
  expect(actionPanelCenter).toBeGreaterThan(exposedLeft);
  expect(actionPanelCenter).toBeLessThan(exposedRight);
  return { exposedLeft, exposedRight, source };
}

test.describe("showcase layout and selection", () => {
  test.beforeEach(async ({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

  test("keeps one wide row open without moving the list or screens", async ({ page, isMobile }) => {
    test.skip(isMobile);
    const { section, picker, tab, frame, platform, features } = await openShowcase(page);
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(TITLE);

    for (const width of [1280, 1101]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(picker).toHaveAttribute("aria-orientation", "vertical");
      await tab("Archive").click();
      const initialScroll = await offsetTop(section);
      const phone = await boxOf(frame("phone"));
      const desktop = await boxOf(frame("bleed"));
      const stageOffset = await offsetTop(section.getByRole("tabpanel"));
      const phoneOffset = await offsetTop(frame("phone"));
      const desktopOffset = await offsetTop(frame("bleed"));
      const pickerSize = (await boxOf(picker)).height;
      const featuresOffset = await offsetTop(features);
      expect(phone.x).toBeLessThan(desktop.x);
      expect(desktop.width - (phone.x + phone.width - desktop.x)).toBeGreaterThan(180);
      expect((await boxOf(picker)).x).toBeLessThan(phone.x);
      const selector = await boxOf(section.getByRole("radiogroup"));
      expect(selector.x + selector.width).toBeLessThanOrEqual(desktop.x);

      for (const [title, description, background, circle] of SCENES) {
        await tab(title).click();
        await expect(picker.getByRole("tab", { selected: true })).toHaveText(new RegExp(title));
        await expect(tab(title)).toHaveAccessibleDescription(description);
        await expect(picker.getByText(description)).toBeVisible();
        await expect(section).toHaveCSS("background-color", background);
        await expect(section.locator(":scope > div:first-child > div > div").first()).toHaveCSS(
          "background-color",
          circle,
        );
        expect(await offsetTop(section)).toBe(initialScroll);
        expect((await boxOf(picker)).height).toBe(pickerSize);
        expect((await boxOf(frame("phone"))).x).toBe(phone.x);
        expect((await boxOf(frame("bleed"))).x).toBe(desktop.x);
        expect(await offsetTop(section.getByRole("tabpanel"))).toBe(stageOffset);
        expect(await offsetTop(frame("phone"))).toBe(phoneOffset);
        expect(await offsetTop(frame("bleed"))).toBe(desktopOffset);
        expect(await offsetTop(features)).toBe(featuresOffset);
        const copy = picker.getByText(description);
        const box = await boxOf(copy);
        const row = await boxOf(tab(title));
        expect(box.y + box.height).toBeLessThan(row.y + row.height);
      }
      await tab("Action").click();
      await expect(tab("Action")).toHaveAttribute("aria-selected", "true");
      const actionFrame = frame("bleed");
      const { exposedLeft, exposedRight } = await expectExposedActionPanel(
        actionFrame,
        frame("phone"),
        width,
      );
      const cropWindow = await boxOf(actionFrame.getByTestId("showcase-crop").locator(".."));
      expect(cropWindow.x).toBeLessThanOrEqual(exposedLeft);
      expect(cropWindow.x + cropWindow.width).toBeGreaterThanOrEqual(exposedRight);
    }

    await tab("Archive").click();
    await expect(platform("익스텐션")).toBeChecked();
    await platform("웹").hover();
    await expect(platform("웹").getByText("웹", { exact: true })).toBeVisible();
    const phoneImage = await frame("phone").locator("img").elementHandle();
    await platform("웹").click();
    await expect(frame("bleed")).toHaveAccessibleName(/웹앱의 새 링크 추가 창/);
    expect(await phoneImage?.evaluate((node) => node.isConnected)).toBe(true);
    await tab("Ask").click();
    await expect(frame("bleed")).toHaveAccessibleName(/웹앱 검색/);
    await platform("익스텐션").click();
    await expect(frame("bleed")).toHaveAccessibleName(/익스텐션 검색/);
    await page.reload();
    await expect(tab("Archive")).toHaveAttribute("aria-selected", "true");
    await expect(platform("익스텐션")).toBeChecked();
  });

  test("puts the chip row above the full-width desktop and phone stage from 769px through 1100px", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile);
    await page.setViewportSize({ width: 1280, height: 800 });
    const { section, picker, tab, frame, platform, features } = await openShowcase(page);
    const desktop = frame("bleed");
    const phone = frame("phone");
    const stage = section.getByRole("tabpanel");
    await tab("Action").click();
    const wide = await expectExposedActionPanel(desktop, phone, 1280);
    const widePhone = await boxOf(phone);

    for (const width of [769, 1000, 1100]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(picker).toHaveAttribute("aria-orientation", "horizontal");
      await expect(section.getByRole("radio")).toHaveCount(2);
      await expect(platform("익스텐션")).toBeChecked();
      await expect(frame("desktop")).toHaveCount(0);
      const featuresOffset = await offsetTop(features);
      const stageOffset = await offsetTop(stage);
      const chips = await Promise.all(SCENES.map(([title]) => boxOf(tab(title))));
      expect(chips[0].y).toBe(chips[1].y);
      expect(chips[1].y).toBe(chips[2].y);
      expect(chips[0].x + chips[0].width).toBeLessThan(chips[1].x);
      expect(chips[1].x + chips[1].width).toBeLessThan(chips[2].x);

      for (const [title, description] of SCENES) {
        await tab(title).click();
        await expect(tab(title)).toHaveAccessibleDescription(description);
        await expect(picker.getByText(description)).toBeHidden();
        const visibleDescription = section
          .getByText(description, { exact: true })
          .filter({ visible: true });
        const copy = await boxOf(visibleDescription);
        const row = await boxOf(picker);
        const stageBox = await boxOf(stage);
        expect(copy.y).toBeGreaterThan(row.y + row.height);
        expect(stageBox.y).toBeGreaterThan(copy.y + copy.height);
        expect(stageBox.width).toBe(width - stageBox.x * 2);
        expect(await offsetTop(stage)).toBe(stageOffset);
        expect(await offsetTop(features)).toBe(featuresOffset);

        const desktopBox = await boxOf(desktop);
        const phoneBox = await boxOf(phone);
        const selector = await boxOf(section.getByRole("radiogroup"));
        expect(phoneBox.x).toBe(stageBox.x);
        expect(phoneBox.width).toBe(widePhone.width);
        expect(phoneBox.height).toBe(widePhone.height);
        expect(selector.x + selector.width).toBeLessThanOrEqual(desktopBox.x);
        expect(desktopBox.x + desktopBox.width).toBe(width);
        expect(phoneBox.x + phoneBox.width).toBeGreaterThan(desktopBox.x);
      }

      const stacked = await expectExposedActionPanel(desktop, phone, width);
      expect(stacked.source.width).toBeCloseTo(wide.source.width, 1);
      expect(stacked.exposedRight - stacked.exposedLeft).toBeGreaterThan(
        (wide.exposedRight - wide.exposedLeft) * 0.8,
      );
      const backControlLeft = 852;
      const extensionLabelRight = 1137;
      const sourceScale = stacked.source.width / 1280;
      expect(stacked.source.x + backControlLeft * sourceScale).toBeGreaterThan(stacked.exposedLeft);
      expect(stacked.source.x + extensionLabelRight * sourceScale).toBeLessThan(
        stacked.exposedRight,
      );
      await platform("웹").click();
      await expect(desktop).toHaveAccessibleName(/웹앱 상세/);
      await expect(phone).toHaveAccessibleName(/iPhone 상세/);
      await platform("익스텐션").click();
    }
  });

  test("fits the mobile browser and inset at 390px and 768px and preserves the choice", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile);
    const { section, picker, tab, frame, platform, features } = await openShowcase(page);
    await expect(platform("모바일")).toBeChecked();
    await expect(section.getByRole("img")).toHaveCount(1);
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      const featuresOffset = await offsetTop(features);
      await platform("모바일").tap();
      const heights = await Promise.all(
        ["Archive", "Ask", "Action"].map(async (name) => (await boxOf(tab(name))).y),
      );
      expect(new Set(heights).size).toBe(1);
      await expect(picker).toHaveAttribute("aria-orientation", "horizontal");
      for (const name of ["웹", "익스텐션"]) {
        for (const control of [platform(name), tab("Action")]) {
          const bounds = await boxOf(control);
          expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
          await control.tap();
        }
        await expect(platform(name)).toBeChecked();
        await expect(section.getByRole("img")).toHaveCount(1);
        await expectStill(frame("desktop"));
        const inset = section.getByTestId("showcase-inset");
        await expectStill(inset);
        const top = await boxOf(frame("desktop"));
        const bottom = await boxOf(inset);
        expect(top.width).toBeLessThanOrEqual(350);
        expect(top.x).toBeGreaterThanOrEqual(0);
        expect(top.x + top.width).toBeLessThanOrEqual(width);
        expect(bottom).toMatchObject({ x: top.x, width: top.width });
        expect(bottom.y).toBeGreaterThan(top.y + top.height);
        expect(bottom.y + bottom.height).toBeLessThan(
          (await boxOf(section)).y + (await boxOf(section)).height,
        );
        const windowBar = frame("desktop").getByTestId("showcase-window-bar");
        expect(
          await windowBar
            .locator(":scope > div")
            .evaluateAll((nodes) =>
              nodes.slice(0, 3).map((node) => getComputedStyle(node).backgroundColor),
            ),
        ).toEqual(["rgb(255, 95, 87)", "rgb(254, 188, 46)", "rgb(40, 200, 64)"]);
        if (name === "익스텐션") {
          await expect(frame("desktop")).toHaveAccessibleName(/익스텐션에서 액션 제목/);
          await expect(frame("desktop").locator("img")).toHaveAttribute("src", /action-1-reminder/);
          await expectActionExtensionCrop(frame("desktop").getByTestId("showcase-crop"));
          await expectActionExtensionCrop(inset.getByTestId("showcase-crop"));
        }
        await tab("Ask").tap();
        await expect(platform(name)).toBeChecked();
      }
      expect(
        await page
          .locator("#landing-scroll")
          .evaluate((node) => node.scrollWidth === node.clientWidth),
      ).toBe(true);
      expect(await offsetTop(features)).toBe(featuresOffset);
    }
    await page.reload();
    await expect(tab("Archive")).toHaveAttribute("aria-selected", "true");
    await expect(platform("모바일")).toBeChecked();
  });
});

for (const format of ["webm", "mp4"]) {
  test(`plays the cropped Action extension ${format} at 390px and 768px`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile);
    if (format === "mp4") {
      await page.route(/action-4-action-flow.*\.webm(?:\?|$)/, (route) => route.abort());
    }
    const { frame, platform, tab } = await openShowcase(page);
    await tab("Action").tap();
    await platform("익스텐션").tap();

    const desktop = frame("desktop");
    const crop = desktop.getByTestId("showcase-crop");
    const clip = crop.locator("video");
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await desktop.scrollIntoViewIfNeeded();
      await expect(clip).toHaveCSS("opacity", "1");
      await expectActionExtensionCrop(crop);
      await expect
        .poll(() => clip.evaluate((node: HTMLVideoElement) => node.currentSrc))
        .toMatch(new RegExp(`action-4-action-flow(?:\\.[a-f0-9]+)?\\.${format}(?:\\?|$)`));
    }
  });
}

test("cycles every six seconds and freezes the fill during hover, scroll or a hidden tab", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    document.addEventListener("test-toggle-visibility", () => {
      hidden = !hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  });
  await page.clock.install();
  const { picker, tab, progress } = await openShowcase(page);
  await page.clock.runFor(2000);
  expect(await readProgress(progress)).toBeGreaterThan(0.2);

  async function expectFrozen() {
    await page.clock.runFor(100);
    const before = await readProgress(progress);
    await page.clock.runFor(7000);
    expect(await readProgress(progress)).toBe(before);
    await expect(tab("Archive")).toHaveAttribute("aria-selected", "true");
  }

  await picker.hover();
  await expectFrozen();
  await page.mouse.move(0, 0);
  await page.locator("#landing-scroll").evaluate((node) => (node.scrollTop = node.scrollHeight));
  await expect(picker).not.toBeInViewport();
  await expectFrozen();
  await picker.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.dispatchEvent(new Event("test-toggle-visibility")));
  await expectFrozen();
  await page.evaluate(() => document.dispatchEvent(new Event("test-toggle-visibility")));
  await page.clock.runFor(4300);
  await expect(tab("Ask")).toHaveAttribute("aria-selected", "true");
  await page.clock.runFor(6000);
  await expect(tab("Action")).toHaveAttribute("aria-selected", "true");
  await page.clock.runFor(6000);
  await expect(tab("Archive")).toHaveAttribute("aria-selected", "true");

  await tab("Ask").click();
  await page.mouse.move(0, 0);
  await page.clock.runFor(7000);
  await expect(tab("Ask")).toHaveAttribute("aria-selected", "true");
  await expect(progress).toHaveCount(0);
});

test("keeps arrow navigation aligned with the picker across the responsive breakpoint", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  const { picker, tab, progress } = await openShowcase(page);
  await page.getByRole("link", { name: "웹으로 시작하기" }).first().focus();
  await page.keyboard.press("Tab");
  await expect(tab("Archive")).toBeFocused();
  await expect(progress).toHaveCount(0);

  for (const width of [769, 1000, 1100, 1101, 1280]) {
    const vertical = width >= 1101;
    await page.setViewportSize({ width, height: 800 });
    await expect(picker).toHaveAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
    await page.keyboard.press("Home");
    await expect(tab("Archive")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(tab(vertical ? "Ask" : "Archive")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(tab("Archive")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tab("Ask")).toBeFocused();
    await expect(tab("Ask")).toHaveAttribute("aria-selected", "true");
    await expect(tab("Ask")).toHaveAccessibleDescription(SCENES[1][1]);
    await page.keyboard.press("ArrowLeft");
    await expect(tab("Archive")).toBeFocused();
  }
});

test("provides keyboard focus, arrow selection and frame playback", async ({ page, isMobile }) => {
  test.skip(isMobile);
  const { tab, platform, progress, frame } = await openShowcase(page);
  await page.getByRole("link", { name: "웹으로 시작하기" }).first().focus();
  await page.keyboard.press("Tab");
  await expect(tab("Archive")).toBeFocused();
  await expect(tab("Archive")).toHaveCSS("outline-width", "2px");
  await expect(progress).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(tab("Ask")).toBeFocused();
  await expect(tab("Ask")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(tab("Action")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(tab("Archive")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(platform("익스텐션")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(platform("웹")).toBeFocused();
  await expect(platform("웹")).toBeChecked();
  await page.keyboard.press("Tab");
  const desktop = frame("bleed");
  const video = desktop.locator("video");
  await desktop.evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest" }));
  await expect(desktop).toBeInViewport({ ratio: 0.55 });
  await expect(desktop).toBeFocused();
  await expect.poll(() => isPaused(video)).toBe(false);
  await page.keyboard.press("Enter");
  await expect.poll(() => isPaused(video)).toBe(true);
  await page.keyboard.press("Space");
  await expect.poll(() => isPaused(video)).toBe(false);
  await page.keyboard.press("Tab");
  await expect(frame("phone")).toBeFocused();
});

test("plays only visible frames, toggles playback on press and resets a replaced clip", async ({
  page,
  isMobile,
}) => {
  const { tab, frame, features, progress } = await openShowcase(page);
  const phone = frame("phone");
  await phone.scrollIntoViewIfNeeded();
  const clip = phone.locator("video");
  await expect.poll(() => isPaused(clip)).toBe(false);
  expect(
    await clip.evaluate((node: HTMLVideoElement) => node.muted && node.loop && node.playsInline),
  ).toBe(true);
  await features.scrollIntoViewIfNeeded();
  await expect.poll(() => isPaused(clip)).toBe(true);
  await phone.scrollIntoViewIfNeeded();
  await expect.poll(() => isPaused(clip)).toBe(false);
  await (isMobile ? phone.tap() : phone.click());
  await expect.poll(() => isPaused(clip)).toBe(true);
  await expect(progress).toHaveCount(0);
  const pausedTime = await clip.evaluate((node: HTMLVideoElement) => node.currentTime);
  await (isMobile ? phone.tap() : phone.click());
  await expect
    .poll(() => clip.evaluate((node: HTMLVideoElement) => node.currentTime))
    .toBeGreaterThan(pausedTime);
  await tab("Ask").click();
  await expectStill(phone);
  await phone.scrollIntoViewIfNeeded();
  await expect
    .poll(() => clip.evaluate((node: HTMLVideoElement) => node.currentSrc))
    .toMatch(/ask-3-search-flow/);
  await expect.poll(() => isPaused(clip)).toBe(false);
});

test("keeps the same still through loading and video failure and preserves an empty frame", async ({
  page,
}) => {
  let failClips!: () => void;
  const delay = new Promise<void>((resolve) => {
    failClips = resolve;
  });
  await page.route(MEDIA, async (route) => {
    await delay;
    await route.abort();
  });
  const { frame } = await openShowcase(page);
  const phone = frame("phone");
  await phone.scrollIntoViewIfNeeded();
  await expectStill(phone);
  await expect(phone.locator("video")).toHaveCSS("opacity", "0");
  failClips();
  await expect(phone.locator("video")).toHaveCount(0);
  await expectStill(phone);
  await page.route(STILLS, (route) => route.abort());
  const height = (await boxOf(phone)).height;
  await page.reload();
  await expect(phone.locator("img")).toHaveCount(0);
  expect((await boxOf(phone)).height).toBe(height);
});

test("honors reduced motion without downloading clips", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const clips: string[] = [];
  page.on("request", (request) => {
    if (MEDIA.test(new URL(request.url()).pathname)) clips.push(request.url());
  });
  await page.clock.install();
  const { section, frame, tab, progress } = await openShowcase(page);
  await frame("phone").scrollIntoViewIfNeeded();
  await page.clock.runFor(7000);
  await expectStill(frame("phone"));
  await expect(tab("Archive")).toHaveAttribute("aria-selected", "true");
  await expect(progress).toHaveCount(0);
  await expect(section.locator("video")).toHaveCount(0);
  expect(clips).toEqual([]);
});

test("stops rotation on a platform choice and tries MP4 when WebM fails", async ({ page }) => {
  await page.route(/\/showcase\/.*\.webm(?:\?|$)/, (route) => route.abort());
  const { frame, platform, progress } = await openShowcase(page);
  await expect(progress).toHaveCount(1);
  await platform("웹").click();
  await expect(progress).toHaveCount(0);
  await expect(platform("웹")).toBeChecked();
  const desktop = frame("bleed").or(frame("desktop"));
  const clip = desktop.locator("video");
  await desktop.scrollIntoViewIfNeeded();
  await expect.poll(() => isPaused(clip)).toBe(false);
  await expect
    .poll(() => clip.evaluate((node: HTMLVideoElement) => node.currentSrc))
    .toMatch(/\.mp4(?:\?|$)/);
});
