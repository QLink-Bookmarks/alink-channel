import * as React from "react";
import { Pressable, ScrollView, View } from "react-native";
import type { TextInput } from "react-native";

import { ActivityIndicator } from "@/components/ui/activity-indicator";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Favicon } from "@/components/ui/favicon";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { PaginationFooter } from "@/components/ui/pagination-footer";
import { Text } from "@/components/ui/text";
import { getCardSnippet, getDomainFromUrl } from "@/features/home/lib/link-card-mapper";
import { HighlightedText } from "@/features/links/components/snippet-text/highlighted-text";
import { SnippetText } from "@/features/links/components/snippet-text/snippet-text";
import { useRecordLinkView } from "@/features/links/hooks/use-record-link-view";
import { isPreviewableUrl } from "@/features/links/lib/link-preview/link-preview-result";
import type { LinkListItem } from "@/features/links/types";
import { useCursorPagination } from "@/lib/hooks/use-cursor-pagination";
import { cn } from "@/lib/utils";
import { useRecentSearches } from "@/stores/recent-searches";

import { useLinkSearchQuery, useWebSearchQuery } from "../queries";
import type { SearchMode, WebSearchResult } from "../types";

import { Clock, ExternalLink, Globe, Search } from "lucide-react-native";

type SearchDialogProps = {
  open: boolean;
  mode?: SearchMode;
  initialQuery?: string;
  onOpenChange: (open: boolean) => void;
  onSelectLink: (linkId: number) => void;
};

const LINK_LOAD_ERROR = "링크를 불러오지 못했어요";

