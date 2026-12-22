import { type Locator, expect, test } from "@playwright/test";

import { isWideProject } from "./support/helpers";
import { makeLink, mockApi, settingsHandler } from "./support/mock-api";

const ACTION_COUNTS = { open: 3, dueSoon: 1, overdue: 1, completed: 0 };
const MANY_ACTIONS = { open: 36, dueSoon: 12, overdue: 12, completed: 0 };
const NO_ACTIONS = { open: 0, dueSoon: 0, overdue: 0, completed: 0 };
const KOREAN_7 = "가나다라마바사";
const KOREAN_10 = "가나다라마바사아자차";
const LONG_ENGLISH = "VeryLongEnglishTagNameForLayout";
const LABELS = ["가나다", "가나다라마바", KOREAN_7, KOREAN_10, LONG_ENGLISH];

function tagRow(card: Locator) {
  return card.getByTestId("link-card-tags");
}

async function expectEllipsized(tag: Locator) {
  await expect(tag).toBeVisible();
  await expect
    .poll(() =>
      tag.evaluate(
        (text) =>
          getComputedStyle(text).textOverflow === "ellipsis" && text.scrollWidth > text.clientWidth,
      ),
    )
    .toBe(true);
}

async function fittedTags(row: Locator) {
  return row.evaluate((node) => {
    const row = node.getBoundingClientRect();
    return Array.from(node.children).map((chip) => {
      const box = chip.getBoundingClientRect();
      return {
        label: chip.textContent,
        inside:
          box.left >= row.left - 0.5 &&
          box.top >= row.top - 0.5 &&
          box.right <= row.right + 0.5 &&
          box.bottom <= row.bottom + 0.5,
      };
    });
  });
}

test("fits the second tag at both desktop widths and recomputes after a resize", async ({
  page,
}) => {
  test.skip(!isWideProject(), "desktop grid widths");
  const links = [
    makeLink({
      id: 1,
      title: "두 번째 태그",
      tags: ["여행기", KOREAN_7],
      actionCounts: ACTION_COUNTS,
    }),
    makeLink({ id: 2, title: "한글 긴 태그", tags: [KOREAN_10], actionCounts: MANY_ACTIONS }),
    makeLink({ id: 3, title: "영문 긴 태그", tags: [LONG_ENGLISH], actionCounts: MANY_ACTIONS }),
  ];
  await mockApi(page, { links });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/links");
  const cards = page.getByTestId("link-card");
  const row = tagRow(cards.filter({ hasText: links[0].title }));
  for (const width of [1280, 1054]) {
    await page.setViewportSize({ width, height: 800 });
    await expectEllipsized(row.getByText(`#${KOREAN_7}`, { exact: true }));
    await expect
      .poll(() => fittedTags(row))
      .toEqual([
        { label: "#여행기", inside: true },
        { label: `#${KOREAN_7}`, inside: true },
      ]);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const link of links.slice(1)) {
    await expectEllipsized(
      tagRow(cards.filter({ hasText: link.title })).getByText(`#${link.tags[0]}`),
    );
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: shows a prefix of intact chips in the one-line tag row`, async ({ page }) => {
    const wide = isWideProject();
    const cases = LABELS.flatMap((label, labelIndex) =>
      [1, 2, 3].flatMap((count) =>
        [false, true].map((hasActions) => {
          const fillers = ["여행기", "기록장"].slice(0, count - 1);
          const id = labelIndex * 6 + (count - 1) * 2 + Number(hasActions) + 1;
          const counts = theme === "dark" && labelIndex >= 3 ? MANY_ACTIONS : ACTION_COUNTS;
          return makeLink({
            id,
            title: `태그 카드 ${id}번`,
            tags: theme === "light" ? [...fillers, label] : [label, ...fillers],
            actionCounts: hasActions ? counts : NO_ACTIONS,
          });
        }),
      ),
    );
    await mockApi(page, {
      links: cases,
      handlers: { "GET /api/users/me/settings": settingsHandler(theme, "gray") },
    });
    await page.addInitScript(() => {
      const size = new URLSearchParams(location.search).get("size");
      if (size) localStorage.setItem("qlink-link-card-size", size);
    });
    const cards = page.getByTestId("link-card");
    for (const size of wide ? ["small"] : ["large", "small"]) {
      await page.goto(`/links?size=${size}`);
      await expect(cards).toHaveCount(cases.length);
      if (theme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      for (const link of cases) {
        const card = cards.filter({ hasText: link.title });
        const row = tagRow(card);
        await expect(row.getByText(`#${link.tags[0]}`, { exact: true })).toBeVisible();
        const fitted = await fittedTags(row);
        expect(fitted).toEqual(
          link.tags.slice(0, fitted.length).map((tag) => ({ label: `#${tag}`, inside: true })),
        );
        if (link.actionCounts.open > 0) {
          await expect(card.getByTestId("action-count-badge")).toHaveText(
            link.actionCounts.open === MANY_ACTIONS.open ? "121212" : "111",
          );
          if (!wide && size === "small" && link.tags.length === 3) {
            expect(fitted).toHaveLength(1);
          }
        }
        if (!wide && size === "large" && link.id === 5) {
          await expect.poll(() => fittedTags(row)).toHaveLength(3);
        }
      }
      if (!wide && size === "small" && theme === "dark") {
        for (const id of [20, 26]) {
          const card = cards.filter({ hasText: cases[id - 1].title });
          await expectEllipsized(tagRow(card).getByText(`#${cases[id - 1].tags[0]}`));
        }
      }
    }
  });
}
