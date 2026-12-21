import { View } from "react-native";

import type { Meta, StoryObj } from "@storybook/react-native";

import { ActionItem } from "./action-item";

import { useArgs } from "storybook/preview-api";

const meta = {
  title: "기능/액션/액션 항목",
  component: ActionItem,
  args: {
    text: "ArcaLinki 테마 토큰 검토",
    badge: "오늘",
    visibility: "public",
    done: false,
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <ActionItem
        {...args}
        onToggle={(done) => updateArgs({ done })}
      />
    );
  },
  decorators: [
    (Story) => (
      <View className="max-w-md gap-3 p-4">
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof ActionItem>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  name: "기본",
};

export const ReadOnly: Story = {
  name: "읽기 전용 액션",
  render: (args) => (
    <>
      <ActionItem
        {...args}
        variant="display"
        readOnly
      />
      <ActionItem
        {...args}
        variant="display"
        readOnly
        done
        text="기록을 팀에 공유하기"
      />
    </>
  ),
};

export const Display: Story = {
  name: "액션 카드",
  render: (args) => (
    <>
      <ActionItem
        {...args}
        variant="display"
        text="useInfiniteQuery 적용 범위 정리"
        reminderLabel="10/29 23:00"
        linkUrl="https://velog.io/@devkim/tanstack-query-v5"
        linkTitle="TanStack Query v5 마이그레이션 정리"
        linkThumbnailUrl="https://picsum.photos/seed/arcalinki-action/64/64"
      />
      <ActionItem
        {...args}
        variant="display"
        text="매주 회고 정리"
        reminderLabel="매주 월·목 오전 8:00 · 12월 31일까지"
        scheduleKind="repeat"
        linkUrl="https://velog.io/@devkim/tanstack-query-v5"
        linkTitle="TanStack Query v5 마이그레이션 정리"
      />
      <ActionItem
        {...args}
        variant="display"
        text="아침 스트레칭"
        reminderLabel="매일 오전 7:30"
        scheduleKind="repeat"
      />
      <ActionItem
        {...args}
        variant="display"
        overdue
        text="토요일 2시 방문"
        reminderLabel="10/25 14:00 (지남)"
        linkUrl="https://www.instagram.com/reel/C9seongsu"
        linkTitle="성수동 카페 투어 5곳"
      />
      <ActionItem
        {...args}
        variant="display"
        done
        text="queryKey 규칙 팀에 공유"
        reminderLabel="10/24 10:00"
        linkUrl="https://velog.io/@devkim/tanstack-query-v5"
        linkTitle="TanStack Query v5 마이그레이션 정리"
      />
    </>
  ),
};

export const States: Story = {
  name: "상태",
  render: (args) => (
    <>
      <ActionItem {...args} />
      <ActionItem
        {...args}
        done
        text="완료된 액션"
      />
      <ActionItem
        {...args}
        overdue
        badge="기한 초과"
        text="기한이 지난 액션"
      />
    </>
  ),
};
