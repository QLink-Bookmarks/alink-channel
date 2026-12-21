import {
  DEFAULT_SHEET_HEIGHT,
  clampSheetHeight,
  getFolderStepHeight,
  getKeyboardOverlap,
} from "./share-sheet-height";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

describe("getFolderStepHeight", () => {
  it("includes the personal folder header for an empty account", () => {
    expect(
      getFolderStepHeight({
        mineCount: 0,
        sharedCount: 0,
        paddingBottom: 42,
        maxHeight: DEFAULT_SHEET_HEIGHT,
      }),
    ).toBe(20 + 44 + 48 + 6 + 52 + 42);
  });

  it("adds the section headers and the tallest section's rows", () => {
    expect(
      getFolderStepHeight({ mineCount: 2, sharedCount: 1, paddingBottom: 16, maxHeight: 1000 }),
    ).toBe(20 + 44 + 48 + 6 + 52 * 2 + (2 * 48 + 2 + 12) + 16);
  });

  it("includes the measured input and wrapping error when choosing the tallest list", () => {
    expect(
      getFolderStepHeight({
        mineCount: 1,
        sharedCount: 2,
        inputHeight: 92,
        paddingBottom: 8,
        maxHeight: 1000,
      }),
    ).toBe(20 + 44 + 48 + 6 + 52 * 2 + (92 + 48 + 2 + 12) + 8);
  });

  it("caps the height at the extension height so long lists scroll inside", () => {
    expect(
      getFolderStepHeight({ mineCount: 12, sharedCount: 0, paddingBottom: 42, maxHeight: 392 }),
    ).toBe(392);
  });
});

describe("getKeyboardOverlap", () => {
  it("uses the overlap with the extension viewport and handles a resized host", () => {
    expect(getKeyboardOverlap(0, 852, 540)).toBe(312);
    expect(getKeyboardOverlap(460, 392, 540)).toBe(312);
    expect(getKeyboardOverlap(148, 392, 540)).toBe(0);
  });
});

describe("clampSheetHeight", () => {
  it("uses the full container until a height is measured", () => {
    expect(clampSheetHeight(undefined, 392)).toBe(392);
    expect(clampSheetHeight(0, 392)).toBe(392);
  });

  it("never exceeds the container", () => {
    expect(clampSheetHeight(320, 392)).toBe(320);
    expect(clampSheetHeight(500, 392)).toBe(392);
  });
});
