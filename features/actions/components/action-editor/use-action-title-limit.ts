import * as React from "react";

const ACTION_TITLE_MAX_LENGTH = 50;

type ActionTitleLimit = {
  maxLength: number | undefined;
  /** Changes when the field has to be mounted again to show the cut title. */
  inputKey: number;
  handleChangeText: (next: string) => void;
};

// The title stops at 50 characters through the field's own maxLength, which also cuts a
// longer paste at 50.
function useActionTitleLimit(
  onChangeText: (next: string) => void,
  _value: string,
): ActionTitleLimit {
  const handleChangeText = React.useCallback(
    (next: string) => onChangeText(next.slice(0, ACTION_TITLE_MAX_LENGTH)),
    [onChangeText],
  );
  return { maxLength: ACTION_TITLE_MAX_LENGTH, inputKey: 0, handleChangeText };
}

export { ACTION_TITLE_MAX_LENGTH, useActionTitleLimit };
export type { ActionTitleLimit };
