import { fireEvent, render, screen } from "@testing-library/react-native";

import { ActionItem } from "./action-item";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

describe("ActionItem display card", () => {
  it("marks a shared action with 공유 액션", () => {
    render(
      <ActionItem
        isShared
        reminderLabel="11/05 09:00"
        text="자기소개서 초안 작성"
        variant="display"
      />,
    );

    expect(screen.getByText("자기소개서 초안 작성")).toBeOnTheScreen();
    expect(screen.getByText(/공유 액션/)).toBeOnTheScreen();
  });

  it("has no shared badge for a personal action", () => {
    render(
      <ActionItem
        reminderLabel="11/05 09:00"
        text="자기소개서 초안 작성"
        variant="display"
      />,
    );

    expect(screen.queryByText(/공유 액션/)).toBeNull();
  });

  it("shows a one-time reminder with the alarm clock", () => {
    render(
      <ActionItem
        reminderLabel="11/20 09:00"
        text="자기소개서 초안 작성"
        variant="display"
      />,
    );

    expect(screen.getByText("11/20 09:00")).toBeOnTheScreen();
    expect(screen.getByTestId("action-item-reminder-once")).toBeOnTheScreen();
    expect(screen.queryByTestId("action-item-reminder-repeat")).toBeNull();
  });

  it("shows a repeat with the repeat icon", () => {
    render(
      <ActionItem
        reminderLabel="매주 월·목 오전 8:00 · 12월 31일까지"
        scheduleKind="repeat"
        text="회고 정리"
        variant="display"
      />,
    );

    expect(screen.getByText("매주 월·목 오전 8:00 · 12월 31일까지")).toBeOnTheScreen();
    expect(screen.getByTestId("action-item-reminder-repeat")).toBeOnTheScreen();
    expect(screen.queryByTestId("action-item-reminder-once")).toBeNull();
  });

  it("hides the schedule of a done action", () => {
    render(
      <ActionItem
        done
        reminderLabel="11/05 09:00"
        text="자기소개서 초안 작성"
        variant="display"
      />,
    );

    expect(screen.getByText("자기소개서 초안 작성")).toBeOnTheScreen();
    expect(screen.queryByTestId("action-item-reminder")).toBeNull();
    expect(screen.queryByText("11/05 09:00")).toBeNull();
  });

  it("marks an overdue action that is not done", () => {
    const { rerender } = render(
      <ActionItem
        overdue
        reminderLabel="11/05 09:00 (지남)"
        text="자기소개서 초안 작성"
        variant="display"
      />,
    );
    expect(screen.getByTestId("action-item-overdue")).toBeOnTheScreen();

    rerender(
      <ActionItem
        done
        overdue
        reminderLabel="11/05 09:00 (지남)"
        text="자기소개서 초안 작성"
        variant="display"
      />,
    );
    expect(screen.queryByTestId("action-item-overdue")).toBeNull();
    expect(screen.getByTestId("action-item")).toBeOnTheScreen();
  });
});

describe("ActionItem display card names", () => {
  it("names the checkbox with the action's title", () => {
    const { rerender } = render(
      <ActionItem
        text="렌터카 예약 확인"
        variant="display"
      />,
    );
    expect(screen.getByRole("checkbox", { name: "완료 표시, 렌터카 예약 확인" })).toBeOnTheScreen();

    rerender(
      <ActionItem
        done
        text="렌터카 예약 확인"
        variant="display"
      />,
    );
    expect(screen.getByRole("checkbox", { name: "완료 취소, 렌터카 예약 확인" })).toBeOnTheScreen();

    rerender(
      <ActionItem
        text="  "
        variant="display"
      />,
    );
    expect(screen.getByRole("checkbox", { name: "완료 표시, 제목 없는 액션" })).toBeOnTheScreen();
  });

  it("is a button named by its title, schedule and press hint, beside the checkbox", () => {
    const handlePress = jest.fn();
    const handleToggle = jest.fn();
    render(
      <ActionItem
        pressHint="고치기"
        reminderLabel="11/20 22:45"
        text="렌터카 예약 확인"
        variant="display"
        onPress={handlePress}
        onToggle={handleToggle}
      />,
    );

    fireEvent.press(screen.getByRole("button", { name: "렌터카 예약 확인, 11/20 22:45, 고치기" }));
    expect(handlePress).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole("checkbox", { name: "완료 표시, 렌터카 예약 확인" }));
    expect(handleToggle).toHaveBeenCalledWith(true);
    expect(handlePress).toHaveBeenCalledTimes(1);
  });

  it("leaves the schedule out of the name when there is none or the action is done", () => {
    const { rerender } = render(
      <ActionItem
        pressHint="고치기"
        text="숙소 2박 결제"
        variant="display"
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "숙소 2박 결제, 고치기" })).toBeOnTheScreen();

    rerender(
      <ActionItem
        done
        pressHint="고치기"
        reminderLabel="11/20 22:45"
        text="숙소 2박 결제"
        variant="display"
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "숙소 2박 결제, 고치기" })).toBeOnTheScreen();
  });

  it("puts no bare text in the card's views (native refuses text outside <Text>)", () => {
    render(
      <ActionItem
        isShared
        linkTitle="제주 여행 준비"
        linkUrl="https://brunch.co.kr/@a/1"
        reminderLabel="11/20 22:45"
        text="렌터카 예약 확인"
        variant="display"
        onPress={jest.fn()}
      />,
    );
    expect(
      screen
        .getByTestId("action-item")
        .children.some((child: unknown) => typeof child === "string"),
    ).toBe(false);
  });

  it("reads the link row and the shared badge in the card's name", () => {
    render(
      <ActionItem
        isShared
        linkTitle="제주 여행 준비"
        linkUrl="https://brunch.co.kr/@a/1"
        reminderLabel="11/20 22:45"
        text="렌터카 예약 확인"
        variant="display"
        onPress={jest.fn()}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: "렌터카 예약 확인, 11/20 22:45, 공유 액션, brunch.co.kr · 제주 여행 준비",
      }),
    ).toBeOnTheScreen();
  });
});
