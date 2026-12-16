import { type Page, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { envelope, makeDetail, makeLink, mockApi } from "./support/mock-api";

const id = 701;
const longUrl = `https://example.com/watch?source=${"abcdefghij".repeat(23)}&end=1`;
const placeholder = "AI 정리하면 AI가 정리해준 요약이 들어가요";
const fields = (page: Page) => page.getByTestId("link-edit-fields");
const save = (page: Page) => page.getByRole("button", { name: "저장", exact: true });
const toast = (page: Page, message: string) => page.getByTestId("toast-card").getByText(message);

async function openEdit(page: Page) {
  await page.getByTestId("link-detail-edit").click();
  const surface = isWideProject()
    ? page.getByRole("dialog", { name: "링크 수정" })
    : page.getByRole("slider", { name: "Bottom Sheet" });
  await expect(surface).toBeVisible();
  await expect(page.getByText("링크 수정", { exact: true })).toBeVisible();
  await expect(fields(page)).toBeVisible();
}

async function setup(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "#error-toast { pointer-events: none !important; }";
      document.head.append(style);
    });
  });
  const folders = ["공부", "새 폴더"].map((name, index) => ({
    id: index + 1,
    name,
    ownerId: 1,
    emoji: null,
    isPublic: true,
    isShared: false,
    shareCounts: 0,
    linkCounts: index === 0 ? 1 : 0,
  }));
  const link = makeLink({
    id,
    title: "수정할 영상",
    folderId: 1,
    folderName: "공부",
    url: longUrl,
    isVideo: true,
    faviconUrl: "https://example.com/favicon.ico",
    status: "F",
  });
  const detail = makeDetail(link, { summary: null, memo: "원래 메모", sourceType: "QR" });
  const api = await mockApi(page, { folders, links: [link], details: { [id]: detail } });
  await page.goto(`/links/${id}`);
  await openEdit(page);
  return { api, detail };
}

test("shows the creation fields in order, wraps the URL and summary, and focuses the opener on close", async ({
  page,
}) => {
  await setup(page);
  const surface = fields(page);
  const url = surface.getByRole("textbox", { name: "URL" });
  const summary = surface.getByRole("textbox", { name: "한 줄 요약" });
  await expect(url).toHaveValue(longUrl);
  await expect(summary).toHaveAttribute("placeholder", placeholder);
  await expect(surface.getByRole("button", { name: "폴더, 공부" })).toBeVisible();
  await expect(surface.getByRole("textbox")).toHaveCount(3);
  await expect(surface.getByRole("textbox").nth(1)).toHaveAccessibleName("제목");
  await expect(surface.getByText("공개 설정")).toBeVisible();
  await expect(surface.getByRole("button", { name: /QR|취소/ })).toHaveCount(0);
  const fits = (node: HTMLElement) =>
    node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1;
  await expect.poll(() => url.evaluate(fits)).toBe(true);
  await expect(save(page)).toBeInViewport();
  if (!isWideProject()) expect((await save(page).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Escape");
  await expect(surface).toHaveCount(0);
  await expect(page.getByTestId("link-detail-edit")).toBeFocused();

  await openEdit(page);
  await summary.fill("줄바꿈되는 요약 문장입니다. ".repeat(16));
  await expect.poll(() => summary.evaluate(fits)).toBe(true);
  await expect(summary).toHaveCSS("resize", "none");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "저장하지 않은 변경사항이 있어요" })).toBeVisible();
  await page.getByRole("button", { name: "저장 안 함" }).click();
  await expect(surface).toHaveCount(0);
});

test("validates the title and retries a failed full replacement with every preserved field", async ({
  page,
}) => {
  const { api, detail } = await setup(page);
  let fail = true;
  const writes: unknown[] = [];
  await page.route(`**/api/links/${id}`, (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    writes.push(route.request().postDataJSON());
    return fail ? route.fulfill({ status: 500, json: { success: false } }) : route.fallback();
  });
  const title = fields(page).getByRole("textbox", { name: "제목" });
  await title.fill("   ");
  await save(page).click();
  await expect(toast(page, "제목을 입력해주세요.")).toBeVisible();
  expect(writes).toHaveLength(0);

  await title.fill("빠르게 고친 영상 제");
  const input = await page.context().newCDPSession(page);
  await input.send("Input.imeSetComposition", { text: "모", selectionStart: 1, selectionEnd: 1 });
  await input.send("Input.insertText", { text: "목" });
  await save(page).click();
  await expect(toast(page, "수정에 실패했어요.")).toBeVisible();
  await expect(fields(page)).toBeVisible();
  fail = false;
  await save(page).click();
  await expect(toast(page, "수정했어요.")).toBeVisible();
  await expect(page.getByTestId("link-detail-title")).toHaveText("빠르게 고친 영상 제목");
  expect(writes).toHaveLength(2);
  expect(writes[1]).toEqual({
    title: "빠르게 고친 영상 제목",
    url: detail.url,
    folderId: 1,
    summary: null,
    tags: detail.tags,
    memo: detail.memo,
    thumbnailUrl: detail.thumbnailUrl,
    faviconUrl: detail.faviconUrl,
    isVideo: true,
    sourceType: "QR",
  });
  expect(api.details[id].status).toBe("F");
  expect(
    api.requests.some((request) => request.method === "PUT" && request.path === "/api/links/ai"),
  ).toBe(false);
});

test("saves edited URL, summary and folder, then retries only the failed privacy change", async ({
  page,
}) => {
  const { api } = await setup(page);
  const updatedUrl = "https://example.com/edited?end=1";
  let privacyAttempts = 0;
  await page.route(`**/api/links/${id}/privacy`, (route) => {
    if (++privacyAttempts === 1) return route.fulfill({ status: 503, json: { success: false } });
    api.details[id].isPublic = route.request().postDataJSON().isPublic;
    return route.fulfill({ json: envelope({ isPublic: api.details[id].isPublic }) });
  });
  await fields(page).getByRole("textbox", { name: "URL" }).fill(updatedUrl);
  await fields(page).getByRole("textbox", { name: "한 줄 요약" }).fill("직접 쓴 요약");
  await fields(page).getByRole("button", { name: "폴더, 공부" }).click();
  await page.getByRole("radio", { name: "새 폴더", exact: true }).click();
  await expect(fields(page).getByRole("button", { name: "폴더, 새 폴더" })).toBeVisible();
  await fields(page).getByRole("radio", { name: "전체 공개" }).click();
  await save(page).click();
  await expect(toast(page, "공개 설정을 저장하지 못했어요.")).toBeVisible();
  await expect(fields(page).getByRole("radio", { name: "전체 공개" })).toBeChecked();
  await save(page).click();
  await expect(toast(page, "수정했어요.")).toBeVisible();
  expect(api.details[id]).toMatchObject({
    url: updatedUrl,
    summary: "직접 쓴 요약",
    folderId: 2,
    isPublic: true,
  });
  expect(
    api.requests.filter(
      (request) => request.method === "PUT" && request.path === `/api/links/${id}`,
    ),
  ).toHaveLength(1);
  expect(privacyAttempts).toBe(2);
});
