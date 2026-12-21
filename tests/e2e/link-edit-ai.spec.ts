import { type Page, expect, test } from "@playwright/test";

import type { AiProviderWithModels } from "../../features/ai/types";
import type { AiFailure, LinkStatus } from "../../features/links/types";
import { isWideProject } from "./support/helpers";
import { envelope, makeDetail, makeLink, mockApi } from "./support/mock-api";

const id = 701;
const warning = "최근 정리 실패했던 모델이 선택됐어요";
const providers: AiProviderWithModels[] = [
  {
    providerId: 1,
    providerType: "OPENAI",
    models: [{ id: 11, model: "gpt-5-mini", priority: 1, userProviderId: 101 }],
  },
  {
    providerId: 2,
    providerType: "CLAUDE",
    models: [
      { id: 22, model: "claude-haiku", priority: 2, userProviderId: 202 },
      { id: 21, model: "claude-sonnet", priority: 1, userProviderId: 202 },
    ],
  },
];

const fields = (page: Page) => page.getByTestId("link-edit-fields");
const footer = (page: Page) => page.getByTestId("link-edit-bottom-bar");
const title = (page: Page) => fields(page).getByRole("textbox", { name: "제목" });
const save = (page: Page) => footer(page).getByRole("button", { name: /^저장/ });
const organize = (page: Page) => footer(page).getByRole("button", { name: /AI 정리$/ });
const providerTrigger = (page: Page) => footer(page).getByRole("button", { name: /^AI 제공자,/ });
const toast = (page: Page) => page.getByTestId("toast-card");

async function openEdit(page: Page) {
  await page.getByTestId("link-detail-edit").click();
  await expect(fields(page)).toBeVisible();
  await expect(footer(page)).toBeVisible();
}

async function selectProvider(page: Page, name: string) {
  await providerTrigger(page).click();
  await page.getByRole("button", { name: `${name} 선택` }).click();
  await expect(providerTrigger(page)).toHaveAccessibleName(`AI 제공자, ${name}`);
}

async function setup(
  page: Page,
  {
    status = "F",
    aiFailure = { reason: "SOURCE_UNREADABLE", providerId: 2 },
    hasRegisteredProvider = true,
  }: { status?: LinkStatus; aiFailure?: AiFailure | null; hasRegisteredProvider?: boolean } = {},
) {
  const link = makeLink({
    id,
    title: "제주 산책 코스",
    status,
    isVideo: true,
    thumbnailUrl: "https://example.com/jeju.png",
    faviconUrl: "https://example.com/icon.png",
  });
  const detail = makeDetail(link, { aiFailure, memo: "원래 메모", summary: null });
  const api = await mockApi(page, {
    links: [link],
    details: { [id]: detail },
    handlers: {
      "GET /api/users/me/settings": (route) =>
        route.fulfill({
          json: envelope({
            display: { theme: "dark", accent: "pink" },
            behavior: { allowsReminderNotification: false },
            ai: { defaultProvider: { id: 2, type: "CLAUDE" }, defaultModel: null },
            providers: [],
          }),
        }),
      "GET /api/ai/providers/models": (route) => {
        const isMine = new URL(route.request().url()).searchParams.get("isMine") === "true";
        const data = isMine
          ? hasRegisteredProvider
            ? providers
            : []
          : providers.map((provider) => ({
              ...provider,
              models: provider.models.map((model) => ({ ...model, userProviderId: null })),
            }));
        return route.fulfill({ json: envelope(data) });
      },
    },
  });
  await page.goto(`/links/${id}`);
  await openEdit(page);
  return { api, detail };
}

