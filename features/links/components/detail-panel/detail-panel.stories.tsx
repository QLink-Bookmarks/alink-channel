import { View } from "react-native";

import type { LinkDetail, PublicLinkDetail } from "@/features/links/types";
import type { Meta, StoryObj } from "@storybook/react-native";

import { DetailPanel } from "./detail-panel";

import { useArgs } from "storybook/preview-api";

type DetailPanelStoryArgs = {
  open: boolean;
  detail: LinkDetail | PublicLinkDetail;
  mode?: "inline" | "overlay";
  notFound?: boolean;
};

function DetailPanelStory({
  open,
  detail,
  mode,
  notFound,
  onOpenChange,
}: DetailPanelStoryArgs & { onOpenChange: (open: boolean) => void }) {
  return (
    <DetailPanel
      detail={detail}
      open={open}
      mode={mode}
      notFound={notFound}
      className="flex"
      onOpenChange={onOpenChange}
    />
  );
}

const meta = {
  title: "기능/링크/상세 패널",
  parameters: {
    docs: {
      description: {
        component: "와이드뷰 전용 링크 상세 패널이다. md 이상에서 사용한다.",
      },
    },
  },
  args: {
    open: true,
    detail: {
      access: "MEMBER",
      id: 1,
      isPublic: false,
      url: "https://qlink.app/reference",
      title: "ArcaLinki 컴포넌트 시스템",
      thumbnailUrl: "https://picsum.photos/seed/arcalinki-detail/640/360",
      faviconUrl: null,
      isVideo: false,
      isFavorite: false,
      summary: "저장한 링크의 요약, 태그, 액션을 확인하는 상세 미리보기다.",
      status: "A",
      workModel: "gemini-2.5-flash",
      content: {
        excerpt:
          "컴포넌트 시스템은 토큰, 기본 요소, 화면 조각 순서로 쌓는다. 각 층은 아래 층만 쓴다…",
        isPending: false,
      },
      tags: ["레퍼런스", "디자인"],
      memo: "와이드 상세 패널 스토리북용 메모다.",
      sourceType: "INPUT",
      createdAt: "2026-05-24T00:00:00.000Z",
      folderId: 1,
      folderName: "레퍼런스",
      actions: [
        { id: 1, title: "레퍼런스 정리", reminderAt: "2026-05-20T09:00:00.000Z" },
        {
          id: 3,
          title: "주간 회고에 올리기",
          repeatDays: ["MON", "THU"],
          repeatTime: "08:00",
          repeatUntil: "2099-12-31T14:59:59.999Z",
        },
        { id: 2, title: "팀에 공유", completedAt: "2026-05-21T09:00:00.000Z" },
      ],
    },
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <DetailPanelStory
        {...args}
        onOpenChange={(open) => updateArgs({ open })}
      />
    );
  },
  decorators: [
    (Story) => (
      <View className="h-[800px] flex-row justify-end p-4">
        <Story />
      </View>
    ),
  ],
} satisfies Meta<DetailPanelStoryArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  name: "기본",
  args: {
    mode: "overlay",
  },
};

export const MaxWidthInline: Story = {
  name: "최대 너비 인라인",
  args: {
    mode: "inline",
  },
};

export const NoImage: Story = {
  name: "대표 이미지 없음",
  args: {
    mode: "overlay",
    detail: {
      access: "MEMBER",
      id: 2,
      isPublic: false,
      url: "https://www.notion.so/team/onboarding",
      title: "2026 하반기 팀 온보딩 문서",
      thumbnailUrl: null,
      faviconUrl: null,
      isVideo: false,
      isFavorite: true,
      tags: [],
      sourceType: "INPUT",
      createdAt: "2026-05-24T00:00:00.000Z",
      actions: [],
    },
  },
};

export const Overlay: Story = {
  name: "오버레이",
  args: {
    mode: "overlay",
  },
};

export const PublicReadOnly: Story = {
  name: "공개 링크 읽기",
  args: {
    mode: "inline",
    detail: {
      access: "PUBLIC",
      id: 4,
      url: "https://visitjeju.net/kr/detail/view",
      title: "성산일출봉 일출 시간표와 입장 마감 안내",
      folderId: 1,
      folderName: "제주 산책 기록",
      folderEmoji: "🗺️",
      thumbnailUrl: null,
      faviconUrl: null,
      isVideo: false,
      content: { excerpt: "일출을 볼 수 있는 전망대와 탐방로 시간표를 소개해요…" },
      actions: null,
    },
  },
};

export const NotFound: Story = {
  name: "없는 링크 (닫기 버튼)",
  args: {
    mode: "overlay",
    notFound: true,
  },
};

export const AiInProgress: Story = {
  name: "AI 생성 중 (요약 없음)",
  args: {
    mode: "overlay",
    detail: {
      access: "MEMBER",
      id: 3,
      isPublic: false,
      url: "https://visitjeju.net/kr/detail/view",
      title: "성산일출봉 일출 시간표와 입장 마감 안내",
      thumbnailUrl: null,
      faviconUrl: null,
      isVideo: false,
      isFavorite: false,
      status: "G",
      tags: [],
      sourceType: "INPUT",
      createdAt: "2026-05-24T00:00:00.000Z",
      actions: [],
    },
  },
};

export const AiFailure: Story = {
  name: "AI 정리 실패 사유와 모델",
  args: {
    mode: "overlay",
    detail: {
      ...meta.args.detail,
      status: "F",
      summary: null,
      aiFailure: { reason: "CONTENT_BLOCKED", providerId: 1 },
    },
  },
};
