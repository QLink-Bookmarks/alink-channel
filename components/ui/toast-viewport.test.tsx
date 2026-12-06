import { AccessibilityInfo } from "react-native";
import "react-native-gesture-handler/jestSetup";

import { useToastStore } from "@/stores/toast-store";
import { act, renderAsync, screen } from "@testing-library/react-native";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

test("iOS announces new success and info behind the action once and interrupts them for an error", async () => {
  const previousPlatform = process.env.EXPO_OS;
  process.env.EXPO_OS = "ios";
  const { ToastViewport } =
    jest.requireActual<typeof import("./toast-viewport")>("./toast-viewport");
  if (previousPlatform === undefined) delete process.env.EXPO_OS;
  else process.env.EXPO_OS = previousPlatform;

  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => {});
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
  const { showToast, dismissToast, dismissAllToasts } = useToastStore.getState();
  try {
    await renderAsync(<ToastViewport />);
    let actionId = "";
    act(() => {
      actionId = showToast({
        title: "링크가 복사됐어요.",
        variant: "success",
        actionLabel: "이동",
        onAction: () => {},
      });
      showToast({ title: "성공", variant: "success" });
      showToast({ title: "안내", variant: "info" });
    });
    expect(screen.queryByText("성공")).toBeNull();
    expect(screen.queryByText("안내")).toBeNull();
    expect(useToastStore.getState().items[0].deadline).toBeNull();
    expect(announce.mock.calls).toEqual([
      ["링크가 복사됐어요. 이동 버튼", { queue: true }],
      ["성공", { queue: true }],
      ["안내", { queue: true }],
    ]);
    act(() => {
      dismissToast(actionId);
    });
    expect(screen.getByText("안내")).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(3);
    act(() => {
      showToast({ title: "실패", variant: "error" });
    });
    expect(announce).toHaveBeenLastCalledWith("실패", { queue: false });
    expect(announce).toHaveBeenCalledTimes(4);
  } finally {
    act(dismissAllToasts);
    jest.restoreAllMocks();
  }
});
