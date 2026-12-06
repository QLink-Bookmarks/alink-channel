import * as React from "react";
import { View } from "react-native";

import type { Meta, StoryObj } from "@storybook/react-native";

import { ListSearchField } from "./list-search-field";

const meta = { title: "레이아웃/목록 검색", component: ListSearchField } satisfies Meta<
  typeof ListSearchField
>;
export default meta;
type Story = StoryObj<typeof meta>;

function FolderSearchExample({
  variant,
  value: initialValue,
}: React.ComponentProps<typeof ListSearchField>) {
  const [value, setValue] = React.useState(initialValue);
  return (
    <View className="p-4">
      <ListSearchField
        placeholder="폴더 검색"
        variant={variant}
        value={value}
        onChange={setValue}
        onClose={variant === "list" ? () => setValue("") : undefined}
      />
    </View>
  );
}

export const Folder: Story = {
  args: { variant: "list", value: "여행", onChange: () => {}, placeholder: "폴더 검색" },
  render: (args) => <FolderSearchExample {...args} />,
};

export const CompactSidebar: Story = {
  ...Folder,
  args: { ...Folder.args, variant: "sidebar-list" },
};
