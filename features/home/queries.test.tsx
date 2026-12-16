import * as React from "react";

import { api } from "@/lib/api-client";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { homeQueryKeys, useHomeSummaryQuery } from "./queries";

jest.mock("@/lib/api-client", () => ({ api: { get: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ getAccessTokenFromStore: () => "test-token" }));

const get = jest.mocked(api.get);
const summary = { linkCount: 12, favoriteCount: 9, recentLinkCount: 4, dueTodoCount: 6 };

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({ success: true, data: summary, error: null });
});

it("reads the authenticated home summary and caches the counts", async () => {
  const { client, wrapper } = setup();
  const { result } = renderHook(useHomeSummaryQuery, { wrapper });

  await waitFor(() => expect(result.current.data).toEqual(summary));
  expect(get).toHaveBeenCalledWith("/api/users/me/home", {
    authToken: "test-token",
    signal: expect.anything(),
  });
  expect(client.getQueryData(homeQueryKeys.summary())).toEqual(summary);
});

it("exposes the additional counts when the server provides them", async () => {
  const summaryWithCounts = {
    ...summary,
    frequentLinkCount: 3,
    forgottenLinkCount: 5,
    failedLinkCount: 2,
  };
  get.mockResolvedValueOnce({ success: true, data: summaryWithCounts, error: null });
  const { wrapper } = setup();
  const { result } = renderHook(useHomeSummaryQuery, { wrapper });

  await waitFor(() => expect(result.current.data).toEqual(summaryWithCounts));
});

it("exposes a failed request for the section fallback", async () => {
  const error = new Error("Request failed");
  get.mockRejectedValueOnce(error);
  const { wrapper } = setup();
  const { result } = renderHook(useHomeSummaryQuery, { wrapper });

  await waitFor(() => expect(result.current.error).toBe(error));
  expect(get).toHaveBeenCalledTimes(1);
});

it("refreshes on return to home without refreshing on window focus or reconnect", async () => {
  const { wrapper } = setup();
  const { result, unmount } = renderHook(useHomeSummaryQuery, { wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));

  try {
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    expect(get).toHaveBeenCalledTimes(1);
  } finally {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  }

  unmount();
  renderHook(useHomeSummaryQuery, { wrapper });
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
});
