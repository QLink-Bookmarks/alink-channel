import * as React from "react";

import { homeQueryKeys } from "@/features/home/queries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { getLinks } from "./api";
import { extractLinkPreview } from "./lib/link-preview/extract-link-preview";
import {
  getLinkDetailQueryKey,
  getLinkPreviewQueryKey,
  getLinksQueryKey,
  invalidateLinkListAndSearchQueries,
  useLinkDetailExcerptRecheck,
  useLinkPagesQuery,
  useLinkPreviewQuery,
  useLinksQuery,
} from "./queries";
import type {
  GetLinksParams,
  GetLinksResponse,
  LinkDetailContent,
  LinkListItem,
  LinkPreview,
} from "./types";

jest.mock("./api", () => ({ getLinks: jest.fn() }));
jest.mock("./lib/link-preview/extract-link-preview", () => ({
  extractLinkPreview: jest.fn(),
}));

const extract = extractLinkPreview as jest.MockedFunction<typeof extractLinkPreview>;
const fetchLinks = getLinks as jest.MockedFunction<typeof getLinks>;

const URL_A = "https://example.com/a";
const URL_B = "https://example.com/b";

function previewFor(url: string): LinkPreview {
  return { title: `title of ${url}`, thumbnailUrl: null, faviconUrl: null, isVideo: false };
}

type Props = { url: string; immediate: boolean };

function renderPreviewHook(initialProps: Props) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ url, immediate }: Props) => useLinkPreviewQuery(url, { immediate }), {
    initialProps,
    wrapper,
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  extract.mockReset();
  extract.mockImplementation(async (url: string) => previewFor(url));
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useLinkPreviewQuery", () => {
  it("waits 500ms after typing stops, and shows loading meanwhile", async () => {
    const { result, rerender } = renderPreviewHook({ url: "", immediate: false });
    expect(result.current.isLoading).toBe(false);

    rerender({ url: "https://example.com/", immediate: false });
    act(() => jest.advanceTimersByTime(300));
    rerender({ url: URL_A, immediate: false });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.preview).toBeNull();

    act(() => jest.advanceTimersByTime(499));
    expect(extract).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);

    act(() => jest.advanceTimersByTime(1));
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_A)));
    expect(extract).toHaveBeenCalledTimes(1);
    expect(extract).toHaveBeenCalledWith(URL_A);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.previewUrl).toBe(URL_A);
  });

  it("fetches right away for a pasted, scanned or shared URL", async () => {
    const { result, rerender } = renderPreviewHook({ url: "", immediate: true });

    rerender({ url: URL_A, immediate: true });
    await waitFor(() => expect(extract).toHaveBeenCalledWith(URL_A));
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_A)));
    expect(result.current.isLoading).toBe(false);
  });

  it("stays loading until the extraction finishes", async () => {
    let finish: (preview: LinkPreview) => void = () => {};
    extract.mockImplementation(
      () =>
        new Promise<LinkPreview>((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = renderPreviewHook({ url: URL_A, immediate: true });

    await waitFor(() => expect(extract).toHaveBeenCalledTimes(1));
    expect(result.current.isLoading).toBe(true);
    expect(result.current.previewUrl).toBeNull();

    await act(async () => finish(previewFor(URL_A)));
    // React Query notifies on its own scheduler tick.
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.preview).toEqual(previewFor(URL_A));
    expect(result.current.previewUrl).toBe(URL_A);
  });

  it("does nothing for a URL that cannot be previewed", () => {
    const { result } = renderPreviewHook({ url: "example.com", immediate: true });
    act(() => jest.advanceTimersByTime(1000));
    expect(extract).not.toHaveBeenCalled();
    expect(result.current).toEqual({ preview: null, isLoading: false, previewUrl: null });
  });

  it("does not show the previous URL's preview while the next one is pending", async () => {
    const { result, rerender } = renderPreviewHook({ url: URL_A, immediate: true });
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_A)));

    rerender({ url: URL_B, immediate: false });
    expect(result.current.preview).toBeNull();
    expect(result.current.isLoading).toBe(true);

    act(() => jest.advanceTimersByTime(500));
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_B)));
    expect(result.current.previewUrl).toBe(URL_B);
  });

  it("reuses a cached preview when returning to an earlier URL (no second upload)", async () => {
    const { result, rerender } = renderPreviewHook({ url: URL_A, immediate: true });
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_A)));
    rerender({ url: URL_B, immediate: true });
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_B)));

    rerender({ url: URL_A, immediate: true });
    await waitFor(() => expect(result.current.preview).toEqual(previewFor(URL_A)));
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it("trims the URL before fetching", async () => {
    const { result } = renderPreviewHook({ url: `  ${URL_A}  `, immediate: true });
    await waitFor(() => expect(result.current.previewUrl).toBe(URL_A));
    expect(extract).toHaveBeenCalledWith(URL_A);
  });
});

