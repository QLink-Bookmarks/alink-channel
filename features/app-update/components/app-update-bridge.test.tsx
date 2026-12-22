import { AppState, type AppStateStatus, Linking } from "react-native";

import { api } from "@/lib/api-client";
import { DeviceStorage } from "@/lib/device-storage";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { appVersionQueryKey } from "../queries";
import { AppUpdateBridge } from "./app-update-bridge";

jest.mock("@/lib/api-client", () => ({ api: { get: jest.fn() } }));
jest.mock("@/lib/device-storage", () => ({
  DeviceStorage: { getItem: jest.fn(), setItem: jest.fn() },
}));
jest.mock("expo-constants", () => ({ expoConfig: { version: "2.2.0" } }));

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
/* eslint-enable @typescript-eslint/no-require-imports */

const TITLE = "최신 버전의 앱이 있어요!";
const DESCRIPTION = "더 나은 사용을 위해 최신 버전으로 업데이트해주세요";
const STORE_URL = "https://apps.apple.com/kr/app/id6788230955";
const getVersion = jest.mocked(api.get);
let onAppStateChange: ((state: AppStateStatus) => void) | undefined;
let lastOffered: string | null;

function response(
  latestVersion: string,
  minimumVersion: string | null = null,
  storeUrl = STORE_URL,
) {
  return { success: true, data: { latestVersion, minimumVersion, storeUrl }, error: null };
}

function mountBridge() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AppUpdateBridge platform="ios" />
      <PortalHost />
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

async function foreground() {
  await act(async () => {
    onAppStateChange?.("background");
    onAppStateChange?.("active");
  });
}

beforeEach(() => {
  getVersion.mockReset();
  lastOffered = null;
  jest.mocked(DeviceStorage.getItem).mockImplementation(async () => lastOffered);
  jest.mocked(DeviceStorage.setItem).mockImplementation(async (_key, version) => {
    lastOffered = version;
  });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    onAppStateChange = listener;
    return { remove: jest.fn() };
  });
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});

afterEach(() => jest.restoreAllMocks());

it("leaves the screen uncovered while checking and remembers a shown optional version", async () => {
  let resolveVersion!: (value: unknown) => void;
  getVersion.mockReturnValueOnce(new Promise((resolve) => (resolveVersion = resolve)));
  const firstLaunch = mountBridge();
  await waitFor(() => expect(getVersion).toHaveBeenCalledTimes(1));
  expect(getVersion).toHaveBeenCalledWith("/api/app-versions/ios", {
    authToken: null,
    signal: expect.anything(),
    withCredentials: false,
  });
  expect(screen.queryByText(TITLE)).toBeNull();

  await act(async () => resolveVersion(response("2.3.0")));
  expect(await screen.findByText(TITLE)).toBeOnTheScreen();
  expect(screen.getByText(DESCRIPTION)).toBeOnTheScreen();
  expect(lastOffered).toBe("2.3.0");
  fireEvent.press(screen.getByRole("button", { name: "취소" }));
  expect(screen.queryByText(TITLE)).toBeNull();

  getVersion.mockResolvedValue(response("2.3"));
  await foreground();
  expect(screen.queryByText(TITLE)).toBeNull();
  firstLaunch.unmount();

  mountBridge();
  await waitFor(() => expect(getVersion).toHaveBeenCalledTimes(3));
  expect(screen.queryByText(TITLE)).toBeNull();

  getVersion.mockResolvedValue(response("2.4.0", "2.2.0"));
  await foreground();
  expect(await screen.findAllByText(TITLE)).toHaveLength(1);
  fireEvent.press(screen.getByRole("button", { name: "업데이트" }));
  expect(Linking.openURL).toHaveBeenCalledWith(STORE_URL);
  expect(screen.queryByText(TITLE)).toBeNull();
  await foreground();
  expect(screen.queryByText(TITLE)).toBeNull();
});

it("keeps a required notice through store visits and failed checks until a valid check clears it", async () => {
  lastOffered = "2.4.0";
  getVersion.mockResolvedValue(response("2.4.0", "2.3.0"));
  mountBridge();
  expect(await screen.findByText(TITLE)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "취소" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "업데이트" }));
  expect(Linking.openURL).toHaveBeenCalledWith(STORE_URL);
  expect(screen.getAllByText(TITLE)).toHaveLength(1);

  await foreground();
  expect(screen.getAllByText(TITLE)).toHaveLength(1);
  getVersion.mockRejectedValueOnce(new Error("network unavailable"));
  await foreground();
  expect(screen.getAllByText(TITLE)).toHaveLength(1);
  getVersion.mockResolvedValueOnce(response("2..4", "2.3.0"));
  await foreground();
  expect(screen.getAllByText(TITLE)).toHaveLength(1);
  await foreground();
  expect(screen.getAllByText(TITLE)).toHaveLength(1);

  getVersion.mockResolvedValue(response("2.4.0"));
  await foreground();
  await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
});

it.each([
  response("2.2.0"),
  response("2.2"),
  response("2.1.9"),
  response("2..4"),
  response("2.4b"),
  response("2.4.0", "2.5.0"),
  response("2.4.0", null, "https://"),
  response("2.4.0", null, "http://apps.apple.com/kr/app/id6788230955"),
  { success: false, data: null, error: { code: "APP_VERSION_NOT_FOUND" } },
  { success: true, data: { appVersions: [{ platform: "ANDROID" }] }, error: null },
])("skips a notice when the first response does not warrant one (%j)", async (payload) => {
  getVersion.mockResolvedValue(payload);
  const { queryClient } = mountBridge();
  await waitFor(() =>
    expect(queryClient.getQueryState(appVersionQueryKey("ios"))?.status).not.toBe("pending"),
  );
  expect(getVersion).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(TITLE)).toBeNull();
});

it("skips a notice when the first check fails and checks again after returning", async () => {
  getVersion.mockRejectedValueOnce(new Error("network unavailable"));
  const { queryClient } = mountBridge();
  await waitFor(() =>
    expect(queryClient.getQueryState(appVersionQueryKey("ios"))?.status).toBe("error"),
  );
  expect(screen.queryByText(TITLE)).toBeNull();

  getVersion.mockResolvedValue(response("2.2.10000000000000000001"));
  await foreground();
  expect(await screen.findAllByText(TITLE)).toHaveLength(1);
  fireEvent.press(screen.getByRole("button", { name: "취소" }));

  getVersion.mockResolvedValue(response("2.10.0"));
  await foreground();
  expect(await screen.findAllByText(TITLE)).toHaveLength(1);
});
