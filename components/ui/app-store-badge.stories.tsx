import { View } from "react-native";

import type { Meta, StoryObj } from "@storybook/react-native";

import { AppStoreBadge } from "./app-store-badge";
import { ChromeExtensionBadge } from "./chrome-extension-badge";

const meta = {
  title: "공통 UI/다운로드 배지",
  component: AppStoreBadge,
  args: { storeUrl: "https://apps.apple.com/" },
} satisfies Meta<typeof AppStoreBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const DownloadBadges: Story = {
  render: (args) => (
    <View className="flex-row items-center gap-2.5 bg-background p-4">
      <ChromeExtensionBadge />
      <AppStoreBadge {...args} />
    </View>
  ),
};