describe("useLinksQuery", () => {
  const emptyPage = { isEmpty: true, contents: [], nextCursor: null, hasNext: false };

  function renderLinksHook(params?: GetLinksParams, enabled = true) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook((isEnabled: boolean) => useLinksQuery(params, isEnabled), {
      wrapper,
      initialProps: enabled,
    });
  }

  beforeEach(() => {
    fetchLinks.mockReset();
    fetchLinks.mockResolvedValue({ success: true, data: emptyPage, error: null });
  });

  it("sorts by save date, newest first, when no sort is given", async () => {
    const { result } = renderLinksHook({ folderId: 3 });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchLinks).toHaveBeenCalledWith({
      orderKey: "created_at",
      order: "desc",
      size: 30,
      folderId: 3,
    });
  });

  it("sends the given criterion and direction", async () => {
    const { result } = renderLinksHook({ orderKey: "title", order: "asc", isFavorite: true });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchLinks).toHaveBeenCalledWith({
      orderKey: "title",
      order: "asc",
      size: 30,
      isFavorite: true,
    });
  });

  it("leaves the direction to the server when only a criterion is given", async () => {
    const { result } = renderLinksHook({ orderKey: "title", size: 50 });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchLinks).toHaveBeenCalledWith({ orderKey: "title", size: 50 });
  });

  it("passes the recent filter through to the link list API", async () => {
    const { result } = renderLinksHook({ isRecent: true, size: 3 });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchLinks).toHaveBeenCalledWith({
      orderKey: "created_at",
      order: "desc",
      isRecent: true,
      size: 3,
    });
  });

  it("waits until enabled to fetch the first three failed links owned by the user", async () => {
    const { result, rerender } = renderLinksHook({ status: "F", isOwner: true, size: 3 }, false);
    expect(result.current.fetchStatus).toBe("idle");
    expect(fetchLinks).not.toHaveBeenCalled();

    rerender(true);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchLinks).toHaveBeenCalledWith({
      orderKey: "created_at",
      order: "desc",
      size: 3,
      status: "F",
      isOwner: true,
    });
  });
});

describe("invalidateLinkListAndSearchQueries", () => {
  it("invalidates the link lists, search results and home summary", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const listKey = getLinksQueryKey({ orderKey: "created_at", order: "desc", size: 30 });
    const searchKey = ["search", "links", "제주"] as const;
    const previewKey = getLinkPreviewQueryKey("https://example.com/a");
    const detailKey = getLinkDetailQueryKey(7);
    const homeSummaryKey = homeQueryKeys.summary();
    for (const key of [listKey, searchKey, previewKey, detailKey, homeSummaryKey]) {
      client.setQueryData(key, {});
    }

    await invalidateLinkListAndSearchQueries(client);

    const isInvalidated = (key: readonly unknown[]) =>
      client.getQueryState(key)?.isInvalidated ?? false;
    expect(isInvalidated(listKey)).toBe(true);
    expect(isInvalidated(searchKey)).toBe(true);
    expect(isInvalidated(homeSummaryKey)).toBe(true);
    expect(isInvalidated(previewKey)).toBe(false);
    expect(isInvalidated(detailKey)).toBe(false);
  });
});

