import { getWebAppOrigin } from "./app-variant";

jest.mock("expo-constants", () => ({
  expoConfig: { extra: { appVariant: "preview" } },
}));

describe("getWebAppOrigin", () => {
  it("uses the Expo config variant when none is supplied", () => {
    expect(getWebAppOrigin()).toBe("https://dev.archivelink.app");
  });

  it.each([
    ["production", "https://archivelink.app"],
    ["preview", "https://dev.archivelink.app"],
  ])("uses the origin for the supplied %s variant", (variant, origin) => {
    expect(getWebAppOrigin(variant)).toBe(origin);
  });
});
