import { expect, test } from "@playwright/test";

import { textContrast } from "./support/color";
import { mockApi, settingsHandler } from "./support/mock-api";

const extensionTitle = "제9조 (크롬 익스텐션 「링크 메이트」)";
const articleNumbers = Array.from({ length: 11 }, (_, index) => `제${index + 1}조`);

test("the policy discloses saved-link views and how revisions are announced", async ({ page }) => {
  await page.goto("/privacy");

  const collection = page
    .getByText("제1조 (수집하는 개인정보 항목)", { exact: true })
    .locator("..");
  const use = page.getByText("제2조 (개인정보의 이용 목적)", { exact: true }).locator("..");
  const revisions = page.getByText("제11조 (본 방침의 변경)", { exact: true }).locator("..");

  const collectionItem = collection.getByText("2.", { exact: true }).locator("..");
  await expect(
    collectionItem.getByText(
      "이용자가 저장한 콘텐츠 — 저장한 링크(URL), QR 데이터, 메모 및 태그, 저장한 링크를 열어 본 기록(열람 시각)",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(collection.getByText(/^\d+\.$/)).toHaveCount(4);

  const useItem = use.getByText("2.", { exact: true }).locator("..");
  await expect(
    useItem.getByText(
      "이용자가 저장한 링크·콘텐츠의 AI 자동 요약·분류 및 태그 생성, 열람 기록을 바탕으로 한 자주 찾는 링크·잊고 있던 링크 안내",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(use.getByText(/^\d+\.$/)).toHaveCount(5);

  await expect(
    revisions.getByText(
      "본 방침은 법령이나 서비스 내용의 변경에 따라 개정될 수 있으며, 개정 시 앱 또는 웹의 공지를 통해 안내됩니다.",
      { exact: true },
    ),
  ).toBeVisible();
});

test("guests can read the extension privacy article after opening and reloading the policy", async ({
  page,
  isMobile,
}) => {
  await page.goto("/privacy");

  const title = page.getByText(extensionTitle, { exact: true });
  const article = title.locator("..");
  const articleTitles = page.getByText(/^제\d+조 \(/);
  const processors = page
    .getByText("제3조 (개인정보 처리의 위탁 및 국외 이전)", { exact: true })
    .locator("..");

  for (const navigation of ["direct", "reload"]) {
    if (navigation === "reload") await page.reload();

    await expect(page).toHaveURL("/privacy");
    await expect(title).toBeVisible();
    await expect(articleTitles).toHaveCount(articleNumbers.length);
    expect((await articleTitles.allTextContents()).map((text) => text.split(" ")[0])).toEqual(
      articleNumbers,
    );

    await expect(processors.getByText("Google LLC", { exact: true })).toBeVisible();
    await expect(processors.getByText("OpenAI, L.L.C.", { exact: true })).toBeVisible();
    const anthropic = processors.getByText("Anthropic, PBC", { exact: true });
    await expect(anthropic).toBeVisible();
    const anthropicRow = anthropic.locator("../..");
    await expect(anthropicRow.getByText("미국", { exact: true })).toBeVisible();
    await expect(anthropicRow.getByText("콘텐츠 AI 요약·분류", { exact: true })).toBeVisible();

    for (const disclosure of [
      /현재 페이지.*URL과 제목/,
      /입력한 검색어만 아카링키 서버로 전송/,
      /저장 링크 목록과 비교해 기기 안에서 확인/,
      /익스텐션은 웹\(archivelink\.app\)에서 로그인한 세션을 함께 사용/,
      /크롬 동기화 저장소에 보관/,
      /계정 정보는 지워집니다/,
      /아카링키 서버\(api\.archivelink\.app\)에만 정보를 보냅니다/,
      /제한적 사용\(Limited Use\) 요건을 따릅니다/,
    ]) {
      const text = article.getByText(disclosure);
      await expect(text).toBeVisible();
      if (isMobile) {
        await text.scrollIntoViewIfNeeded();
        await expect(text).toBeInViewport({ ratio: 1 });
      }
    }

    if (isMobile) {
      expect(await article.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
    }
  }
});

test("the extension article title, numbering and body are readable in dark mode", async ({
  page,
}) => {
  await mockApi(page, {
    handlers: { "GET /api/users/me/settings": settingsHandler("dark", "gray") },
  });
  await page.goto("/privacy");

  const title = page.getByText(extensionTitle, { exact: true });
  const article = title.locator("..");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  for (const text of [
    title,
    article.getByText("1.", { exact: true }),
    article.getByText(/제한적 사용\(Limited Use\) 요건을 따릅니다/),
  ]) {
    await expect(text).toBeVisible();
    expect(await textContrast(text)).toBeGreaterThanOrEqual(4.5);
  }
});