describe("useLinkPagesQuery", () => {
  function page(ids: number[], nextCursor: string | null = null): GetLinksResponse {
    return {
      success: true,
      error: null,
      data: {
        contents: ids.map((id) => ({ id }) as LinkListItem),
        isEmpty: ids.length === 0,
        hasNext: nextCursor !== null,
        nextCursor,
      },
    };
  }

  function renderPages(initialProps: GetLinksParams = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook((params: GetLinksParams) => useLinkPagesQuery(params), {
      initialProps,
      wrapper,
    });
  }

  beforeEach(() => fetchLinks.mockReset());

  it("keeps each visibility filter and its cursor in a separate list", async () => {
    fetchLinks.mockImplementation(async ({ isPublic, cursor } = {}) => {
      if (isPublic === false) return cursor ? page([2]) : page([1], "private-next");
      return page(isPublic === true ? [3] : [1, 2, 3]);
    });
    const { result, rerender } = renderPages({ folderId: 1, isPublic: false });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([1, 2]));
    rerender({ folderId: 1, isPublic: true });
    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([3]));
    rerender({ folderId: 1 });
    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([1, 2, 3]));
    expect(fetchLinks.mock.calls).toEqual([
      [expect.objectContaining({ folderId: 1, isPublic: false, cursor: undefined })],
      [expect.objectContaining({ folderId: 1, isPublic: false, cursor: "private-next" })],
      [expect.objectContaining({ folderId: 1, isPublic: true, cursor: undefined })],
      [expect.not.objectContaining({ isPublic: expect.anything() })],
    ]);
  });

  it("retries a transient first-page error using the same criteria", async () => {
    fetchLinks.mockRejectedValueOnce(new Error("offline"));
    fetchLinks.mockResolvedValueOnce(page([1]));
    const { result } = renderPages({ folderId: 1 });

    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([1]), {
      timeout: 3_000,
    });
    expect(fetchLinks.mock.calls).toEqual([
      [expect.objectContaining({ folderId: 1, cursor: undefined })],
      [expect.objectContaining({ folderId: 1, cursor: undefined })],
    ]);
  });

  it("keeps the criteria for each cursor and stops on a previously visited cursor", async () => {
    const scope = {
      orderKey: "title",
      order: "asc",
      folderId: 0,
      isFavorite: true,
      query: "여행",
    } as const;
    fetchLinks.mockResolvedValueOnce(page([2, 1], "second"));
    fetchLinks.mockResolvedValueOnce(page([1, 3], "third"));
    fetchLinks.mockResolvedValueOnce(page([4], "second"));
    const { result } = renderPages(scope);
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([2, 1, 3]));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.hasNextPage).toBe(false));
    expect(result.current.links.map(({ id }) => id)).toEqual([2, 1, 3, 4]);
    expect(fetchLinks.mock.calls).toEqual([
      [{ ...scope, size: 30, cursor: undefined }],
      [{ ...scope, size: 30, cursor: "second" }],
      [{ ...scope, size: 30, cursor: "third" }],
    ]);
  });

  it("preserves previous pages and retries the failed cursor", async () => {
    fetchLinks.mockResolvedValueOnce(page([1], "second"));
    fetchLinks.mockRejectedValueOnce(new Error("offline"));
    fetchLinks.mockResolvedValueOnce(page([2]));
    const { result } = renderPages();
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.isFetchNextPageError).toBe(true));
    expect(result.current.links.map(({ id }) => id)).toEqual([1]);
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([1, 2]));
    expect(fetchLinks.mock.calls.map(([params]) => params?.cursor)).toEqual([
      undefined,
      "second",
      "second",
    ]);
  });

  it("isolates a late page from the results of a new search", async () => {
    let finish: (response: GetLinksResponse) => void = () => {};
    fetchLinks.mockResolvedValueOnce(page([1], "second"));
    fetchLinks.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    fetchLinks.mockResolvedValueOnce(page([3]));
    const { result, rerender } = renderPages({ query: "여행" });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    act(() => {
      void result.current.fetchNextPage();
    });
    await waitFor(() => expect(fetchLinks).toHaveBeenCalledTimes(2));

    rerender({ query: "독서" });
    await waitFor(() => expect(result.current.links.map(({ id }) => id)).toEqual([3]));
    await act(async () => finish(page([2])));
    expect(result.current.links.map(({ id }) => id)).toEqual([3]);
    expect(fetchLinks).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "독서", cursor: undefined }),
    );
  });
});

