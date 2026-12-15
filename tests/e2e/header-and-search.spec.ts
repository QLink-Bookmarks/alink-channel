import { expect, test } from "@playwright/test";

import { cssOf, isWideProject } from "./support/helpers";
import { GOOD_FAVICON, makeDetail, makeLink, mockApi } from "./support/mock-api";

// #5 header icon buttons, search results without the due label, list favicons only.
// #58: the web result line, recent searches and the placeholders stay as before.

test.describe("header icon buttons", () => {
  test("transparent at rest, a soft rounded square on hover, the unread count unchanged", async ({
    page,
  }) => {
    await mockApi(page, {
      handlers: {
        "GET /api/notifications/unread": (route) =>
          route.fulfill({
            contentType: "application/json",
            body: JSON.stringify({ success: true, data: { unreadCount: 3 }, error: null }),
          }),
      },
    });
    await page.goto("/home");
    const names = isWideProject() ? ["알림", "설정"] : ["검색", "알림"];
    for (const name of names) {
      const button = page.getByRole("button", { name, exact: true });
      await expect(button).toBeVisible();
      await expect
        .poll(() => cssOf(button, "background-color"), { message: name })
        .toBe("rgba(0, 0, 0, 0)");
      if (isWideProject()) {
        await button.hover();
        await expect
          .poll(() => cssOf(button, "background-color"), { message: name })
          .not.toBe("rgba(0, 0, 0, 0)");
        expect(parseFloat(await cssOf(button, "border-top-left-radius"))).toBe(12);
        await page.mouse.move(0, 0);
      }
    }
    await expect(page.getByLabel("안 읽은 알림 3개")).toBeVisible();
  });

  test("mobile back button is transparent too", async ({ page }) => {
    test.skip(isWideProject(), "mobile header");
    const link = makeLink({ id: 1 });
    await mockApi(page, { links: [link], details: { 1: makeDetail(link) } });
    await page.goto("/links/1");
    const back = page.getByRole("button", { name: "뒤로" });
    await expect(back).toBeVisible();
    expect(await cssOf(back, "background-color")).toBe("rgba(0, 0, 0, 0)");
  });
});

test.describe("search results and shortcuts", () => {
  test("link results show the stored favicon and no due date label", async ({ page }) => {
    test.skip(!isWideProject(), "the search dialog opens from the wide top bar");
    const withFavicon = makeLink({
      id: 1,
      url: "https://www.notion.so/team/onboarding",
      title: "온보딩 문서",
      thumbnailUrl: null,
      faviconUrl: GOOD_FAVICON,
      todoCounts: { open: 1, dueSoon: 1, overdue: 0, completed: 0 },
    });
    const withImage = makeLink({ id: 2, url: "https://velog.io/@a/b", title: "온보딩 회고" });
    await mockApi(page, { links: [withFavicon, withImage] });
    await page.goto("/links");
    await expect(page.getByTestId("link-card").filter({ visible: true })).toHaveCount(2);
    await page.getByText("⌘/Ctrl + K").first().click();
    const input = page.getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…");
    await input.fill("온보딩");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("온보딩 문서")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "검색어 지우기" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "닫기" })).toHaveCount(1);
    await expect(dialog.getByText(/마감/)).toHaveCount(0);
    const images = dialog.locator("img");
    await expect(images.first()).toBeVisible();
    const sources = await images.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("src")),
    );
    expect(sources).toContain(GOOD_FAVICON);
    expect(sources.some((src) => src?.includes("google.com"))).toBe(false);
  });

  test("shortcut tiles use the stored favicon", async ({ page }) => {
    test.skip(!isWideProject(), "shortcut tiles are on the wide home");
    const shortcut = makeLink({
      id: 1,
      url: "https://www.notion.so/team",
      title: "노션 팀",
      thumbnailUrl: null,
      faviconUrl: GOOD_FAVICON,
      isFavorite: true,
    });
    await mockApi(page, { links: [shortcut], details: { 1: makeDetail(shortcut) } });
    await page.goto("/home");
    const tileImage = page.locator(`img[src="${GOOD_FAVICON}"]`);
    await expect(tileImage.first()).toBeVisible();
  });
});

