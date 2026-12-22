import { useState } from "react";
import { type LayoutChangeEvent, ScrollView, View } from "react-native";

import { Text } from "@/components/ui/text";

import { formatTagLabel } from "../../lib/format-tag-label";
import { LINK_CARD_TAG_GAP, fitLinkCardTags } from "./link-card-tag-layout";

function readLayoutWidth({ nativeEvent }: LayoutChangeEvent): number {
  // React Native Web reports integer widths from onLayout, but tag and grid widths can be fractional.
  if (process.env.EXPO_OS === "web") {
    const target = (nativeEvent as typeof nativeEvent & { target?: HTMLElement }).target;
    if (target?.getBoundingClientRect) return target.getBoundingClientRect().width;
  }
  return nativeEvent.layout.width;
}

function TagPill({
  tag,
  width,
  onLayout,
}: {
  tag: string;
  width?: number;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  return (
    <View
      className="shrink-0 rounded-lg border border-border-soft bg-surface-elevated px-1.5 py-px"
      style={width === undefined ? undefined : { width }}
      onLayout={onLayout}
    >
      <Text
        className="text-xs font-medium text-muted-foreground"
        ellipsizeMode="tail"
        numberOfLines={1}
      >
        {formatTagLabel(tag)}
      </Text>
    </View>
  );
}

function LinkCardTags({ tags }: { tags: readonly string[] }) {
  const [rowWidth, setRowWidth] = useState(0);
  const [tagWidths, setTagWidths] = useState<ReadonlyMap<string, number>>(() => new Map());
  const fitted = fitLinkCardTags(tags, tagWidths, rowWidth);

  function handleTagLayout(tag: string, event: LayoutChangeEvent) {
    const width = readLayoutWidth(event);
    setTagWidths((current) =>
      current.get(tag) === width ? current : new Map(current).set(tag, width),
    );
  }

  return (
    <View className="relative h-5 min-w-0 flex-1">
      <View
        className="h-full flex-row items-start overflow-hidden"
        style={{ gap: LINK_CARD_TAG_GAP }}
        testID="link-card-tags"
        onLayout={(event) => setRowWidth(readLayoutWidth(event))}
      >
        {fitted.map(({ tag, width }, index) => (
          <TagPill
            key={`${index}:${tag}`}
            tag={tag}
            width={width}
          />
        ))}
      </View>
      {tags.length > 0 ? (
        // The hidden horizontal strip measures chips at their natural width on both platforms.
        <ScrollView
          accessibilityElementsHidden
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 web:invisible"
          horizontal
          importantForAccessibility="no-hide-descendants"
          scrollEnabled={false}
          showsHorizontalScrollIndicator={false}
        >
          {[...new Set(tags)].map((tag) => (
            <TagPill
              key={tag}
              tag={tag}
              onLayout={(event) => handleTagLayout(tag, event)}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

export { LinkCardTags };