function openExternalUrl(url: string) {
  if (process.env.EXPO_OS === "web" && typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

// True for a result that matched the page body alone (no metadata field). A response without
// `matchedFields` (before the server ships it) is never one.
function isBodyOnlyMatch(link: LinkListItem) {
  const matchedFields = link.matchedFields ?? [];
  return matchedFields.length > 0 && matchedFields.every((field) => field === "CONTENT");
}

function ResultRow({
  active,
  onPress,
  children,
  testID,
}: {
  active: boolean;
  onPress: () => void;
  children: React.ReactNode;
  testID?: string;
}) {
  const rowRef = React.useRef<View>(null);
  React.useEffect(() => {
    if (active && process.env.EXPO_OS === "web" && rowRef.current instanceof HTMLElement) {
      rowRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [active]);

  return (
    <Pressable
      ref={rowRef}
      role="button"
      className={cn(
        "flex-row items-center gap-3 rounded-xl px-3 py-2.5 web:transition-colors web:hover:bg-accent web:focus-visible:ring-2 web:focus-visible:ring-inset web:focus-visible:ring-ring",
        active && "bg-accent",
      )}
      onPress={onPress}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return <Text className="px-3 text-sm font-semibold text-muted-foreground">{children}</Text>;
}

function SearchDialog({
  open,
  mode = "both",
  initialQuery = "",
  onOpenChange,
  onSelectLink,
}: SearchDialogProps) {
  const includesLink = mode !== "web";
  const includesWeb = mode !== "link";

  const recents = useRecentSearches((state) => state.recents);
  const addRecent = useRecentSearches((state) => state.add);
  const recordLinkView = useRecordLinkView();

  const [query, setQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [activeKey, setActiveKey] = React.useState<string | null>(null);
  const inputRef = React.useRef<TextInput>(null);
  const scrollRef = React.useRef<ScrollView>(null);

  React.useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setDebouncedQuery(initialQuery.trim());
      setActiveKey(null);
    }
  }, [initialQuery, open]);

  React.useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);
    return () => clearTimeout(timeout);
  }, [query]);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const isCurrentQuery = trimmedQuery === debouncedQuery;

  const linkSearchQuery = useLinkSearchQuery(
    debouncedQuery,
    open && includesLink && isCurrentQuery,
  );
  const webSearchQuery = useWebSearchQuery(debouncedQuery, open && includesWeb && isCurrentQuery);
  const { loadNextPage, retryNextPage, scrollViewProps } = useCursorPagination(linkSearchQuery, {
    enabled: open && includesLink && hasQuery && isCurrentQuery,
  });
  const handleResultsLayout = React.useCallback(() => {
    if (process.env.EXPO_OS !== "web") {
      return;
    }
    const node = scrollRef.current?.getScrollableNode();
    if (node && node.clientHeight > 0 && node.scrollHeight <= node.clientHeight + 1) {
      loadNextPage();
    }
  }, [loadNextPage]);

  React.useEffect(() => {
    handleResultsLayout();
  }, [handleResultsLayout, linkSearchQuery.data]);

  const linkResults = React.useMemo(
    () => (includesLink && hasQuery && isCurrentQuery ? linkSearchQuery.links : []),
    [hasQuery, includesLink, isCurrentQuery, linkSearchQuery.links],
  );
  const webResults = React.useMemo<WebSearchResult[]>(
    () => (includesWeb && hasQuery && isCurrentQuery ? (webSearchQuery.data ?? []) : []),
    [hasQuery, includesWeb, isCurrentQuery, webSearchQuery.data],
  );

  // The server puts metadata matches first; a thin line goes before the first body-only match.
  const firstBodyOnlyIndex = React.useMemo(
    () => linkResults.findIndex(isBodyOnlyMatch),
    [linkResults],
  );

  const linkLoading = !isCurrentQuery || linkSearchQuery.isPending;
  const linkError = linkSearchQuery.isError && !linkSearchQuery.data;
  const webLoading = !isCurrentQuery || webSearchQuery.isLoading;

  const handleRetryFirstPage = () => {
    inputRef.current?.focus();
    void linkSearchQuery.refetch({ cancelRefetch: false });
  };

  const handleRetryNextPage = () => {
    inputRef.current?.focus();
    retryNextPage();
  };

  const handleSelectLink = React.useCallback(
    (link: LinkListItem) => {
      addRecent(debouncedQuery);
      onOpenChange(false);
      onSelectLink(link.id);
    },
    [addRecent, debouncedQuery, onOpenChange, onSelectLink],
  );

  const handleSelectWeb = React.useCallback(
    (result: WebSearchResult) => {
      addRecent(debouncedQuery);
      onOpenChange(false);
      openExternalUrl(result.url);
    },
    [addRecent, debouncedQuery, onOpenChange],
  );

  const handleOpenOriginal = (link: LinkListItem) => {
    openExternalUrl(link.url);
    recordLinkView(link.id);
    addRecent(debouncedQuery);
    onOpenChange(false);
  };

  const handleSelectRecent = React.useCallback((term: string) => {
    setQuery(term);
    setActiveKey(null);
    inputRef.current?.focus();
  }, []);

  const activations = React.useMemo(() => {
    if (!hasQuery) {
      return recents.map((term) => ({
        key: term,
        label: term,
        activate: () => handleSelectRecent(term),
      }));
    }
    return [
      ...linkResults.map((link) => ({
        key: `link-${link.id}`,
        label: link.title,
        activate: () => handleSelectLink(link),
      })),
      ...webResults.map((result) => ({
        key: result.id,
        label: result.title,
        activate: () => handleSelectWeb(result),
      })),
    ];
  }, [
    handleSelectLink,
    handleSelectRecent,
    handleSelectWeb,
    hasQuery,
    linkResults,
    recents,
    webResults,
  ]);

  const activeIndex = activations.findIndex(({ key }) => key === activeKey);

  React.useLayoutEffect(() => {
    setActiveKey(null);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [trimmedQuery, mode]);

  React.useEffect(() => {
    if (!open || process.env.EXPO_OS !== "web" || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      const input = inputRef.current;
      // Safari can report keyCode 229 when a Hangul composition ends before keydown.
      if (
        !(input instanceof HTMLInputElement) ||
        event.target !== input ||
        input.value.trim() !== trimmedQuery ||
        event.isComposing ||
        event.keyCode === 229
      ) {
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        const atLastLink = linkResults.length > 0 && activeIndex === linkResults.length - 1;
        if (atLastLink && linkSearchQuery.hasNextPage && !linkSearchQuery.isFetchNextPageError) {
          loadNextPage();
          return;
        }
        setActiveKey(activations[Math.min(activations.length - 1, activeIndex + 1)]?.key ?? null);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        const previous =
          activeIndex < 0 ? activations.at(-1) : activations[Math.max(0, activeIndex - 1)];
        setActiveKey(previous?.key ?? null);
      } else if (event.key === "Enter" && activeIndex >= 0) {
        event.preventDefault();
        activations[activeIndex].activate();
      }
    };
    // Capture phase: the focused search input (react-native-web TextInput) stops every
    // keydown from bubbling, so a bubbling listener never sees ↑↓ or Enter.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [
    activeIndex,
    activations,
    linkResults.length,
    linkSearchQuery.hasNextPage,
    linkSearchQuery.isFetchNextPageError,
    loadNextPage,
    open,
    trimmedQuery,
  ]);

  const showEmptyRecents = !hasQuery && recents.length === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="max-h-[80vh] w-[500px] max-w-[90vw] gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-[90vw]">
        <DialogTitle className="sr-only">검색</DialogTitle>
        <Text
          className="sr-only"
          role="status"
          aria-live="polite"
        >
          {activations[activeIndex]?.label}
        </Text>

        <View className="flex-row items-center gap-3 border-b border-border px-5 py-4 pr-12">
          <Icon
            as={Search}
            className="size-5 text-muted-foreground"
          />
          <Input
            ref={inputRef}
            autoFocus
            className="h-auto flex-1 border-0 bg-transparent px-0 text-base shadow-none"
            placeholder="링크 · 요약 · 태그 · 폴더 검색…"
            value={query}
            onChangeText={setQuery}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          className="max-h-[60vh]"
          contentInsetAdjustmentBehavior="automatic"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={handleResultsLayout}
          onLayout={handleResultsLayout}
          onScroll={scrollViewProps.onScroll}
          scrollEventThrottle={scrollViewProps.scrollEventThrottle}
        >
          <View className="gap-4 p-3">
            {!hasQuery ? (
              showEmptyRecents ? (
                <EmptyState
                  emoji="👀"
                  title="최신 검색어가 없어요"
                />
              ) : (
                <View className="gap-1">
                  <SectionHeader>최근 검색어</SectionHeader>
                  {recents.map((term) => (
                    <ResultRow
                      key={term}
                      active={term === activeKey}
                      onPress={() => handleSelectRecent(term)}
                    >
                      <Icon
                        as={Clock}
                        className="size-4 text-muted-foreground"
                      />
                      <Text className="flex-1 text-base text-foreground">{term}</Text>
                    </ResultRow>
                  ))}
                </View>
              )
            ) : (
              <>
                {includesLink ? (
                  <View className="gap-1">
                    <SectionHeader>
                      {isCurrentQuery && linkSearchQuery.data && !linkSearchQuery.hasNextPage
                        ? `📌 링크 (${linkResults.length})`
                        : "📌 링크"}
                    </SectionHeader>
                    {linkLoading ? (
                      <ActivityIndicator
                        accessibilityLabel="불러오는 중"
                        size="small"
                        className="py-4"
                      />
                    ) : linkError ? (
                      <PaginationFooter
                        isLoading={false}
                        isError
                        errorTitle={LINK_LOAD_ERROR}
                        onRetry={handleRetryFirstPage}
                      />
                    ) : linkResults.length === 0 ? (
                      <EmptyState
                        title="최신 검색어가 없어요"
                        className="px-6 py-6"
                      />
                    ) : (
                      linkResults.map((link, index) => {
                        const domain = getDomainFromUrl(link.url);
                        // Context only for a body match whose title did not match.
                        const snippet = getCardSnippet(link);
                        return (
                          <React.Fragment key={link.id}>
                            {index > 0 && index === firstBodyOnlyIndex ? (
                              <View
                                className="mx-3 my-1 border-t border-border-soft"
                                testID="search-link-group-divider"
                              />
                            ) : null}
                            <View className="flex-row items-center">
                              <View className="min-w-0 flex-1">
                                <ResultRow
                                  active={`link-${link.id}` === activeKey}
                                  onPress={() => handleSelectLink(link)}
                                  testID="search-link-result"
                                >
                                  <Favicon
                                    size="sm"
                                    shape="circle"
                                    url={link.faviconUrl ?? undefined}
                                    fallback={domain.slice(0, 1).toUpperCase()}
                                  />
                                  <View className="flex-1 gap-0.5">
                                    <Text
                                      numberOfLines={1}
                                      className="text-sm text-foreground"
                                      testID="search-link-title"
                                    >
                                      <Text className="text-muted-foreground">{domain} — </Text>
                                      <HighlightedText
                                        text={link.title}
                                        query={debouncedQuery}
                                      />
                                    </Text>
                                    {snippet ? (
                                      <SnippetText
                                        text={snippet.text}
                                        highlights={snippet.highlights}
                                        numberOfLines={1}
                                        className="text-xs text-muted-foreground"
                                        testID="search-link-snippet"
                                      />
                                    ) : null}
                                  </View>
                                </ResultRow>
                              </View>
                              {process.env.EXPO_OS === "web" && isPreviewableUrl(link.url) ? (
                                <Pressable
                                  accessibilityLabel={`원본 열기, ${link.title}`}
                                  accessibilityRole="link"
                                  className="size-11 shrink-0 items-center justify-center rounded-xl web:hover:bg-accent web:focus-visible:ring-2 web:focus-visible:ring-inset web:focus-visible:ring-ring"
                                  onPress={() => handleOpenOriginal(link)}
                                >
                                  <Icon
                                    as={ExternalLink}
                                    size={16}
                                    className="text-muted-foreground"
                                  />
                                </Pressable>
                              ) : null}
                            </View>
                          </React.Fragment>
                        );
                      })
                    )}
                    {isCurrentQuery ? (
                      <PaginationFooter
                        isLoading={linkSearchQuery.isFetchingNextPage}
                        isError={linkSearchQuery.isFetchNextPageError}
                        errorTitle={LINK_LOAD_ERROR}
                        onRetry={handleRetryNextPage}
                      />
                    ) : null}
                  </View>
                ) : null}

                {includesWeb ? (
                  <View className="gap-1">
                    <SectionHeader>🌐 웹</SectionHeader>
                    {webLoading ? (
                      <ActivityIndicator
                        size="small"
                        className="py-4"
                      />
                    ) : webResults.length === 0 ? (
                      <EmptyState
                        title="최신 검색어가 없어요"
                        className="px-6 py-6"
                      />
                    ) : (
                      webResults.map((result) => (
                        <ResultRow
                          key={result.id}
                          active={result.id === activeKey}
                          onPress={() => handleSelectWeb(result)}
                        >
                          <View className="size-6 items-center justify-center rounded-full border border-border-soft bg-muted">
                            <Icon
                              as={Globe}
                              className="size-3.5 text-muted-foreground"
                            />
                          </View>
                          <View className="flex-1">
                            <HighlightedText
                              text={result.title}
                              query={debouncedQuery}
                              className="text-sm text-foreground"
                            />
                            <Text
                              numberOfLines={1}
                              className="text-xs text-muted-foreground"
                            >
                              {result.displayUrl}
                            </Text>
                          </View>
                        </ResultRow>
                      ))
                    )}
                  </View>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>

        <View className="flex-row items-center gap-4 border-t border-border px-5 py-3">
          <View className="flex-row items-center gap-2">
            <Kbd size="sm">↑↓</Kbd>
            <Text className="text-xs text-muted-foreground">이동</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Kbd size="sm">Enter</Kbd>
            <Text className="text-xs text-muted-foreground">열기</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Kbd size="sm">Esc</Kbd>
            <Text className="text-xs text-muted-foreground">닫기</Text>
          </View>
        </View>
      </DialogContent>
    </Dialog>
  );
}

export { SearchDialog };
