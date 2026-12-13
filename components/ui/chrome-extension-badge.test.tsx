import { render, screen } from "@testing-library/react-native";

import { AppStoreBadge } from "./app-store-badge";
import { ChromeExtensionBadge } from "./chrome-extension-badge";

test("native download prompts are absent even when a store URL is supplied", () => {
  render(
    <>
      <ChromeExtensionBadge />
      <AppStoreBadge storeUrl="https://apps.apple.com/" />
    </>,
  );

  expect(screen.queryAllByRole("link")).toHaveLength(0);
});
