import type { ActionSchedule } from "@/features/actions/lib/action-schedule-label";
import type { ActionListItem } from "@/features/actions/types";

function formatTodayActionReminder(
  action: Pick<ActionListItem, "reminderAt" | "repeatDays">,
  now: Date,
): ActionSchedule | null {
  if (!action.reminderAt) return null;
  const reminder = new Date(action.reminderAt);
  const timestamp = reminder.getTime();
  if (!Number.isFinite(timestamp)) return null;

  const hour = String(reminder.getHours()).padStart(2, "0");
  const minute = String(reminder.getMinutes()).padStart(2, "0");
  const time = `${hour}:${minute}`;
  const date = `${reminder.getMonth() + 1}월 ${reminder.getDate()}일`;
  const label = reminder.toDateString() === now.toDateString() ? time : `${date} ${time}`;
  const overdue = timestamp < now.getTime();
  return {
    kind: action.repeatDays?.length ? "repeat" : "once",
    label: overdue ? `${label} (지남)` : label,
    overdue,
  };
}

export { formatTodayActionReminder };
