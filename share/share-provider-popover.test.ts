import { POPOVER_WIDTH, getProviderAnchor } from "./share-provider-popover";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */

describe("getProviderAnchor", () => {
  const layer = { x: 0, y: 400, width: 390, height: 844 };

  it("aligns the popover with the trigger and keeps it above the AI options row", () => {
    expect(getProviderAnchor(layer, { x: 96, y: 640 })).toEqual({
      left: 96,
      bottom: 844 - 240 + 14,
    });
  });

  it("keeps the popover inside the sheet on a narrow screen", () => {
    const narrow = { ...layer, width: 320 };

    expect(getProviderAnchor(narrow, { x: 96, y: 640 }).left).toBe(320 - 16 - POPOVER_WIDTH);
    expect(getProviderAnchor(narrow, { x: 4, y: 640 }).left).toBe(16);
  });
});
