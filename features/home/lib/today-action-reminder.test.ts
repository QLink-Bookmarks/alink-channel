import type { ActionListItem } from "@/features/actions/types";

import { formatTodayActionReminder } from "./today-action-reminder";

const now = new Date(2026, 11, 16, 12, 0);

function format(reminderAt: string | null, repeatDays?: ActionListItem["repeatDays"]) {
  return formatTodayActionReminder({ reminderAt, repeatDays }, now);
}

it("shows local time alone today and adds the local month and day outside today", () => {
  expect(format(new Date(2026, 11, 16, 16, 5).toISOString())).toEqual({
    kind: "once",
    label: "16:05",
    overdue: false,
  });
  expect(format(new Date(2026, 11, 15, 18, 0).toISOString())).toEqual({
    kind: "once",
    label: "12월 15일 18:00 (지남)",
    overdue: true,
  });
  expect(format(new Date(2026, 11, 17, 0, 4).toISOString(), ["THU"])).toEqual({
    kind: "repeat",
    label: "12월 17일 00:04",
    overdue: false,
  });
});

it("uses the next reminder for repeats and omits missing or invalid times", () => {
  expect(format(new Date(2026, 11, 16, 11, 59).toISOString(), ["WED"])).toEqual({
    kind: "repeat",
    label: "11:59 (지남)",
    overdue: true,
  });
  expect(format(null)).toBeNull();
  expect(format("invalid")).toBeNull();
});
