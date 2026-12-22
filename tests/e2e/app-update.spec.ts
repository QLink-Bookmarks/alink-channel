import { expect, test } from "@playwright/test";

import { envelope, mockApi } from "./support/mock-api";

test("opens and reloads login without looking up or showing app updates on web", async ({
  page,
}) => {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  const { requests } = await mockApi(page, {
    seedSession: false,
    handlers: {
      "GET /api/app-versions/ios": (route) =>
        route.fulfill({
          json: envelope({
            latestVersion: "3.0.0",
            minimumVersion: "3.0.0",
            storeUrl: "https://apps.apple.com/kr/app/id6788230955",
          }),
        }),
    },
  });

  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Google로 계속하기", { exact: true })).toBeVisible();
  await expect(page.getByText("최신 버전의 앱이 있어요!", { exact: true })).toHaveCount(0);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("Google로 계속하기", { exact: true })).toBeVisible();
  await expect(page.getByText("최신 버전의 앱이 있어요!", { exact: true })).toHaveCount(0);
  expect(requests.filter(({ path }) => path.startsWith("/api/app-versions"))).toEqual([]);
});
