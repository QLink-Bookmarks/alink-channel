import * as React from "react";
import { View } from "react-native";

import { FilterChip } from "@/components/ui/filter-chip";
import {
  type FilterCoverMode,
  FilterCoverRow,
  type FilterPill,
} from "@/components/ui/filter-cover-row";
import { Icon } from "@/components/ui/icon";
import { SortCriterionChips, SortDirectionArrow } from "@/components/ui/sort-criterion-chips";
import { Text } from "@/components/ui/text";

import {
  ACTION_STATUS_FILTERS,
  type ActionSort,
  type ActionStatusFilter,
  getActionAppliedLabel,
  getActionPill,
  getActionSortCriteria,
} from "../../lib/action-status";
import type { ActionCounts } from "../../types";

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react-native/icons";

type ActionFilterRowProps = {
  status: ActionStatusFilter;
  onStatusChange: (next: ActionStatusFilter) => void;
  // Null while the counts load or when they failed: the chips then show names only.
  counts: ActionCounts | null;
  sort: ActionSort;
  onSortChange: (next: ActionSort) => void;
  coverMode: FilterCoverMode;
  className?: string;
  testID?: string;
};

function toFilterPill(status: ActionStatusFilter, sort: ActionSort): FilterPill | null {
  const piece = getActionPill(status, sort);
  if (!piece) {
    return null;
  }
  return {
    compactMarkOnly: true,
    parts: [
      {
        id: "sort",
        text: (
          <View className="flex-row items-center gap-0.5">
            <Text>{piece.label}</Text>
            <SortDirectionArrow
              className="text-primary"
              direction={piece.direction}
            />
          </View>
        ),
        mark: (
          <Icon
            as={piece.direction === "asc" ? ArrowUpNarrowWide : ArrowDownWideNarrow}
            className="text-primary"
            size={13}
            testID="action-filter-sort-direction"
          />
        ),
      },
    ],
  };
}

/** The filter row of the actions tab: status chips with counts, and date sort behind the button. */
function ActionFilterRow({
  status,
  onStatusChange,
  counts,
  sort,
  onSortChange,
  coverMode,
  className,
  testID,
}: ActionFilterRowProps) {
  const pill = React.useMemo(() => toFilterPill(status, sort), [status, sort]);

  return (
    <FilterCoverRow
      appliedLabel={getActionAppliedLabel(status, sort)}
      className={className}
      coverLabel="정렬·필터"
      coverMode={coverMode}
      pill={pill}
      primaryLabel="액션 상태"
      protectedPrimaryChipCount={ACTION_STATUS_FILTERS.length}
      testID={testID}
      primary={ACTION_STATUS_FILTERS.map((filter) => (
        <FilterChip
          key={filter.value}
          count={counts ? counts[filter.value] : null}
          label={filter.label}
          selected={status === filter.value}
          testID={testID ? `${testID}-status-${filter.value}` : undefined}
          onPress={() => onStatusChange(filter.value)}
        />
      ))}
      cover={
        <SortCriterionChips
          criteria={getActionSortCriteria(status)}
          value={sort}
          onValueChange={onSortChange}
        />
      }
    />
  );
}

export { ActionFilterRow };
export type { ActionFilterRowProps };
