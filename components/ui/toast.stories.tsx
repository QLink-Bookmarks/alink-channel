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

export const TextLimits: Story = {
  name: "긴 제목과 설명",
  render: (args) => (
    <View className="gap-3">
      <Toast
        {...args}
        variant="error"
        title="서버에서 보낸 긴 오류 문구가 여기 표시돼요. 현재 이 링크의 원본 페이지에 연결할 수 없으며, 원본을 다시 요청해도 응답이 없습니다. 잠시 후 원본 페이지에서 접근 권한이 있는지 확인하고 다시 시도해주세요. 같은 문제가 계속되면 작업 중이던 링크를 닫고 목록에서 다시 열어주세요."
      />
      <Toast
        {...args}
        title="상세한 안내"
        description="선택한 폴더가 변경되었어요. 이 링크를 다시 열면 새 폴더의 위치와 이름을 확인할 수 있어요. 링크를 열기 전에 목록에서 찾으려면 검색창에 제목을 입력하거나 폴더의 최근 추가 목록을 살펴보세요. 찾는 링크가 여러 개라면 하나씩 열어 제목과 원본 주소를 확인해주세요."
        actionLabel="이동"
        onAction={() => {}}
      />
    </View>
  ),
};
