import * as React from "react";
import { AccessibilityInfo, ScrollView, View } from "react-native";

import { IconButton } from "@/components/ui/icon-button";
import { Text } from "@/components/ui/text";

import { HomeSection, type HomeSectionProps } from "./home-section";

import { ChevronLeft, ChevronRight } from "lucide-react-native/icons";

const PAGE_LIMIT = 3;
const SCROLL_SETTLE_MS = 150;
const isWeb = process.env.EXPO_OS === "web";

type CardPage = {
  id: number | string;
  title: string;
  render: (isActive: boolean) => React.ReactNode;
};

type CardPagerProps = Pick<HomeSectionProps, "title" | "titleRef" | "introduction" | "onMore"> & {
  cards: CardPage[];
  isWide: boolean;
  isRefreshing: boolean;
};

function CardPager({
  title,
  titleRef,
  introduction,
  onMore,
  cards,
  isWide,
  isRefreshing,
}: CardPagerProps) {
  const shown = cards.slice(0, PAGE_LIMIT);
  const moreMessage = `더보기를 눌러 ${title} 전체 목록을 확인해보세요`;
  const pages = isWide || !onMore ? shown : [...shown, { id: "more", title: moreMessage }];
  const viewport = React.useRef<ScrollView>(null);
  const offset = React.useRef(0);
  const isTouching = React.useRef(false);
  const settleTimer = React.useRef<ReturnType<typeof setTimeout>>(null);
  const [width, setWidth] = React.useState(0);
  const [pageHeights, setPageHeights] = React.useState<Partial<Record<CardPage["id"], number>>>({});
  const [index, setIndex] = React.useState(0);
  const last = pages.length - 1;
  const current = Math.max(0, Math.min(index, last));
  const currentPage = pages[current];
  const pageHeight = currentPage && pageHeights[currentPage.id];
  const previousLayout = React.useRef({ isRefreshing, isWide, width });

  function clearSettleTimer() {
    if (settleTimer.current != null) clearTimeout(settleTimer.current);
  }

  React.useEffect(() => clearSettleTimer, []);
  React.useLayoutEffect(() => {
    const before = previousLayout.current;
    previousLayout.current = { isRefreshing, isWide, width };
    const startedRefresh = isRefreshing && !before.isRefreshing;
    if (
      !startedRefresh &&
      before.width === width &&
      before.isWide === isWide &&
      current === index
    ) {
      return;
    }
    clearSettleTimer();
    const next = startedRefresh ? 0 : current;
    offset.current = next * width;
    viewport.current?.scrollTo({ x: offset.current, animated: false });
    setIndex(next);
  }, [current, index, isRefreshing, isWide, width]);

  const lastAnnouncedPage = React.useRef(current);
  const currentTitle = currentPage?.title;
  React.useEffect(() => {
    if (lastAnnouncedPage.current === current) return;
    lastAnnouncedPage.current = current;
    if (process.env.EXPO_OS === "ios" && currentTitle) {
      AccessibilityInfo.announceForAccessibility(currentTitle);
    }
  }, [current, currentTitle]);

  function handleSettle() {
    clearSettleTimer();
    if (isTouching.current || !width) return;
    settleTimer.current = setTimeout(() => {
      setIndex(Math.max(0, Math.min(last, Math.round(offset.current / width))));
    }, SCROLL_SETTLE_MS);
  }

  function handleMove(delta: number) {
    const next = current + delta;
    if (next < 0 || next > last) return;
    clearSettleTimer();
    offset.current = next * width;
    viewport.current?.scrollTo({ x: offset.current, animated: false });
    setIndex(next);
  }

  function handlePageLayout(id: CardPage["id"], height: number) {
    setPageHeights((heights) => (heights[id] === height ? heights : { ...heights, [id]: height }));
  }

  const controls = !isWide && last > 0 && (
    <View
      role="group"
      accessibilityLabel={`${title} 넘기기`}
      className="flex-row gap-1"
    >
      {[
        { label: "이전", icon: ChevronLeft, delta: -1, atEnd: current === 0 },
        { label: "다음", icon: ChevronRight, delta: 1, atEnd: current === last },
      ].map(({ label, icon, delta, atEnd }) => (
        <View
          key={label}
          aria-disabled={isWeb && atEnd ? true : undefined}
          className="shrink-0"
        >
          <IconButton
            accessibilityLabel={label}
            accessibilityHint={isWeb ? undefined : `${title} 넘기기`}
            accessibilityState={{ disabled: atEnd }}
            icon={icon}
            variant="ghost"
            className={atEnd ? "opacity-40 hover:bg-transparent active:bg-transparent" : undefined}
            onPress={() => handleMove(delta)}
          />
        </View>
      ))}
    </View>
  );

  return (
    <HomeSection
      title={title}
      titleRef={titleRef}
      introduction={introduction}
      onMore={onMore}
      headerActions={controls}
    >
      {isWide ? (
        <View className="native:items-start flex-row gap-3">
          {Array.from({ length: PAGE_LIMIT }, (_, column) => (
            <View
              key={shown[column]?.id ?? column}
              className="native:flex-row native:items-start min-w-0 flex-1"
            >
              {shown[column]?.render(true)}
            </View>
          ))}
        </View>
      ) : pages.length === 1 ? (
        <View className="native:flex-row">{shown[0]?.render(true)}</View>
      ) : (
        <ScrollView
          ref={viewport}
          className="min-w-0 grow-0 web:[scroll-snap-type:x_mandatory]"
          contentContainerClassName="items-start"
          style={{ height: pageHeight }}
          horizontal
          pagingEnabled={!isWeb}
          disableIntervalMomentum={!isWeb}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          onScroll={(event) => {
            offset.current = event.nativeEvent.contentOffset.x;
            handleSettle();
          }}
          onTouchStart={() => {
            isTouching.current = true;
            clearSettleTimer();
          }}
          onTouchEnd={() => {
            isTouching.current = false;
            handleSettle();
          }}
          onTouchCancel={() => {
            isTouching.current = false;
            handleSettle();
          }}
        >
          {pages.map((page, pageIndex) => (
            <View
              key={page.id}
              className="native:flex-row shrink-0 web:[scroll-snap-align:start] web:[scroll-snap-stop:always]"
              style={{ width }}
              onLayout={(event) => handlePageLayout(page.id, event.nativeEvent.layout.height)}
              aria-hidden={pageIndex !== current}
              importantForAccessibility={pageIndex === current ? "auto" : "no-hide-descendants"}
            >
              {"render" in page ? (
                page.render(pageIndex === current)
              ) : (
                <View className="min-h-40 flex-1 items-center justify-center p-6">
                  <Text className="text-center text-sm text-muted-foreground">{page.title}</Text>
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </HomeSection>
  );
}

export { CardPager, PAGE_LIMIT };
