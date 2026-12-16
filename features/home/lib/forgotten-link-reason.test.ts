import { forgottenLinkReason } from "./forgotten-link-reason";

const now = Date.parse("2026-12-16T00:00:00Z");
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();

it.each([
  [29, "29일 전"],
  [30, "1개월 전"],
  [364, "12개월 전"],
  [365, "1년 전"],
])("formats the age of a link saved %s days ago", (days, age) => {
  expect(forgottenLinkReason(daysAgo(days), null, now)).toBe(`${age} 저장`);
});

it("includes the last view only when it was recorded", () => {
  expect(forgottenLinkReason(daysAgo(400), daysAgo(65), now)).toBe("1년 전 저장 · 2개월 전 열람");
  expect(forgottenLinkReason(daysAgo(220), undefined, now)).toBe("7개월 전 저장");
});
