import { getToastBottomOffset } from "./use-toast-bottom-offset";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */

const closed = { keyboard: 0, fieldTop: 0, fieldBottom: 0 };

test("wide web always uses the 24px window gap", () => {
  expect(getToastBottomOffset(true, 34, 70, 90, 300, closed, 50)).toBe(24);
});

test("mobile adds 16px to the bottom safe area without lower controls", () => {
  expect(getToastBottomOffset(false, 34, 0, 0, 0, closed, 50)).toBe(50);
});

test.each([
  [70, 0, 0, 82],
  [70, 90, 0, 102],
  [70, 90, 300, 312],
  [70, 380, 300, 392],
])(
  "mobile places the toast 12px above the highest control (%s, %s, %s)",
  (tabs, footer, keyboard, bottom) => {
    expect(getToastBottomOffset(false, 34, tabs, footer, keyboard, closed, 50)).toBe(bottom);
  },
);

test("mobile web avoids the active field only when the toast would cover it", () => {
  expect(
    getToastBottomOffset(
      false,
      0,
      70,
      90,
      0,
      {
        keyboard: 300,
        fieldTop: 368,
        fieldBottom: 322,
      },
      50,
    ),
  ).toBe(380);
  expect(
    getToastBottomOffset(
      false,
      0,
      70,
      90,
      0,
      {
        keyboard: 300,
        fieldTop: 430,
        fieldBottom: 380,
      },
      50,
    ),
  ).toBe(312);
});
