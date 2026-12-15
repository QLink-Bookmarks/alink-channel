import type { TodoSchedule } from "@/features/todos/lib/todo-schedule-label";
import type { TodoListItem } from "@/features/todos/types";

function formatTodayActionReminder(
  todo: Pick<TodoListItem, "reminderAt" | "repeatDays">,
  now: Date,
): TodoSchedule | null {
  if (!todo.reminderAt) return null;
  const reminder = new Date(todo.reminderAt);
  const timestamp = reminder.getTime();
  if (!Number.isFinite(timestamp)) return null;

  const hour = String(reminder.getHours()).padStart(2, "0");
  const minute = String(reminder.getMinutes()).padStart(2, "0");
  const time = `${hour}:${minute}`;
  const date = `${reminder.getMonth() + 1}월 ${reminder.getDate()}일`;
  const label = reminder.toDateString() === now.toDateString() ? time : `${date} ${time}`;
  const overdue = timestamp < now.getTime();
  return {
    kind: todo.repeatDays?.length ? "repeat" : "once",
    label: overdue ? `${label} (지남)` : label,
    overdue,
  };
}

export { formatTodayActionReminder };
