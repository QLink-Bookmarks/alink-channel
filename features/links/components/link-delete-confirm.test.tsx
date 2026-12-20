import * as React from "react";

import { reportError } from "@/lib/error-reporting";
import { useToastStore } from "@/stores/toast-store";
import { PortalHost } from "@rn-primitives/portal";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { LinkDeleteConfirm } from "./link-delete-confirm";

/* eslint-disable @typescript-eslint/no-require-imports -- Jest mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock("@/lib/error-reporting");

function renderConfirm(onDelete: () => Promise<unknown>) {
  const onDeleted = jest.fn();
  function Confirm() {
    const [open, setOpen] = React.useState(true);
    return (
      <>
        <LinkDeleteConfirm
          open={open}
          onDelete={onDelete}
          onDeleted={onDeleted}
          onOpenChange={setOpen}
        />
        <PortalHost />
      </>
    );
  }
  render(<Confirm />);
  return onDeleted;
}

function getButton(name: string) {
  return screen.getByRole("button", { name });
}

afterEach(() => {
  useToastStore.getState().dismissAllToasts();
  jest.clearAllMocks();
});

it("uses the shared copy and can cancel without deleting", () => {
  const onDelete = jest.fn();
  renderConfirm(onDelete);

  expect(screen.getByText("링크를 삭제할까요?")).toBeOnTheScreen();
  expect(screen.getByText("삭제하면 이 링크를 다시 되돌릴 수 없습니다.")).toBeOnTheScreen();
  expect(getButton("삭제")).toBeEnabled();
  fireEvent.press(getButton("취소"));

  expect(screen.queryByText("링크를 삭제할까요?")).toBeNull();
  expect(onDelete).not.toHaveBeenCalled();
});

it("keeps both buttons disabled during one deletion and reports success once", async () => {
  let finish!: () => void;
  const request = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const onDelete = jest.fn(() => request);
  const onDeleted = renderConfirm(onDelete);
  const confirm = getButton("삭제");

  act(() => {
    fireEvent.press(confirm);
    fireEvent.press(confirm);
  });

  expect(getButton("취소")).toBeDisabled();
  expect(getButton("삭제 중...")).toBeDisabled();
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(onDeleted).not.toHaveBeenCalled();

  await act(async () => finish());
  expect(screen.queryByText("링크를 삭제할까요?")).toBeNull();
  expect(onDeleted).toHaveBeenCalledTimes(1);
  expect(useToastStore.getState().items).toHaveLength(0);
});

it("closes and shows the shared error toast when deletion fails", async () => {
  const error = new Error("request failed");
  const onDeleted = renderConfirm(() => Promise.reject(error));

  await act(async () => fireEvent.press(getButton("삭제")));

  expect(screen.queryByText("링크를 삭제할까요?")).toBeNull();
  expect(onDeleted).not.toHaveBeenCalled();
  expect(reportError).toHaveBeenCalledWith(error, { area: "link-delete-confirm" });
  expect(useToastStore.getState().items).toMatchObject([
    { title: "삭제에 실패했어요.", variant: "error" },
  ]);
});
