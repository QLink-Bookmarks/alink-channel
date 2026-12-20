import { useRecordLinkView } from "@/features/links/hooks/use-record-link-view";
import { openLinkUrl } from "@/features/links/lib/open-link-url";
import type { LinkListItem } from "@/features/links/types";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { FavoritesSection } from "./favorites-section";

jest.mock("@/features/links/lib/open-link-url", () => ({ openLinkUrl: jest.fn() }));
jest.mock("@/features/links/hooks/use-record-link-view", () => ({ useRecordLinkView: jest.fn() }));

const link: LinkListItem = {
  id: 1,
  url: "https://www.example.com/article",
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

it("limits favorites to eight and opens the original URL through the native link handler", () => {
  const recordLinkView = jest.fn();
  jest.mocked(useRecordLinkView).mockReturnValue(recordLinkView);
  const links = Array.from({ length: 9 }, (_, index) => ({
    ...link,
    id: index + 1,
    title: `문서 ${index + 1}`,
  }));
  const onMore = jest.fn();
  render(
    <FavoritesSection
      links={links}
      isWide={false}
      isLoading={false}
      isError={false}
      onMore={onMore}
    />,
  );

  expect(screen.getAllByRole("link")).toHaveLength(8);
  fireEvent.press(screen.getByRole("link", { name: "문서 1, example.com 바로 열기" }));
  expect(openLinkUrl).toHaveBeenCalledWith(link.url);
  expect(recordLinkView).toHaveBeenCalledTimes(1);
  expect(recordLinkView).toHaveBeenCalledWith(link.id);
  fireEvent.press(screen.getByRole("button", { name: "즐겨찾기 더보기" }));
  expect(onMore).toHaveBeenCalledTimes(1);
});
