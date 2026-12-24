import * as React from "react";
import { RefreshControl } from "react-native";

import { getLinks } from "@/features/links/api";
import type { LinkListItem } from "@/features/links/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { getHomeSummary } from "../api";
import { HomeScreen } from "./home-screen";

jest.mock("../api", () => ({ getHomeSummary: jest.fn() }));
jest.mock("@/components/layout/sheet", () => ({
  Sheet: () => null,
  SheetHeader: () => null,
}));
jest.mock("@/components/ui/dialog", () => ({
  Dialog: () => null,
  DialogContent: () => null,
  DialogTitle: () => null,
}));
jest.mock("@/features/links/api", () => ({ getLinks: jest.fn(), getLinkDetail: jest.fn() }));
jest.mock("@/features/settings/hooks/use-settings-autosave", () => ({
  useForgottenExclusionConfirmSkipped: () => false,
  useSaveForgottenExclusionConfirmSkipped: () => ({}),
}));
jest.mock("@/features/links/components/link-delete-confirm", () => ({
  LinkDeleteConfirm: () => null,
}));
jest.mock("@/features/links/components/link-edit-form", () => ({ LinkEditForm: () => null }));
jest.mock("./forgotten-exclusion-confirm", () => ({ ForgottenExclusionConfirm: () => null }));
jest.mock("@/features/actions/api", () => ({
  getActions: async () => ({
    success: true,
    data: { contents: [], isEmpty: true, hasNext: false, nextCursor: null },
    error: null,
  }),
}));
jest.mock("expo-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: jest.fn(),
}));

const getSummary = jest.mocked(getHomeSummary);
const getLinkList = jest.mocked(getLinks);
const counts = { linkCount: 1, favoriteCount: 1, dueActionCount: 0, recentLinkCount: 1 };
const frequentPreview = {
  isFrequent: true,
  orderKey: "recent_view_count",
  size: 3,
  includeActions: false,
};
const forgottenPreview = {
  isForgotten: true,
  orderKey: "last_viewed_at",
  size: 3,
  includeActions: false,
};
const favorite: LinkListItem = {
  id: 1,
  url: "https://example.com/article",
  title: "문서",
  isPublic: false,
  isFavorite: true,
  thumbnailUrl: null,
  faviconUrl: null,
  isVideo: false,
  tags: [],
  createdAt: "2026-12-16T00:00:00Z",
  actionCounts: { open: 0, dueSoon: 0, overdue: 0, completed: 0 },
};

function linkPage(contents: LinkListItem[], hasNext = false) {
  return {
    success: true,
    data: { contents, isEmpty: !contents.length, hasNext, nextCursor: hasNext ? "next" : null },
    error: null,
  };
}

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
  getLinkList.mockResolvedValue(linkPage([favorite]));
});

it("starts with unnamed skeletons and shows the account empty state without requesting a list", async () => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, linkCount: 0, favoriteCount: 0 },
    error: null,
  });
  renderHome();
  expect(screen.getByTestId("home-skeleton", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText("즐겨찾기")).toBeNull();
  expect(await screen.findByTestId("home-empty-state")).toBeTruthy();
  expect(getLinkList).not.toHaveBeenCalled();
});

it("keeps a named, empty favorites section and skips its list when the count is zero", async () => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, favoriteCount: 0 },
    error: null,
  });
  renderHome();
  expect(await screen.findByText("즐겨찾기가 아직 없어요.")).toBeTruthy();
  expect(screen.getByLabelText("즐겨찾기가 아직 없어요. 별을 눌러 추가해보세요")).toBeTruthy();
  expect(getLinkList).not.toHaveBeenCalledWith(expect.objectContaining({ isFavorite: true }));
});

it("uses the unfiltered empty probe and the favorites list when the summary fails", async () => {
  getSummary.mockRejectedValue(new Error("summary failed"));
  renderHome();
  expect(await screen.findByRole("link", { name: "문서, example.com 바로 열기" })).toBeTruthy();
  expect(getLinkList).toHaveBeenCalledWith({ size: 1, includeActions: false });
  expect(getLinkList).toHaveBeenCalledWith({ size: 8, isFavorite: true, includeActions: false });
});

