import * as React from "react";
import { FlatList, Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";

import { useFolderSectionData } from "../hooks/use-folder-section-data";
import type { Folder } from "../types";

type SearchRow = { key: string; label: string } | { key: string; folder: Folder };

function FolderSearchResults({
  query,
  renderRow,
  compact = false,
}: {
  query: string;
  renderRow: (folder: Folder) => React.ReactElement;
  compact?: boolean;
}) {
  const { sections, status, fetchMore, retry } = useFolderSectionData(query);
  const rows = React.useMemo<SearchRow[]>(
    () => [
      { key: "mine", label: "내 폴더" },
      ...sections.mine.map((folder) => ({ key: `folder-${folder.id}`, folder })),
      { key: "shared", label: "공유 폴더" },
      ...sections.shared.map((folder) => ({ key: `folder-${folder.id}`, folder })),
    ],
    [sections],
  );
  const error = status.isInitialError || status.isFetchNextPageError;
  return (
    <FlatList
      key={query.trim()}
      className={compact ? "h-48" : "min-h-0 flex-1"}
      contentInsetAdjustmentBehavior="automatic"
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={({ item }) =>
        "folder" in item ? (
          renderRow(item.folder)
        ) : (
          <Text className="px-3 py-3 font-semibold text-muted-foreground">{item.label}</Text>
        )
      }
      onEndReached={() => {
        if (status.hasNextPage && !status.isFetchingNextPage && !error) fetchMore();
      }}
      onEndReachedThreshold={0.5}
      ListFooterComponent={
        <View className="gap-2 px-3 py-2">
          {status.isInitialLoading || status.isFetchingNextPage ? <Text>검색 중…</Text> : null}
          {error ? (
            <>
              <Text>폴더 검색 결과를 불러오지 못했어요</Text>
              <Pressable
                accessibilityRole="button"
                onPress={retry}
              >
                <Text>다시 시도</Text>
              </Pressable>
            </>
          ) : null}
          {!status.isInitialLoading &&
          !error &&
          !status.hasNextPage &&
          sections.mine.length + sections.shared.length === 0 ? (
            <Text>일치하는 폴더가 없어요</Text>
          ) : null}
        </View>
      }
    />
  );
}

export { FolderSearchResults };
