import * as React from "react";

import { homeQueryKeys } from "@/features/home/queries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { deleteLink, recordLinkView, setLinkForgottenExclusion, updateLink } from "./api";
import {
  useDeleteLinkMutation,
  useRecordLinkViewMutation,
  useSetLinkForgottenExclusionMutation,
  useUpdateLinkMutation,
} from "./mutations";
import { getLinkDetailQueryKey, getLinkPreviewQueryKey } from "./queries";
import type { UpdateLinkRequest } from "./types";

jest.mock("./api", () => ({
  deleteLink: jest.fn(async () => ({ data: null })),
  recordLinkView: jest.fn(async () => undefined),
  setLinkForgottenExclusion: jest.fn(async () => ({ success: true, data: null })),
  updateLink: jest.fn(async () => ({ data: null })),
}));

const LINK_ID = 7;

function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity },
      mutations: { gcTime: Infinity, retry: false },
    },
  });
  const keys = {
    list: ["links", "list", { orderKey: "created_at", order: "desc" }],
    frequent: ["links", "list", { isFrequent: true, orderKey: "recent_view_count" }],
    forgotten: ["links", "list", { isForgotten: true, orderKey: "last_viewed_at" }, "pages"],
    summary: homeQueryKeys.summary(),
    search: ["search", "links", "성산일출봉"],
    detail: getLinkDetailQueryKey(LINK_ID),
    otherDetail: getLinkDetailQueryKey(8),
    preview: getLinkPreviewQueryKey("https://example.com/a"),
  };
  for (const key of Object.values(keys)) {
    client.setQueryData(key, { cached: true });
  }
  const invalidate = jest.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const isStale = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;
  return { client, invalidate, isStale, keys, wrapper };
}

describe("link mutations invalidate lists and search results", () => {
  it("delete: the lists and the search results; the detail without a refetch; not the preview", async () => {
    const { invalidate, isStale, keys, wrapper } = setup();
    const { result } = renderHook(() => useDeleteLinkMutation(LINK_ID), { wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(deleteLink).toHaveBeenCalledWith(LINK_ID);
    expect(isStale(keys.list)).toBe(true);
    expect(isStale(keys.search)).toBe(true);
    expect(isStale(keys.detail)).toBe(true);
    expect(isStale(keys.otherDetail)).toBe(false);
    expect(isStale(keys.preview)).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: getLinkDetailQueryKey(LINK_ID),
      refetchType: "none",
    });
  });

  it("update: the lists, the search results and that detail; not the preview", async () => {
    const { invalidate, isStale, keys, wrapper } = setup();
    const { result } = renderHook(() => useUpdateLinkMutation(LINK_ID), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ title: "새 제목" } as UpdateLinkRequest);
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(updateLink).toHaveBeenCalledWith(LINK_ID, { title: "새 제목" });
    expect(isStale(keys.list)).toBe(true);
    expect(isStale(keys.search)).toBe(true);
    expect(isStale(keys.detail)).toBe(true);
    expect(isStale(keys.otherDetail)).toBe(false);
    expect(isStale(keys.preview)).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: getLinkDetailQueryKey(LINK_ID),
      refetchType: "active",
    });
  });
});

it("records every activation and marks the view data stale without refetching", async () => {
  const { invalidate, isStale, keys, wrapper } = setup();
  const { result } = renderHook(useRecordLinkViewMutation, { wrapper });
  const view = { linkId: LINK_ID, authToken: "token" };

  await act(async () => {
    await Promise.all(Array.from({ length: 3 }, () => result.current.mutateAsync(view)));
  });

  expect(recordLinkView).toHaveBeenCalledTimes(3);
  expect(recordLinkView).toHaveBeenCalledWith(LINK_ID, "token");
  expect(isStale(keys.frequent)).toBe(true);
  expect(isStale(keys.forgotten)).toBe(true);
  expect(isStale(keys.summary)).toBe(true);
  expect(invalidate.mock.calls.every(([filters]) => filters?.refetchType === "none")).toBe(true);
});

it("refreshes the forgotten lists and home summary after changing the exclusion", async () => {
  const { isStale, keys, wrapper } = setup();
  const { result } = renderHook(useSetLinkForgottenExclusionMutation, { wrapper });

  await act(async () => {
    await result.current.mutateAsync({ linkId: LINK_ID, payload: { isExcluded: true } });
  });

  expect(setLinkForgottenExclusion).toHaveBeenCalledWith(LINK_ID, { isExcluded: true });
  expect(isStale(keys.forgotten)).toBe(true);
  expect(isStale(keys.summary)).toBe(true);
  expect(isStale(keys.frequent)).toBe(false);
  expect(isStale(keys.list)).toBe(false);
});
