import { expect, test } from "@playwright/test";

import { textContrast } from "./support/color";

const extensionTitle = "제9조 (크롬 익스텐션 「링크 메이트」)";
const articleNumbers = Array.from({ length: 11 }, (_, index) => `제${index + 1}조`);

test("guests can read the extension privacy article after opening and reloading the policy", async ({
  page,
  isMobile,
}) => {
  await page.goto("/privacy");

  const title = page.getByText(extensionTitle, { exact: true });
  const article = title.locator("..");
  const articleTitles = page.getByText(/^제\d+조 \(/);

  for (const navigation of ["direct", "reload"]) {
    if (navigation === "reload") await page.reload();

    await expect(page).toHaveURL("/privacy");
    await expect(title).toBeVisible();
    await expect(articleTitles).toHaveCount(articleNumbers.length);
    expect((await articleTitles.allTextContents()).map((text) => text.split(" ")[0])).toEqual(
      articleNumbers,
    );

    for (const disclosure of [
      /현재 페이지.*URL과 제목/,
      /입력한 검색어만 에이링크 서버로 전송/,
      /저장 링크 목록과 비교해 기기 안에서 확인/,
      /익스텐션은 웹\(archivelink\.app\)에서 로그인한 세션을 함께 사용/,
      /크롬 동기화 저장소에 보관/,
      /계정 정보는 지워집니다/,
      /에이링크 서버\(api\.archivelink\.app\)에만 정보를 보냅니다/,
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
  await page.addInitScript(() => {
    sessionStorage.setItem("qlink-settings", JSON.stringify({ display: { theme: "dark" } }));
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