describe("useLinkDetailExcerptRecheck", () => {
  const pending: LinkDetailContent = { excerpt: null, isPending: true };

  function renderRecheck(initial: LinkDetailContent | null | undefined, linkId: number = 7) {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    // `invalidateQueries` refetches through `refetchQueries` too, so the detail refetches
    // are the calls for the detail key.
    const refetchSpy = jest.spyOn(client, "refetchQueries").mockResolvedValue(undefined);
    const invalidateQueries = jest.spyOn(client, "invalidateQueries");
    const refetchQueries = {
      calls: () => refetchSpy.mock.calls.filter(([filters]) => filters?.queryKey?.[1] === "detail"),
    };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const rendered = renderHook(
      ({ id, content }: { id: number; content: LinkDetailContent | null | undefined }) =>
        useLinkDetailExcerptRecheck(id, content),
      { initialProps: { id: linkId, content: initial }, wrapper },
    );
    return { ...rendered, invalidateQueries, refetchQueries };
  }

  async function advance(ms: number) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  }

  it("refetches the detail 3, 6 and 12 seconds after opening, then stops", async () => {
    const { refetchQueries } = renderRecheck(pending);

    await advance(2999);
    expect(refetchQueries.calls()).toHaveLength(0);
    await advance(1);
    expect(refetchQueries.calls()).toHaveLength(1);
    expect(refetchQueries.calls().at(-1)).toEqual([
      { queryKey: getLinkDetailQueryKey(7), exact: true },
    ]);
    await advance(3000);
    expect(refetchQueries.calls()).toHaveLength(2);
    await advance(6000);
    expect(refetchQueries.calls()).toHaveLength(3);
    await advance(30_000);
    expect(refetchQueries.calls()).toHaveLength(3);
  });

  it("stops once the excerpt is in and refreshes the link lists once", async () => {
    const { invalidateQueries, refetchQueries, rerender } = renderRecheck(pending);

    await advance(3000);
    expect(refetchQueries.calls()).toHaveLength(1);
    rerender({ id: 7, content: { excerpt: "본문 앞부분…", isPending: false } });
    await advance(30_000);

    expect(refetchQueries.calls()).toHaveLength(1);
    expect(invalidateQueries.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ["links", "list"],
    ]);
  });

  it("never refetches a detail that is not pending", async () => {
    for (const content of [undefined, null, { excerpt: null, isPending: false }]) {
      const { invalidateQueries, refetchQueries, unmount } = renderRecheck(content);
      await advance(30_000);
      expect(refetchQueries.calls()).toHaveLength(0);
      expect(invalidateQueries).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("does not refresh the lists for an excerpt that was already there", async () => {
    const { invalidateQueries } = renderRecheck({ excerpt: "본문 앞부분…", isPending: false });
    await advance(30_000);
    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it("clears the timers when the detail closes", async () => {
    const { refetchQueries, unmount } = renderRecheck(pending);
    await advance(1000);
    unmount();
    await advance(30_000);
    expect(refetchQueries.calls()).toHaveLength(0);
  });

  it("starts over for another link", async () => {
    const { refetchQueries, rerender } = renderRecheck(pending, 7);
    await advance(3000);
    await advance(3000);
    expect(refetchQueries.calls()).toHaveLength(2);

    rerender({ id: 8, content: pending });
    await advance(2999);
    expect(refetchQueries.calls()).toHaveLength(2);
    await advance(1);
    expect(refetchQueries.calls()).toHaveLength(3);
    expect(refetchQueries.calls().at(-1)).toEqual([
      { queryKey: getLinkDetailQueryKey(8), exact: true },
    ]);
  });
});