test("검색의 X는 입력만 지우고 포커스를 돌려준다", async ({ page }) => {
  const wide = isWideProject();
  const link = makeLink({ id: 1, title: "기본 링크" });
  await mockApi(page, { links: [link] });
  await page.goto(wide ? "/home" : "/links");
  const input = page.getByPlaceholder(
    wide ? "웹 검색 또는 내 링크 검색…" : "링크 · 요약 · 태그 검색…",
  );
  const clear = page.getByRole("button", { name: "검색어 지우기" });
  await expect(input).toBeVisible();
  await expect(clear).toHaveCount(0);
  const field = input.locator("..");
  const homeSize = await field.boundingBox();
  expect(homeSize?.height).toBe(wide ? 48 : 44);
  expect(await cssOf(input, "font-size")).toBe("12px");
  const linkScope = page.getByText("⊕ 내 링크", { exact: true });
  const submit = page.getByRole("button", { name: "검색", exact: true });
  if (wide) {
    await linkScope.click();
    await input.focus();
    await page.keyboard.press("Tab");
    await expect(submit).toBeFocused();
  }

  await input.fill("없는 검색어".repeat(30));
  const withText = await field.boundingBox();
  expect(withText?.width).toBe(homeSize?.width);
  expect(withText?.height).toBe(homeSize?.height);
  await expect(clear).toBeVisible();
  const inputBox = (await input.boundingBox())!;
  const clearBox = (await clear.boundingBox())!;
  expect(clearBox.width).toBe(44);
  expect(clearBox.height).toBe(44);
  expect(clearBox.x - (inputBox.x + inputBox.width)).toBe(8);
  if (wide) {
    const submitBox = (await submit.boundingBox())!;
    expect(submitBox.x - (clearBox.x + clearBox.width)).toBe(8);
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(submit).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Space");
    await expect(linkScope.locator("..")).toHaveAttribute("aria-checked", "true");
  } else {
    await clear.tap({ position: { x: 22, y: 1 } });
    await expect(page.getByText("기본 링크")).toBeVisible();
  }
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(clear).toHaveCount(0);
  await page.keyboard.insertText("자료");
  await expect(input).toHaveValue("자료");
  if (wide) {
    await submit.click();
    await expect(page.getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…")).toHaveValue("자료");
  }
});

test("한글 조합 중인 첫 글자도 X로 지우고 다음 입력을 시작할 수 있다", async ({
  page,
  context,
}) => {
  await mockApi(page, { links: [makeLink({ id: 1 })] });
  await page.goto("/home");
  const input = page.getByPlaceholder(
    isWideProject() ? "웹 검색 또는 내 링크 검색…" : "링크 · 요약 · 태그 검색…",
  );
  const clear = page.getByRole("button", { name: "검색어 지우기" });
  await input.click();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "한", selectionStart: 1, selectionEnd: 1 });
  await expect(input).toHaveValue("한");
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(clear).toHaveCount(0);
  await cdp.send("Input.imeSetComposition", { text: "글", selectionStart: 1, selectionEnd: 1 });
  await cdp.send("Input.insertText", { text: "글" });
  await expect(input).toHaveValue("글");
});

for (const picker of ["새 폴더", "프로필 수정"]) {
  test(`${picker}에서 검색어를 지우면 전체 이모지가 돌아온다`, async ({ page }) => {
    test.skip(isWideProject());
    await mockApi(page);
    if (picker === "새 폴더") {
      await page.goto("/folders");
      await page.getByRole("button", { name: "내 폴더에 폴더 추가" }).click();
    } else {
      await page.goto("/settings");
      await page.getByRole("main").getByText("테스터", { exact: true }).click();
    }
    const input = page.getByPlaceholder("이모지 검색 (예: 웃음, smile)");
    const clear = page.getByRole("button", { name: "검색어 지우기" });
    await expect(input).toBeVisible();
    await expect(clear).toHaveCount(0);
    await expect(page.getByText("😀", { exact: true })).toBeVisible();
    await input.fill("찾을 수 없는 이모지");
    await expect(page.getByText("검색 결과가 없어요")).toBeVisible();
    await expect(clear).toBeVisible();
    await clear.tap();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(page.getByText("😀", { exact: true })).toBeVisible();
  });
}

test.describe("search regressions (#58)", () => {
  test("the placeholders are unchanged", async ({ page }) => {
    await mockApi(page, { links: [makeLink({ id: 1 })] });
    if (isWideProject()) {
      await page.goto("/links");
      await expect(page.getByTestId("link-card").filter({ visible: true })).toHaveCount(1);
      await page.getByText("⌘/Ctrl + K").first().click();
      await expect(page.getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…")).toBeVisible();
    } else {
      await page.goto("/links");
      await expect(page.getByPlaceholder("링크 · 요약 · 태그 검색…")).toBeVisible();
    }
  });

  test("the web result line and recent searches are as before; a response without the #58 fields shows no context or line", async ({
    page,
  }) => {
    test.skip(!isWideProject(), "the search dialog opens from the wide top bar");
    const first = makeLink({ id: 1, url: "https://velog.io/@a/onboarding", title: "온보딩 문서" });
    const second = makeLink({ id: 2, url: "https://velog.io/@a/retro", title: "온보딩 회고" });
    await mockApi(page, {
      links: [first, second],
      details: { 1: makeDetail(first), 2: makeDetail(second) },
    });
    await page.goto("/links");
    await expect(page.getByTestId("link-card").filter({ visible: true })).toHaveCount(2);
    // No recent searches yet.
    await page.getByText("⌘/Ctrl + K").first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("최신 검색어가 없어요")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // The wide home search bar opens the dialog with links and the web.
    await page.goto("/home");
    const homeSearch = page.getByPlaceholder("웹 검색 또는 내 링크 검색…");
    await homeSearch.fill("온보딩");
    await homeSearch.press("Enter");
    await expect(page.getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…")).toHaveValue("온보딩");
    await expect(dialog.getByTestId("search-link-result")).toHaveCount(2);
    // The list response has no matchedFields or contentSnippet (server before #167).
    await expect(dialog.getByTestId("search-link-snippet")).toHaveCount(0);
    await expect(dialog.getByTestId("search-link-group-divider")).toHaveCount(0);
    await expect(dialog.getByText("🌐 웹")).toBeVisible();
    await expect(dialog.getByText('Google에서 "온보딩" 검색')).toBeVisible();
    await expect(dialog.getByText("google.com", { exact: true })).toBeVisible();

    await dialog.getByTestId("search-link-result").filter({ hasText: "온보딩 문서" }).click();
    await expect(page.getByTestId("link-detail")).toContainText("온보딩 문서");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("link-detail")).toHaveCount(0);

    await page.getByText("⌘/Ctrl + K").first().click();
    await expect(dialog.getByText("최근 검색어")).toBeVisible();
    await dialog.getByText("온보딩", { exact: true }).click();
    await expect(page.getByPlaceholder("링크 · 요약 · 태그 · 폴더 검색…")).toHaveValue("온보딩");
    await expect(dialog.getByTestId("search-link-result")).toHaveCount(2);
  });
});
