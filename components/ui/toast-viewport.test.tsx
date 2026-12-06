import { AccessibilityInfo, View } from "react-native";
import "react-native-gesture-handler/jestSetup";

import { notifyToastBottomControlPress } from "@/stores/toast-bottom-controls";
import { useToastStore } from "@/stores/toast-store";
import { act, fireEvent, renderAsync, screen, within } from "@testing-library/react-native";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let ToastViewport: typeof import("./toast-viewport").ToastViewport;
let ToastOverlayHost: typeof import("./toast-viewport").ToastOverlayHost;

beforeAll(() => {
  const previousPlatform = process.env.EXPO_OS;
  process.env.EXPO_OS = "ios";
  ({ ToastOverlayHost, ToastViewport } =
    jest.requireActual<typeof import("./toast-viewport")>("./toast-viewport"));
  if (previousPlatform === undefined) delete process.env.EXPO_OS;
  else process.env.EXPO_OS = previousPlatform;
});

beforeEach(() => {
  jest.clearAllMocks();
});

test("iOS moves the same toast into the open overlay and back when it closes", async () => {
  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => {});
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  const { showToast, dismissAllToasts } = useToastStore.getState();
  const title = "새로고침에 실패했어요.";

  function Screen({ open }: { open: boolean }) {
    return (
      <>
        <View testID="app-layer">
          <ToastViewport />
        </View>
        {open ? (
          <View testID="detail-overlay">
            <ToastOverlayHost />
          </View>
        ) : null}
      </>
    );
  }

  try {
    const { rerenderAsync } = await renderAsync(<Screen open />);
    act(() => {
      showToast({ title, variant: "error" });
    });
    const [toast] = useToastStore.getState().items;
    expect(within(screen.getByTestId("detail-overlay")).getByText(title)).toBeOnTheScreen();
    expect(within(screen.getByTestId("app-layer")).queryByText(title)).toBeNull();

    await rerenderAsync(<Screen open={false} />);
    expect(within(screen.getByTestId("app-layer")).getByText(title)).toBeOnTheScreen();
    expect(useToastStore.getState().items).toEqual([toast]);
    expect(announce).toHaveBeenCalledTimes(1);
  } finally {
    act(dismissAllToasts);
    jest.restoreAllMocks();
  }
});

test("iOS announces new success and info behind the action once and interrupts them for an error", async () => {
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

test.each([undefined, { title: "이동 실패", description: "폴더를 다시 선택해주세요." }])(
  "uses only caller-supplied copy when a follow-up action fails (%j)",
  async (actionError) => {
    const { showToast, dismissAllToasts } = useToastStore.getState();
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);

    try {
      await renderAsync(<ToastViewport />);
      act(() => {
        showToast({
          title: "복사 완료",
          sourceKey: "copy",
          actionLabel: "이동",
          onAction: jest.fn().mockRejectedValue(new Error("failed")),
          actionError,
        });
      });
      await act(async () => {
        fireEvent.press(screen.getByRole("button", { name: "이동" }));
      });

      const { items } = useToastStore.getState();
      if (actionError) {
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ ...actionError, variant: "error", sourceKey: "copy" });
      } else {
        expect(items).toEqual([]);
      }
    } finally {
      act(dismissAllToasts);
      jest.restoreAllMocks();
    }
  },
);

test("pressing a lower control collapses the stack and leaves the front toast visible", async () => {
  jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  const { showToast, dismissAllToasts } = useToastStore.getState();

  try {
    await renderAsync(<ToastViewport />);
    act(() => {
      showToast({ title: "뒤 알림", variant: "info" });
      showToast({ title: "앞 알림", variant: "error" });
    });
    fireEvent(screen.getByText("앞 알림"), "accessibilityAction", {
      nativeEvent: { actionName: "알림 2개 모두 보기" },
    });
    expect(screen.getByText("뒤 알림")).toBeOnTheScreen();

    act(notifyToastBottomControlPress);

    expect(screen.queryByText("뒤 알림")).toBeNull();
    expect(screen.getByText("앞 알림")).toBeOnTheScreen();
  } finally {
    act(dismissAllToasts);
    jest.restoreAllMocks();
  }
});
