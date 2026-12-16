import { type Page, expect, test } from "@playwright/test";

import { boxOf, isWideProject } from "./support/helpers";
import { envelope, makeDetail, makeLink, mockApi } from "./support/mock-api";

const link = makeLink({ id: 140, title: "제주 산책" });
const otherLink = makeLink({ id: 141, title: "서울 산책" });
const deletePath = `/api/links/${link.id}`;
const dialogTitle = "링크를 삭제할까요?";
const dialogDescription = "삭제하면 이 링크를 다시 되돌릴 수 없습니다.";
const noVisibleShadow = /^(?:none|(?:rgba?\([^)]+\) 0px 0px 0px 0px(?:, )?)+)$/;

function linkCard(page: Page, title: string) {
  return page.getByTestId("link-card").filter({ hasText: title });
}

for (const surface of ["detail", "grid"] as const) {
  test(`link deletion from the ${surface} shares the confirmation and can retry after a failure`, async ({
    page,
  }) => {
    test.skip(surface === "grid" && !isWideProject(), "grid actions appear on wide web");

    let finishRequest!: () => void;
    const responseGate = new Promise<void>((resolve) => {
      finishRequest = resolve;
    });
    let fail = true;
    const state = await mockApi(page, {
      links: [link, otherLink],
      details: { [link.id]: makeDetail(link), [otherLink.id]: makeDetail(otherLink) },
      handlers: {
        [`DELETE ${deletePath}`]: async (route) => {
          await responseGate;
          if (fail) {
            return route.fulfill({
              status: 500,
              json: { success: false, data: null, error: { message: "SERVER_ERROR" } },
            });
          }
          state.links = state.links.filter((item) => item.id !== link.id);
          delete state.details[link.id];
          await route.fulfill({ json: envelope(null) });
        },
      },
    });

    await page.goto("/links");
    const card = linkCard(page, link.title);
    const trigger =
      surface === "detail"
        ? page.getByRole("button", { name: "링크 삭제", exact: true })
        : card.getByRole("button", { name: "삭제", exact: true });
    const openDialog = async () => {
      if (surface === "grid") await card.hover();
      await trigger.click();
    };
    if (surface === "detail") {
      await card.getByTestId("link-card-body").click();
      await expect(page.getByTestId("link-detail-title")).toHaveText(link.title);
    }

    const dialog = page.getByRole("alertdialog", { name: dialogTitle });
    const cancel = dialog.getByRole("button", { name: "취소", exact: true });
    const confirm = dialog.getByRole("button", { name: "삭제", exact: true });
    const pending = dialog.getByRole("button", { name: "삭제 중...", exact: true });
    const requests = () =>
      state.requests.filter(({ method, path }) => method === "DELETE" && path === deletePath);

    await openDialog();
    await expect(dialog).toHaveAccessibleDescription(dialogDescription);
    await expect(cancel).toBeFocused();
    await expect(dialog).toHaveCSS("box-shadow", "none");
    await expect(cancel).toHaveCSS("box-shadow", noVisibleShadow);
    await expect(confirm).toHaveCSS("box-shadow", noVisibleShadow);
    expect((await boxOf(cancel)).height).toBeGreaterThanOrEqual(44);
    expect((await boxOf(confirm)).height).toBeGreaterThanOrEqual(44);
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await openDialog();
    await page.mouse.click(4, 4);
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(requests()).toHaveLength(0);

    await openDialog();
    await confirm.dblclick();
    await expect(pending).toBeDisabled();
    await expect(cancel).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.mouse.click(4, 4);
    await expect(pending).toBeVisible();
    await expect.poll(() => requests().length).toBe(1);

    finishRequest();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByTestId("toast-card").getByText("삭제에 실패했어요.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(trigger).toBeFocused();

    fail = false;
    await openDialog();
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("link-detail")).toHaveCount(0);
    if (!isWideProject()) await page.goto("/links");
    await expect(linkCard(page, otherLink.title)).toBeVisible();
    await expect(card).toHaveCount(0);
    expect(requests()).toHaveLength(2);
  });
}
