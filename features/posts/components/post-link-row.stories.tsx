import { View } from "react-native";

import type { Meta, StoryObj } from "@storybook/react-native";

import { PostLinkRow } from "./post-link-row";

const meta = {
  title: "기능/게시글/공지 링크",
  component: PostLinkRow,
  args: {
    label: "아카링키",
    url: "https://archivelink.app/",
  },
  decorators: [
    (Story) => (
      <View className="w-full max-w-sm bg-background p-4">
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof PostLinkRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Basic: Story = { name: "기본" };

export const LongTitleWithFallback: Story = {
  name: "긴 제목과 기본 링크 아이콘",
  args: {
    label: "화면이 좁아도 주소는 그대로 열리고 한 줄에서 끝이 생략되는 긴 공지 링크 제목입니다.",
    url: "https://example.invalid/",
  },
};