it("retries a section error when the native refresh control is pulled", async () => {
  let failed = false;
  getLinkList.mockImplementation(async (params) => {
    if (params?.isFavorite && !failed) {
      failed = true;
      throw new Error("favorites failed");
    }
    return linkPage([favorite]);
  });
  renderHome();
  expect(
    await screen.findByText("즐겨찾기를 불러오지 못했어요. 잠시 후 다시 시도해주세요."),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: /다시 시도/ })).toBeNull();
  fireEvent(screen.UNSAFE_getByType(RefreshControl), "refresh");
  expect(await screen.findByRole("link", { name: "문서, example.com 바로 열기" })).toBeTruthy();
  await waitFor(() => expect(getSummary).toHaveBeenCalledTimes(2));
});

it("uses the summary to resolve a non-empty account without calling the fallback list", async () => {
  renderHome();
  expect(await screen.findByTestId("home-content")).toBeTruthy();
  expect(getLinkList).not.toHaveBeenCalledWith(expect.objectContaining({ size: 1 }));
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
  expect(getLinkList).toHaveBeenCalledWith({ size: 1, includeActions: false });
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

it.each([undefined, 0])("skips the frequent preview for summary count %s", async (count) => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, frequentLinkCount: count },
    error: null,
  });
  renderHome();
  expect(await screen.findByTestId("home-content")).toBeTruthy();
  expect(screen.queryByText("자주 찾는 링크")).toBeNull();
  expect(getLinkList).not.toHaveBeenCalledWith(frequentPreview);
});

it.each([undefined, 0])("skips the forgotten preview for summary count %s", async (count) => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, forgottenLinkCount: count },
    error: null,
  });
  renderHome();
  expect(await screen.findByTestId("home-content")).toBeTruthy();
  expect(screen.queryByText("잊고 있던 링크")).toBeNull();
  expect(getLinkList).not.toHaveBeenCalledWith(forgottenPreview);
});

it("uses the preview cursors when the summary fails", async () => {
  getSummary.mockRejectedValue(new Error("summary failed"));
  getLinkList.mockImplementation(async (params) =>
    params?.isFrequent
      ? linkPage([{ ...favorite, recentViewCount: 3 }], true)
      : linkPage([favorite], params?.isForgotten),
  );
  renderHome();
  expect(await screen.findByRole("link", { name: "문서, 최근 2주 3번 열람" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "자주 찾는 링크 더보기" })).toBeTruthy();
  expect(getLinkList).toHaveBeenCalledWith(frequentPreview);
  expect(await screen.findByRole("button", { name: "잊고 있던 링크 더보기" })).toBeTruthy();
  expect(getLinkList).toHaveBeenCalledWith(forgottenPreview);
});

it.each([undefined, 0])("skips the failed-link preview for summary count %s", async (count) => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, failedLinkCount: count },
    error: null,
  });
  renderHome();
  expect(await screen.findByTestId("home-content")).toBeTruthy();
  expect(screen.queryByText("리뷰가 필요한 AI 정리")).toBeNull();
  expect(getLinkList).not.toHaveBeenCalledWith(expect.objectContaining({ status: "F" }));
});

it("loads only the failed links owned by the user and exposes the row as one button", async () => {
  getSummary.mockResolvedValue({
    success: true,
    data: { ...counts, failedLinkCount: 1 },
    error: null,
  });
  const failed: LinkListItem = {
    ...favorite,
    status: "F",
    aiFailure: { reason: "CONTENT_BLOCKED", providerId: 1 },
  };
  getLinkList.mockImplementation(async (params) =>
    linkPage(params?.status === "F" ? [failed] : [favorite]),
  );
  renderHome();
  expect(
    await screen.findByRole("button", {
      name: "문서, AI 제공사의 정책이 페이지 접근을 차단했어요, 수정해서 다시 정리",
    }),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "리뷰가 필요한 AI 정리 더보기" })).toBeNull();
  expect(getLinkList).toHaveBeenCalledWith({
    status: "F",
    isOwner: true,
    orderKey: "created_at",
    order: "desc",
    size: 3,
    includeActions: false,
  });
});
