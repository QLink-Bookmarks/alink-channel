import { AccessibilityInfo } from "react-native";

import { Text } from "@/components/ui/text";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { CardPager } from "./card-pager";

const cards = ["첫 번째", "두 번째", "세 번째", "네 번째"].map((title) => ({
  id: title,
  title,
  render: () => <Text>{title}</Text>,
}));
const props = { title: "링크", introduction: "소개", cards, isWide: false, isRefreshing: false };
const moreMessage = "더보기를 눌러 링크 전체 목록을 확인해보세요";

it("keeps one card in the accessibility tree and returns to the first page on refresh", () => {
  const view = render(
    <CardPager
      {...props}
      cards={cards.slice(0, 2)}
    />,
  );
  expect(screen.getByText("첫 번째")).toBeTruthy();
  expect(screen.queryByText("두 번째")).toBeNull();
  const previous = screen.getByRole("button", { name: "이전" });
  expect(previous).toBeDisabled();
  fireEvent.press(previous);
  expect(screen.getByText("첫 번째")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "다음" }));
  expect(screen.getByText("두 번째")).toBeTruthy();
  expect(screen.getByRole("button", { name: "다음" })).toBeDisabled();
  expect(screen.queryByText(moreMessage)).toBeNull();
  view.rerender(
    <CardPager
      {...props}
      cards={cards.slice(0, 2)}
      isRefreshing
    />,
  );
  expect(screen.getByText("첫 번째")).toBeTruthy();
  view.unmount();
});

it("announces only page changes and puts the more message after the three cards", () => {
  const previousOs = process.env.EXPO_OS;
  process.env.EXPO_OS = "ios";
  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockClear()
    .mockImplementation(() => {});
  const onMore = jest.fn();
  try {
    render(
      <CardPager
        {...props}
        onMore={onMore}
      />,
    );
    expect(announce).not.toHaveBeenCalled();
    for (let index = 0; index < 4; index++) {
      fireEvent.press(screen.getByRole("button", { name: "다음" }));
    }
    expect(screen.getByText(moreMessage)).toBeTruthy();
    expect(screen.queryByText("네 번째", { includeHiddenElements: true })).toBeNull();
    expect(announce.mock.calls.flat()).toEqual(["두 번째", "세 번째", moreMessage]);
    fireEvent.press(screen.getByRole("button", { name: "링크 더보기" }));
    expect(onMore).toHaveBeenCalledTimes(1);
  } finally {
    announce.mockRestore();
    if (previousOs === undefined) delete process.env.EXPO_OS;
    else process.env.EXPO_OS = previousOs;
  }
});
