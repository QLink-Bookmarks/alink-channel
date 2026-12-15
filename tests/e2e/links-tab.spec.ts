import { type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { makeLink, mockApi } from "./support/mock-api";
import { mockContentSearch } from "./support/mock-content-search";

const TABS = ["홈", "링크", "폴더", "액션", "설정"];
const SEARCH = "링크 · 요약 · 태그 검색…";
const savedLink = makeLink({ id: 1, title: "링크 탭 테스트 자료" });

function tab(page: Page, name: string) {
  return page.getByRole("navigation", { name: "하단 내비게이션" }).getByRole("button", {
    name,
    exact: true,
  });
}

function addLink(page: Page) {
  return page.getByRole("button", { name: "새 링크", exact: true });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        const style = document.createElement("style");
        style.textContent = "#error-toast { pointer-events: none !important; }";
        document.head.append(style);
      },
      { once: true },
    );
  });
});

test.describe("mobile links tab", () => {
  test.skip(() => isWideProject(), "mobile bottom tabs");

  test("opens the full link list from the second tab and supports direct entry", async ({
    page,
  }) => {
    await mockApi(page, { links: [savedLink] });
    await page.goto("/home");
    const tabs = page.getByRole("navigation", { name: "하단 내비게이션" });
    await expect(tabs.getByRole("button")).toHaveText(TABS);
    await tab(page, "링크").click();
    await expect(page).toHaveURL("/links");
    await expect(tab(page, "링크")).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "뒤로", exact: true })).toHaveCount(0);
    await expect(page.getByPlaceholder(SEARCH)).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "폴더" })).toBeVisible();
    await expect(page.getByTestId("link-card-title")).toHaveText([savedLink.title]);
    await page.getByRole("button", { name: /정렬·필터 열기/ }).click();
    await expect(page.getByRole("radio", { name: "저장일, 내림차순" })).toBeChecked();
    await expect(page.getByRole("switch", { name: "바로가기만 보기" })).toBeVisible();

    await page.goto("/links");
    await expect(page.getByTestId("link-card-title")).toHaveText([savedLink.title]);
    await expect(page).toHaveURL("/links");
    await expect(tab(page, "링크")).toHaveAttribute("aria-current", "page");
  });

  test("shows loading, then an error with retry, then the empty account state", async ({
    page,
  }) => {
    let releaseRequest!: () => void;
    const pendingRequest = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    let fail = true;
    await mockApi(page, {
      links: [],
      handlers: {
        "GET /api/links": async (route) => {
          await pendingRequest;
          return fail
            ? route.fulfill({ status: 500, json: { success: false } })
            : route.fulfill({
                json: { success: true, data: { contents: [], hasNext: false, isEmpty: true } },
              });
        },
      },
    });
    await page.goto("/links");
    await expect(page.getByTestId("link-card-skeleton").first()).toBeVisible();
    releaseRequest();
    await expect(page.getByText("링크를 불러오지 못했어요", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    fail = false;
    await page.getByRole("button", { name: "다시 시도" }).click();
    await expect(page.getByText("아직 저장한 링크가 없어요")).toBeVisible();
    await expect(page.getByText("브라우저 북마크 가져오기")).toBeVisible();
  });

  test("the mobile search icon focuses links search once per press", async ({ page }) => {
    const state = await mockApi(page, {
      links: [savedLink, makeLink({ id: 2, title: "다른 자료" })],
    });
    await mockContentSearch(page, () => state);
    await page.goto("/home");
    const searchButton = page.getByRole("button", { name: "검색", exact: true });
    const searchInput = page.getByPlaceholder(SEARCH);
    await searchButton.click();
    await expect(page).toHaveURL("/links");
    await expect(searchInput).toBeFocused();
    await page.keyboard.insertText("테스트");
    await expect(page.getByTestId("link-card-title")).toHaveText([savedLink.title]);

    await tab(page, "홈").click();
    await tab(page, "링크").click();
    await expect(searchInput).toBeVisible();
    await expect(searchInput).not.toBeFocused();
    await searchButton.click();
    await expect(searchInput).toBeFocused();
  });

  for (const path of ["/home", "/links"]) {
    test(`opens the add sheet on ${path}, keeps the draft and saves it to links`, async ({
      page,
    }) => {
      await mockApi(page, { links: [savedLink] });
      await page.goto(path);
      await addLink(page).click();
      await expect(page.getByRole("heading", { name: "새 링크 추가" })).toBeVisible();
      const title = "새로 저장한 탭 테스트 링크";
      await page
        .getByRole("textbox", { name: "URL", exact: true })
        .fill("https://example.com/new-links-tab");
      const titleInput = page.getByRole("textbox", { name: "제목", exact: true });
      await titleInput.fill(title);
      await expect(page).toHaveURL(path);
      await expect(titleInput).toHaveValue(title);
      await page.getByRole("button", { name: "저장", exact: true }).click();
      await expect(page).toHaveURL(/\/links\/2$/);
      await tab(page, "링크").click();
      await expect(page.getByTestId("link-card-title").filter({ hasText: title })).toBeVisible();
    });
  }

  for (const path of ["/todos", "/folders/1"]) {
    test(`opens the same add sheet on ${path}`, async ({ page }) => {
      await mockApi(page, { links: [savedLink] });
      await page.goto(path);
      await addLink(page).click();
      await expect(page.getByRole("heading", { name: "새 링크 추가" })).toBeVisible();
      await expect(page).toHaveURL(path);
    });
  }
});

test("wide sidebar link entry and top bar search still open saved links", async ({ page }) => {
  test.skip(!isWideProject(), "wide sidebar and top bar");
  const state = await mockApi(page, {
    links: [savedLink, makeLink({ id: 2, title: "다른 자료" })],
  });
  await mockContentSearch(page, () => state);
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  const primaryItems = page.getByRole("button", { name: /^(홈|링크|액션)$/ });
  await expect(primaryItems).toHaveText(["홈", "링크", "액션"]);
  await primaryItems.getByText("링크", { exact: true }).click();
  await expect(page).toHaveURL("/links");
  await expect(page.getByTestId("link-card")).toHaveCount(2);

  const search = page.getByRole("dialog").getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…");
  await page.getByText("⌘/Ctrl + K").first().click();
  await search.fill("테스트");
  await expect(page.getByRole("dialog").getByText(savedLink.title, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  await page.keyboard.press("Meta+k");
  await expect(search).toBeFocused();
  await search.fill("다른");
  await expect(page.getByRole("dialog").getByText("다른 자료", { exact: true })).toBeVisible();
});