test("displays the failure in the form, defaults to settings and announces provider warning changes", async ({
  page,
}) => {
  await setup(page);
  const failure = fields(page).getByText(
    "AI 정리에 실패했어요. 원본 페이지를 열 수 없었어요. URL을 확인해주세요.",
  );
  const notice = footer(page).getByText(warning);
  await expect(failure).toBeVisible();
  await expect(fields(page).getByRole("textbox", { name: "한 줄 요약" })).toHaveValue("");
  await expect(providerTrigger(page)).toHaveAccessibleName("AI 제공자, Claude");
  await expect(footer(page).getByRole("switch", { name: "액션 자동 추가" })).not.toBeChecked();
  await expect(notice).toBeVisible();
  await expect(failure).toHaveCSS("color", "rgb(248, 114, 114)");
  await expect(notice).toHaveCSS(
    "color",
    await failure.evaluate((element) => getComputedStyle(element).color),
  );
  expect((await failure.boundingBox())?.y).toBeLessThan(
    (await fields(page).getByRole("textbox", { name: "URL" }).boundingBox())!.y,
  );
  expect((await notice.boundingBox())?.y).toBeGreaterThan((await organize(page).boundingBox())!.y);
  if (!isWideProject()) {
    for (const control of [providerTrigger(page), save(page), organize(page)]) {
      expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  }

  const announcement = page.getByRole("status").filter({ hasText: /최근 정리 실패했던 모델/ });
  await expect(announcement).toHaveCount(0);
  await selectProvider(page, "OpenAI");
  await expect(notice).toHaveCount(0);
  await expect(announcement).toHaveText("최근 정리 실패했던 모델 안내가 사라졌어요.");
  await selectProvider(page, "Claude");
  await expect(notice).toBeVisible();
  await expect(announcement).toHaveText(warning);
});

test("uses separate daily limit, model unavailable, legacy and unknown reason copies", async ({
  page,
}) => {
  const { api } = await setup(page, { aiFailure: null });
  const cases = [
    [null, "다시 시도해주세요."],
    ["APP_DAILY_LIMIT", "오늘 쓸 수 있는 AI 정리 횟수를 다 썼어요."],
    ["APP_MODEL_UNAVAILABLE", "AI 연결 설정에 문제가 발생했어요."],
    ["ADDED_LATER", "알 수 없는 문제로 AI 정리를 실패했어요."],
  ] as const;
  for (const [reason, copy] of cases) {
    if (reason !== null) {
      api.details[id].aiFailure = { reason, providerId: null };
      await page.reload();
      await openEdit(page);
    }
    await expect(
      fields(page).getByText(`AI 정리에 실패했어요. ${copy}`, { exact: reason === null }),
    ).toBeVisible();
    await expect(footer(page).getByText(warning)).toHaveCount(0);
  }
});

test("orders updates and AI, blocks duplicate presses, and shows generating on the detail", async ({
  page,
}) => {
  const { api, detail } = await setup(page);
  const writes = () =>
    api.requests.filter(({ method, path }) => method === "PUT" && path.startsWith("/api/links/"));
  let releaseSave!: () => void;
  let releaseAi!: () => void;
  const holdSave = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  const holdAi = new Promise<void>((resolve) => {
    releaseAi = resolve;
  });
  await page.route(`**/api/links/${id}`, async (route) => {
    if (route.request().method() === "PUT") await holdSave;
    await route.fallback();
  });
  await page.route("**/api/links/ai", async (route) => {
    await holdAi;
    await route.fallback();
  });

  await footer(page).getByRole("switch", { name: "액션 자동 추가" }).click();
  await title(page).fill("고친 제목");
  const saveRequest = page.waitForRequest(
    (request) => request.method() === "PUT" && request.url().endsWith(`/api/links/${id}`),
  );
  await organize(page).evaluate((element: HTMLElement) => {
    element.click();
    element.click();
  });
  await saveRequest;
  await expect(save(page)).toBeDisabled();
  await expect(organize(page)).toBeDisabled();
  await expect(footer(page).getByLabel("AI 정리 요청 중")).toBeVisible();
  expect(writes()).toHaveLength(0);
  const aiRequest = page.waitForRequest(
    (request) => request.method() === "PUT" && request.url().endsWith("/api/links/ai"),
  );
  releaseSave();
  await aiRequest;
  expect(api.details[id].title).toBe("고친 제목");
  expect(writes().map(({ path }) => path)).toEqual([`/api/links/${id}`]);
  await expect(save(page)).toBeDisabled();
  await expect(organize(page)).toBeDisabled();
  releaseAi();

  await expect(fields(page)).toHaveCount(0);
  await expect(page.getByTestId("link-detail-status")).toHaveText("AI 생성 중...");
  expect(writes().map(({ path }) => path)).toEqual([`/api/links/${id}`, "/api/links/ai"]);
  expect(writes()[1].body).toEqual({
    id,
    folderId: null,
    url: detail.url,
    title: "고친 제목",
    userProviderId: 202,
    modelId: 21,
    generateAction: true,
    thumbnailUrl: detail.thumbnailUrl,
    faviconUrl: detail.faviconUrl,
    isVideo: true,
  });
  await openEdit(page);
  await expect(fields(page).getByText(/^AI 정리에 실패했어요/)).toHaveCount(0);
  await expect(organize(page)).toBeDisabled();
  await expect(save(page)).toBeEnabled();
  await title(page).fill("정리 중 편집한 제목");
  await save(page).click();
  await expect(toast(page).getByText("수정했어요.")).toBeVisible();
  expect(api.details[id].title).toBe("정리 중 편집한 제목");
  expect(writes().filter(({ path }) => path === "/api/links/ai")).toHaveLength(1);
});

test("keeps the edit open on a save failure, then closes with only the AI error when the request fails", async ({
  page,
}) => {
  const { api } = await setup(page);
  let failSave = true;
  let aiRequests = 0;
  await page.route(`**/api/links/${id}`, (route) =>
    failSave && route.request().method() === "PUT"
      ? route.fulfill({ status: 503, json: { success: false } })
      : route.fallback(),
  );
  await page.route("**/api/links/ai", (route) => {
    aiRequests++;
    return route.fulfill({ status: 503, json: { success: false } });
  });
  await title(page).fill("   ");
  await organize(page).click();
  await expect(toast(page).getByText("제목을 입력해주세요.")).toBeVisible();
  expect(api.requests.some(({ method }) => method === "PUT")).toBe(false);
  expect(aiRequests).toBe(0);

  await title(page).fill("저장되는 제목");
  await organize(page).click();
  await expect(toast(page).getByText("수정에 실패했어요.")).toBeVisible();
  await expect(fields(page)).toBeVisible();
  expect(aiRequests).toBe(0);
  failSave = false;
  await organize(page).click();
  await expect(fields(page)).toHaveCount(0);
  const aiToast = toast(page).filter({ hasText: "AI 정리를 요청하지 못했어요." });
  await expect(aiToast).toHaveText("AI 정리를 요청하지 못했어요.잠시 후 다시 시도해주세요.");
  await expect(page.getByTestId("link-detail-title")).toHaveText("저장되는 제목");
  expect(api.details[id].status).toBe("F");
  expect(aiRequests).toBe(1);
});

test("does not write anything when there is no registered provider", async ({ page }) => {
  const { api } = await setup(page, { hasRegisteredProvider: false });
  await expect(providerTrigger(page)).toHaveAccessibleName("AI 제공자, Claude");
  await title(page).fill("아직 저장하지 않은 제목");
  await organize(page).click();
  await expect(toast(page).getByText("AI 제공자가 필요해요")).toBeVisible();
  await expect(toast(page).getByText("사용할 AI 제공자를 먼저 선택해주세요.")).toBeVisible();
  await expect(fields(page)).toBeVisible();
  expect(api.requests.filter(({ method }) => method === "PUT")).toHaveLength(0);
  expect(api.details[id].title).toBe("제주 산책 코스");
});

for (const status of ["A", "C"] as const) {
  test(`offers AI without failure notices for link status ${status}`, async ({ page }) => {
    await setup(page, { status });
    await expect(fields(page).getByText(/^AI 정리에 실패했어요/)).toHaveCount(0);
    await expect(footer(page).getByText(warning)).toHaveCount(0);
    await expect(organize(page)).toBeEnabled();
  });
}
