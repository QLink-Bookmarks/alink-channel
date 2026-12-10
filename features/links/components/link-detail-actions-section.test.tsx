import { AccessibilityInfo } from "react-native";

import { render, screen } from "@testing-library/react-native";

import { LinkDetailActionsSection } from "./link-detail-actions-section";

const mockEdit = jest.fn();

jest.mock("../hooks/use-link-todo-edit", () => ({
  useLinkTodoEdit: () => mockEdit(),
}));
jest.mock("@/features/todos/components/todo-draft-list-editor", () => ({
  TodoDraftListEditor: () => null,
}));
jest.mock("./link-detail-parts", () => ({ DetailRow: () => null, DetailRowAddButton: () => null }));
jest.mock("./unsaved-changes-dialog", () => ({ UnsavedChangesDialog: () => null }));

afterEach(() => jest.restoreAllMocks());

it.each([
  ["rejected", "아무것도 저장되지 않았어요. 표시한 액션을 확인해주세요."],
  ["failed", "액션을 저장하지 못했어요. 잠시 후 다시 시도해주세요."],
])("announces the %s save message on iOS", (saveError, message) => {
  jest.replaceProperty(process, "env", { ...process.env, EXPO_OS: "ios" });
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  mockEdit.mockReturnValue({ mode: "edit", drafts: [], errorCount: 0, saveError });

  render(
    <LinkDetailActionsSection
      linkId={1}
      mode="screen"
      todos={[]}
      onEditingChange={jest.fn()}
    />,
  );

  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledWith(message);
});
