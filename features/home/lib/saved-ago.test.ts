import { savedAgo } from "./saved-ago";

const savedAt = "2026-12-16T00:00:00.000Z";

it.each([
  [0, "1분 전 저장"],
  [59, "1분 전 저장"],
  [60, "1분 전 저장"],
  [3599, "59분 전 저장"],
  [3600, "1시간 전 저장"],
  [86399, "23시간 전 저장"],
  [86400, "1일 전 저장"],
  [169200, "1일 전 저장"],
  [172800, "2일 전 저장"],
])("formats an age of %i seconds as %s", (seconds, expected) => {
  expect(savedAgo(savedAt, Date.parse(savedAt) + seconds * 1000)).toBe(expected);
});
