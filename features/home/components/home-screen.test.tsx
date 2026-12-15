import * as React from "react";
import { RefreshControl } from "react-native";

import { getLinks } from "@/features/links/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { getHomeSummary } from "../api";
import { HomeScreen } from "./home-screen";

jest.mock("../api", () => ({ getHomeSummary: jest.fn() }));
jest.mock("@/features/links/api", () => ({ getLinks: jest.fn() }));
jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));

const getSummary = jest.mocked(getHomeSummary);
const getLinkList = jest.mocked(getLinks);
const counts = { linkCount: 1, favoriteCount: 1, dueTodoCount: 0, recentLinkCount: 1 };
function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <HomeScreen isWide={false} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  getSummary.mockResolvedValue({ success: true, data: counts, error: null });
});

it("starts with unnamed skeletons and shows the account empty state without requesting a list", async () => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, linkCount: 0, favoriteCount: 0 },
    error: null,
  });
  renderHome();
  expect(screen.getByTestId("home-skeleton", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId("home-content")).toBeNull();
  expect(await screen.findByTestId("home-empty-state")).toBeTruthy();
  expect(getLinkList).not.toHaveBeenCalled();
});

it("uses the summary to resolve a non-empty account without calling the fallback list", async () => {
  renderHome();
  expect(await screen.findByTestId("home-content")).toBeTruthy();
  expect(getLinkList).not.toHaveBeenCalled();
});

it("uses the unfiltered empty probe when the summary fails", async () => {
  getSummary.mockRejectedValue(new Error("summary failed"));
  getLinkList.mockResolvedValue({
    success: true,
    data: { contents: [], isEmpty: true, hasNext: false, nextCursor: null },
    error: null,
  });
  renderHome();
  expect(await screen.findByTestId("home-empty-state")).toBeTruthy();
  expect(getLinkList).toHaveBeenCalledWith({ size: 1 });
});

it("refreshes the native empty account with the new summary", async () => {
  getSummary.mockResolvedValueOnce({
    success: true,
    data: { ...counts, linkCount: 0 },
    error: null,
  });
  renderHome();
  expect(await screen.findByTestId("home-empty-state")).toBeTruthy();
  fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh");
  expect(await screen.findByTestId("home-content")).toBeTruthy();
  await waitFor(() => expect(getSummary).toHaveBeenCalledTimes(2));
});
