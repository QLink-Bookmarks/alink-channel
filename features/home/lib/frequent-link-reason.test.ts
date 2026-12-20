import { frequentLinkReason } from "./frequent-link-reason";

it.each([3, 12, 1_000])("shows the recent view count %i in the reason line", (count) => {
  expect(frequentLinkReason(count)).toBe(`최근 2주 ${count}번 열람`);
});
