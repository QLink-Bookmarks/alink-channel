import { View } from "react-native";

import { Skeleton } from "@/components/ui/skeleton";

function FavoritesSkeleton({ isWide }: { isWide: boolean }) {
  const columns = isWide ? 8 : 4;
  return (
    <View
      className="gap-3"
      testID="favorites-skeleton"
    >
      {Array.from({ length: 8 / columns }, (_, row) => (
        <View
          className="flex-row gap-2"
          key={row}
        >
          {Array.from({ length: columns }, (_, column) => (
            <View
              className="flex-1 items-center gap-2"
              key={column}
            >
              <Skeleton className="h-[42px] w-full max-w-[66px] rounded-lg web:min-[1121px]:h-[46px] web:min-[1121px]:max-w-[72px]" />
              <Skeleton
                shape="text"
                className="h-2 w-3/4"
              />
              <Skeleton
                shape="text"
                className="h-2 w-1/2"
              />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function HomeSkeleton({ isWide }: { isWide: boolean }) {
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      className="gap-8 web:min-[1121px]:pl-[23%]"
      testID="home-skeleton"
    >
      <FavoritesSkeleton isWide={isWide} />
      <View className="gap-2">
        {Array.from({ length: isWide ? 5 : 3 }, (_, row) => (
          <Skeleton
            className="h-11 w-full rounded-lg"
            key={row}
          />
        ))}
      </View>
      <View className="flex-row gap-3">
        {Array.from({ length: isWide ? 3 : 1 }, (_, card) => (
          <Skeleton
            className="h-44 flex-1 rounded-xl"
            key={card}
          />
        ))}
      </View>
    </View>
  );
}

export { FavoritesSkeleton, HomeSkeleton };
