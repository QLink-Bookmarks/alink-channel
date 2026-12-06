import * as React from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { ToastViewport } from "@/components/ui/toast-viewport";
import { useToastStore } from "@/stores/toast-store";
import type { Meta, StoryObj } from "@storybook/react-native";

const notices = {
  success: { title: "링크가 복사됐어요.", variant: "success" },
  info: {
    title: "AI 제공자가 필요해요",
    description: "사용할 AI 제공자를 먼저 선택해주세요.",
    variant: "info",
  },
  error: {
    title: "새로고침에 실패했어요.",
    description: "잠시 후 다시 시도해주세요.",
    variant: "error",
  },
  action: {
    title: "링크가 복사됐어요.",
    variant: "success",
    actionLabel: "이동",
    onAction: () => {},
  },
} as const;

function ToastViewportStory({ initialStack = false }: { initialStack?: boolean }) {
  const showToast = useToastStore((state) => state.showToast);
  const dismissAllToasts = useToastStore((state) => state.dismissAllToasts);
  const handleStack = React.useCallback(() => {
    showToast(notices.info);
    showToast(notices.action);
    showToast(notices.error);
  }, [showToast]);

  React.useEffect(() => {
    if (initialStack) handleStack();
    return dismissAllToasts;
  }, [dismissAllToasts, handleStack, initialStack]);

  return (
    <GestureHandlerRootView className="min-h-96 flex-1 bg-background">
      <View className="flex-row flex-wrap gap-2 p-4">
        <Button onPress={() => showToast(notices.success)}>
          <Text>성공</Text>
        </Button>
        <Button onPress={() => showToast(notices.info)}>
          <Text>안내</Text>
        </Button>
        <Button onPress={() => showToast(notices.error)}>
          <Text>실패</Text>
        </Button>
        <Button onPress={() => showToast(notices.action)}>
          <Text>후속 동작</Text>
        </Button>
        <Button onPress={handleStack}>
          <Text>겹쳐 쌓기</Text>
        </Button>
        <Button
          variant="outline"
          onPress={dismissAllToasts}
        >
          <Text>모두 닫기</Text>
        </Button>
      </View>
      {process.env.EXPO_PUBLIC_STORYBOOK_ENABLED !== "true" ? <ToastViewport /> : null}
    </GestureHandlerRootView>
  );
}

const meta = {
  title: "공통 UI/토스트 뷰포트",
  component: ToastViewportStory,
} satisfies Meta<typeof ToastViewportStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const StackDemo: Story = {
  name: "겹쳐 쌓기",
  args: { initialStack: true },
};
