import { Pressable, View } from "react-native";

import { Checkbox } from "@/components/ui/checkbox";
import { Text } from "@/components/ui/text";
import { LinkThumbnail } from "@/features/links/components/link-thumbnail/link-thumbnail";
import { ReminderLabel } from "@/features/todos/components/todo-item/todo-item";
import {
  getTodoAccessibilityName,
  getTodoCardLabel,
} from "@/features/todos/lib/todo-accessibility-label";
import type { TodoListItem } from "@/features/todos/types";
import { cn } from "@/lib/utils";

import { getDomainFromUrl } from "../lib/link-card-mapper";
import { formatTodayActionReminder } from "../lib/today-action-reminder";

function TodayActionRow({
  todo,
  now,
  isWide,
  done,
  onToggle,
  onPress,
}: {
  todo: TodoListItem;
  now: Date;
  isWide: boolean;
  done: boolean;
  onToggle: (checked: boolean) => void;
  onPress: () => void;
}) {
  const reminder = done ? null : formatTodayActionReminder(todo, now);
  return (
    <View
      className="min-w-0 flex-row items-center rounded-lg border border-border bg-card"
      testID="today-action-row"
    >
      <View className="w-11 shrink-0 items-center justify-center">
        <Checkbox
          accessibilityLabel={`${getTodoAccessibilityName(todo.title)} 완료`}
          checked={done}
          shape="round"
          className="border-muted-foreground shadow-none"
          checkedClassName="border-primary"
          hitSlop={14}
          webHitSlop={14}
          onCheckedChange={(checked) => onToggle(checked === true)}
        />
      </View>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={getTodoCardLabel(todo.title, [todo.linkTitle, reminder?.label])}
        className="min-h-11 min-w-0 flex-1 flex-row items-center gap-2 rounded-md py-2 pr-2 active:bg-muted web:hover:bg-muted web:focus-visible:outline web:focus-visible:outline-2 web:focus-visible:outline-ring"
        onPress={onPress}
      >
        {isWide ? (
          <LinkThumbnail
            className="size-8 shrink-0"
            domain={getDomainFromUrl(todo.linkUrl)}
            thumbnailUrl={todo.linkThumbnailUrl}
            faviconUrl={todo.linkFaviconUrl}
            size="small"
            testID="today-action-thumbnail"
          />
        ) : null}
        <View className="min-w-0 flex-1 gap-0.5">
          <Text
            className={cn(
              "text-[13px] font-semibold",
              done && "text-muted-foreground line-through",
            )}
            numberOfLines={1}
            testID="today-action-title"
          >
            {todo.title}
          </Text>
          <Text
            className="text-xs text-muted-foreground"
            numberOfLines={1}
          >
            {todo.linkTitle}
          </Text>
        </View>
        {reminder?.label ? (
          <View className="web:max-[260px]:min-w-0 web:max-[260px]:max-w-[55%]">
            <ReminderLabel
              label={reminder.label}
              kind={reminder.kind}
              overdue={reminder.overdue}
            />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

export { TodayActionRow };
