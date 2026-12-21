const UNTITLED_ACTION_NAME = "제목 없는 액션";

/** The action's title as a screen reader names it; a blank title reads `제목 없는 액션`. */
function getActionAccessibilityName(title: string | null | undefined): string {
  const trimmed = title?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : UNTITLED_ACTION_NAME;
}

/** `완료 표시, {제목}` or, once done, `완료 취소, {제목}`. */
function getActionDoneToggleLabel(title: string | null | undefined, done: boolean): string {
  return `${done ? "완료 취소" : "완료 표시"}, ${getActionAccessibilityName(title)}`;
}

/** `액션 삭제, {제목}`. */
function getActionRemoveLabel(title: string | null | undefined): string {
  return `액션 삭제, ${getActionAccessibilityName(title)}`;
}

/** The card's name: its title, then the lines it shows (schedule, badges, link), comma-joined. */
function getActionCardLabel(
  title: string | null | undefined,
  details: (string | null | undefined | false)[],
): string {
  return [getActionAccessibilityName(title), ...details].filter(Boolean).join(", ");
}

export {
  UNTITLED_ACTION_NAME,
  getActionAccessibilityName,
  getActionCardLabel,
  getActionDoneToggleLabel,
  getActionRemoveLabel,
};
