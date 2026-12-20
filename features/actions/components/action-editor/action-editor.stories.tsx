import * as React from "react";
import { View } from "react-native";

import {
  type ActionDraftEditorItem,
  ActionDraftListEditor,
} from "@/features/actions/components/action-draft-list-editor";
import { ActionErrorSummary } from "@/features/actions/components/action-error-summary";
import {
  PAST_REMINDER_ERROR,
  TITLE_REQUIRED_ERROR,
  countActionDraftErrors,
} from "@/features/actions/lib/action-schedule";
import type { Meta, StoryObj } from "@storybook/react-native";

const ALL_WEEKDAYS: ActionDraftEditorItem["selectedWeekdays"] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

function nextYearDate(month: number, day: number) {
  return { year: new Date().getFullYear() + 1, month, day };
}

function pastDate() {
  const date = new Date();
  date.setDate(date.getDate() - 2);
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

function draft(overrides: Partial<ActionDraftEditorItem>): ActionDraftEditorItem {
  return {
    id: "1",
    title: "",
    mode: "none",
    selectedWeekdays: ALL_WEEKDAYS,
    date: null,
    time: null,
    ...overrides,
  };
}

type ActionEditorStoryArgs = {
  initialActions: ActionDraftEditorItem[];
  initialOpenActionId?: ActionDraftEditorItem["id"] | null;
  check?: boolean;
  pickerMode?: "wide" | "mobile";
};

function updateAction(
  actions: ActionDraftEditorItem[],
  actionId: ActionDraftEditorItem["id"],
  patch: Partial<ActionDraftEditorItem>,
) {
  return actions.map((action) =>
    action.id === actionId ? { ...action, saveError: null, ...patch } : action,
  );
}

function ActionEditorStory({
  initialActions,
  initialOpenActionId = null,
  check = false,
  pickerMode = "wide",
}: ActionEditorStoryArgs) {
  const [actions, setActions] = React.useState(initialActions);
  const [openActionId, setOpenActionId] = React.useState(initialOpenActionId);

  return (
    <View className="gap-3">
      <ActionDraftListEditor
        check={check}
        showAddButton={!check}
        pickerMode={pickerMode}
        actions={actions}
        openActionId={openActionId}
        onOpenActionChange={setOpenActionId}
        onAddAction={() =>
          setActions((current) => [...current, draft({ id: `new-${current.length + 1}` })])
        }
        onChangeActionTitle={(id, title) =>
          setActions((current) => updateAction(current, id, { title, titleError: null }))
        }
        onChangeActionMode={(id, mode) =>
          setActions((current) =>
            updateAction(current, id, { mode, validationError: null, titleError: null }),
          )
        }
        onChangeActionWeekdays={(id, selectedWeekdays) =>
          setActions((current) =>
            updateAction(current, id, { selectedWeekdays, validationError: null }),
          )
        }
        onChangeActionDate={(id, date) =>
          setActions((current) => updateAction(current, id, { date, validationError: null }))
        }
        onChangeActionTime={(id, time) =>
          setActions((current) => updateAction(current, id, { time, validationError: null }))
        }
        onChangeActionDone={(id, done) =>
          setActions((current) => updateAction(current, id, { done }))
        }
        onRemoveAction={(id) =>
          setActions((current) => current.filter((action) => action.id !== id))
        }
      />
      <ActionErrorSummary count={countActionDraftErrors(actions)} />
    </View>
  );
}

const meta = {
  title: "기능/액션/액션 편집기",
  component: ActionEditorStory,
  args: {
    initialActions: [
      draft({ id: "a", title: "렌터카 예약 확인" }),
      draft({ id: "b", title: "숙소 2박 결제" }),
    ],
  },
  decorators: [
    (Story) => (
      <View className="max-w-xl bg-background p-4">
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof ActionEditorStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  name: "기본",
};

export const SaveRejected: Story = {
  name: "저장 거절",
  args: {
    check: true,
    initialActions: [
      draft({
        id: "rejected",
        title: "렌터카 예약 확인",
        saveError: "액션 저장을 실패했어요.",
      }),
      draft({ id: "other", title: "숙소 2박 결제" }),
    ],
  },
};

export const Once: Story = {
  name: "한 번 알림",
  args: {
    initialActions: [
      draft({
        id: "once",
        title: "렌터카 예약 확인",
        mode: "time",
        date: nextYearDate(11, 20),
        time: { hour: 9, minute: 0 },
      }),
    ],
    initialOpenActionId: "once",
  },
};

export const Repeat: Story = {
  name: "반복",
  args: {
    initialActions: [
      draft({
        id: "repeat",
        title: "항공권 가격 확인",
        mode: "recurring",
        selectedWeekdays: ["mon", "thu"],
        date: nextYearDate(12, 31),
        time: { hour: 8, minute: 0 },
      }),
    ],
    initialOpenActionId: "repeat",
  },
};

export const PastError: Story = {
  name: "지난 시각 오류",
  args: {
    initialActions: [
      draft({
        id: "past",
        title: "렌터카 예약 확인",
        mode: "time",
        date: pastDate(),
        time: { hour: 9, minute: 0 },
        validationError: PAST_REMINDER_ERROR,
      }),
    ],
    initialOpenActionId: "past",
  },
};

export const MissingTimeAndTitle: Story = {
  name: "제목 오류 + 시간 미정",
  args: {
    initialActions: [
      draft({
        id: "untitled",
        mode: "time",
        date: nextYearDate(11, 22),
        time: { hour: 10, minute: 0 },
        titleError: TITLE_REQUIRED_ERROR,
      }),
      draft({
        id: "missing",
        title: "숙소 2박 결제",
        mode: "time",
        date: nextYearDate(11, 21),
        validationError: "시간을 선택해주세요.",
      }),
    ],
    initialOpenActionId: "missing",
  },
};

export const FullTitle: Story = {
  name: "50자",
  args: {
    initialActions: [
      draft({
        id: "full",
        title:
          "공항 셔틀 첫차 시간과 렌터카 반납 장소, 주차 요금, 유류비까지 모두 한 번에 확인하기.",
      }),
      draft({
        id: "near",
        title: "공항 셔틀 첫차 시간과 렌터카 반납 장소, 주차 요금까지 미리 꼭 확인해 두기",
      }),
    ],
  },
};

export const DetailCheck: Story = {
  name: "완료 체크 (상세)",
  parameters: {
    docs: {
      description: {
        story: "상세 편집 줄은 보기 카드와 같은 둥근 완료 체크박스를 맨 앞에 둔다.",
      },
    },
  },
  args: {
    check: true,
    initialActions: [
      draft({
        id: "open",
        title: "렌터카 예약 확인",
        mode: "time",
        date: nextYearDate(11, 20),
        time: { hour: 9, minute: 0 },
      }),
      draft({
        id: "repeat",
        title: "항공권 가격 확인",
        mode: "recurring",
        selectedWeekdays: ["mon", "thu"],
        date: nextYearDate(12, 31),
        time: { hour: 8, minute: 0 },
      }),
      draft({ id: "done", title: "숙소 2박 결제", done: true }),
    ],
    initialOpenActionId: "open",
  },
};
