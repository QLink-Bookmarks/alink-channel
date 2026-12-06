import { View } from "react-native";

import type { ToastVariant } from "@/stores/toast-store";
import type { Meta, StoryObj } from "@storybook/react-native";

import { Toast } from "./toast";

const variants: ToastVariant[] = ["success", "error", "info"];

const meta = {
  title: "공통 UI/토스트",
  component: Toast,
  args: {
    variant: "info",
    title: "제목을 입력해주세요.",
    testID: "toast-card",
    onDismiss: () => {},
  },
  argTypes: {
    variant: { control: "select", options: variants },
    title: { control: "text" },
    description: { control: "text" },
  },
  decorators: [
    (Story) => (
      <View className="gap-3 bg-background p-4">
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof Toast>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  name: "종류",
  render: (args) => (
    <View className="gap-3">
      <Toast
        {...args}
        variant="success"
        title="링크가 복사됐어요."
      />
      <Toast
        {...args}
        variant="error"
        title="새로고침에 실패했어요."
        description="잠시 후 다시 시도해주세요."
      />
      <Toast
        {...args}
        variant="info"
        title="AI 제공자가 필요해요"
        description="사용할 AI 제공자를 먼저 선택해주세요."
      />
    </View>
  ),
};

export const WithAction: Story = {
  name: "후속 동작",
  args: {
    variant: "success",
    title: "링크가 복사됐어요.",
    actionLabel: "이동",
    onAction: () => {},
  },
};

export const LongMessageWithAction: Story = {
  name: "긴 문구와 후속 동작",
  args: {
    variant: "info",
    title: "복사한 링크가 저장된 폴더에서 다른 링크도 계속 확인할 수 있어요.",
    actionLabel: "이동",
    onAction: () => {},
  },
};
