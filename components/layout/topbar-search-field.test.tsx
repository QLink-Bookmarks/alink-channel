import * as React from "react";

import { type AccentName, getThemeTokens } from "@/lib/theme";
import { useDisplaySettings } from "@/stores/display-settings";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { TopbarSearchField } from "./topbar-search-field";

jest.mock("@/components/layout/sheet", () => ({ useIsInsideSheet: () => false }));
jest.mock("@gorhom/bottom-sheet", () => ({
  BottomSheetTextInput: jest.requireActual("react-native").TextInput,
}));

afterEach(() => {
  useDisplaySettings.setState({ display: { theme: "light", accent: "gray" } });
});

it.each(["폴더 검색", "액션 검색", "웹 검색 또는 내 링크 검색…"])(
  "입력 전후에도 %s 범위의 접근성 이름을 유지한다",
  (placeholder) => {
    function Example() {
      const [value, setValue] = React.useState("");
      return (
        <TopbarSearchField
          placeholder={placeholder}
          value={value}
          onChange={setValue}
        />
      );
    }
    render(<Example />);
    fireEvent.changeText(screen.getByLabelText(placeholder), "검색어");
    expect(screen.getByLabelText(placeholder).props.value).toBe("검색어");
  },
);

it("네이티브 다크 안내 문구에 반투명도가 없는 테마 색을 사용한다", () => {
  useDisplaySettings.setState({ display: { theme: "dark", accent: "gray" } });
  render(
    <TopbarSearchField
      placeholder="액션 검색"
      value=""
      onChange={() => {}}
    />,
  );
  expect(screen.getByLabelText("액션 검색").props.placeholderTextColor).toBe(
    getThemeTokens("dark", "gray").mutedForeground,
  );
});

function luminance(hsl: string) {
  const [h, s, l] = (hsl.match(/[\d.]+/g) ?? []).map(Number);
  const saturation = s / 100;
  const lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const [r, g, b] =
    h < 60
      ? [chroma, x, 0]
      : h < 120
        ? [x, chroma, 0]
        : h < 180
          ? [0, chroma, x]
          : h < 240
            ? [0, x, chroma]
            : h < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  const m = lightness - chroma / 2;
  const linear = (value: number) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r + m) + 0.7152 * linear(g + m) + 0.0722 * linear(b + m);
}

it.each<AccentName>(["gray", "pink", "blue"])(
  "다크 %s 검색 카드에서 안내 문구 대비가 4.5 이상이다",
  (accent) => {
    const { card, mutedForeground } = getThemeTokens("dark", accent);
    const [light, dark] = [luminance(card), luminance(mutedForeground)].sort((a, b) => b - a);
    expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
  },
);

it("읽기 전용 상단 검색은 기존 입력 비활성 동작을 유지한다", () => {
  render(
    <TopbarSearchField
      placeholder="링크 검색"
      value="검색어"
      readOnly
      onPress={() => {}}
      onChange={() => {}}
    />,
  );
  expect(screen.getByPlaceholderText("링크 검색").props.editable).toBe(false);
  expect(screen.queryByRole("button", { name: "검색어 지우기" })).toBeNull();
});

it("공백도 지우고 외부 참조와 같은 입력에 포커스를 돌려준다", () => {
  const inputRef = React.createRef<import("react-native").TextInput>();
  const onChange = jest.fn();
  function Example() {
    const [value, setValue] = React.useState(" ");
    return (
      <TopbarSearchField
        inputRef={inputRef}
        value={value}
        onChange={(text) => {
          onChange(text);
          setValue(text);
        }}
      />
    );
  }

  render(<Example />);
  const focus = jest.spyOn(inputRef.current!, "focus");
  fireEvent.press(screen.getByRole("button", { name: "검색어 지우기" }));
  expect(onChange).toHaveBeenCalledWith("");
  expect(focus).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("검색").props.value).toBe("");
  expect(screen.queryByRole("button", { name: "검색어 지우기" })).toBeNull();
});
