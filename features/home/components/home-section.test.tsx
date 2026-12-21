import { Text } from "@/components/ui/text";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { HomeSection } from "./home-section";

it("renders section props and replaces its contents with its own error line", () => {
  const onMore = jest.fn();
  const section = (
    <HomeSection
      title="오늘의 액션"
      count={4}
      introduction="오늘 확인할 액션"
      moreLabel="액션 전체"
      onMore={onMore}
    >
      <Text>액션 목록</Text>
    </HomeSection>
  );
  const { rerender } = render(section);
  expect(screen.getByRole("heading", { name: "오늘의 액션" })).toBeTruthy();
  expect(screen.getByText("4개")).toBeTruthy();
  expect(screen.getByText("오늘 확인할 액션")).toBeTruthy();
  expect(screen.getByText("액션 전체")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "오늘의 액션 더보기" }));
  expect(onMore).toHaveBeenCalledTimes(1);

  rerender(
    <HomeSection
      {...section.props}
      isError
    />,
  );
  expect(
    screen.getByText("오늘의 액션을 불러오지 못했어요. 잠시 후 다시 시도해주세요."),
  ).toBeTruthy();
  expect(screen.queryByText("4개")).toBeNull();
  expect(screen.queryByText("오늘 확인할 액션")).toBeNull();
  expect(screen.queryByText("액션 목록")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
