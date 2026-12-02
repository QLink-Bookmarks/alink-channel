import * as React from "react";
import { View } from "react-native";

import type { Meta, StoryObj } from "@storybook/react-native";

import { ListSearchField } from "./list-search-field";

const meta = { title: "레이아웃/목록 검색", component: ListSearchField } satisfies Meta<
  typeof ListSearchField
>;
export default meta;
type Story = StoryObj<typeof meta>;

function FolderSearchExample() {
  const [value, setValue] = React.useState("");
  return (
    <View className="p-4">
      <ListSearchField
        placeholder="폴더 검색"
        value={value}
        onChange={setValue}
        onClose={() => setValue("")}
      />
    </View>
  );
}

export const Folder: Story = {
  args: { value: "", onChange: () => {}, placeholder: "폴더 검색" },
  render: () => <FolderSearchExample />,
};
