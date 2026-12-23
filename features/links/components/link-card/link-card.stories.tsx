import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { mapActionCounts } from "@/features/home/lib/link-card-mapper";
import { getAiFailureCardStatus } from "@/features/links/lib/ai-failure-reason";
import type { Meta, StoryObj } from "@storybook/react-native";

import { LinkCard } from "./link-card";
import { LinkCardSkeleton } from "./link-card-skeleton";

import { ExternalLink, FolderOpen, Star, Trash2 } from "lucide-react-native/icons";

const SAMPLE_IMAGE = "https://picsum.photos/seed/arcalinki-card/640/360";
const contentFailure = getAiFailureCardStatus("CONTENT_BLOCKED");
const configurationFailure = getAiFailureCardStatus("APP_MODEL_UNAVAILABLE");

function HoverIconButton({
  icon,
  destructive,
}: {
  icon: typeof ExternalLink;
  destructive?: boolean;
}) {
  return (
    <Pressable className="size-7 items-center justify-center rounded-lg web:hover:bg-accent">
      <Icon
        as={icon}
        size={13}
        className={destructive ? "text-destructive" : "text-foreground"}
      />
    </Pressable>
  );
}

function StarBadge({ on }: { on: boolean }) {
  return (
    <View className="size-6 items-center justify-center rounded-full border border-border bg-card">
      <Icon
        as={Star}
        size={12}
        fill={on ? "currentColor" : "none"}
        className={on ? "text-warning" : "text-muted-foreground"}
      />
    </View>
  );
}

const meta = {
  title: "기능/링크/링크 카드",
  component: LinkCard,
  args: {
    domain: "velog.io",
    title: "TanStack Query v5 마이그레이션 정리",
    tags: ["React Query", "프론트엔드"],
    thumbnailUrl: SAMPLE_IMAGE,
    actionCounts: mapActionCounts({ open: 3, dueSoon: 1, overdue: 1, completed: 1 }),
  },
  decorators: [
    (Story) => (
      <View className="w-[260px] p-4">
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof LinkCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  name: "기본",
};

export const ReadOnly: Story = {
  name: "읽기 전용 링크 카드",
  args: {
    bodyHref: "/links/1",
    tags: [],
    thumbnailUrl: null,
    actionCounts: null,
  },
};

export const Video: Story = {
  name: "영상",
  args: {
    domain: "youtube.com",
    title: "Reanimated 3로 만드는 60fps 제스처 애니메이션",
    isVideo: true,
    bookmarkPinned: true,
    bookmarkHoverAction: <StarBadge on />,
  },
};

export const NoImage: Story = {
  name: "이미지 없음 (파비콘·도메인)",
  args: {
    thumbnailUrl: null,
    faviconUrl: "https://picsum.photos/seed/arcalinki-favicon/64/64",
    actionCounts: null,
  },
};

export const DomainOnly: Story = {
  name: "이미지·파비콘 없음",
  args: {
    domain: "notion.so",
    title: "2026 하반기 팀 온보딩 문서",
    thumbnailUrl: null,
    statusLabel: "AI 생성 중...",
    statusVariant: "progress",
    actionCounts: mapActionCounts({ open: 0, dueSoon: 0, overdue: 0, completed: 2 }),
  },
};

export const BrokenImage: Story = {
  name: "깨진 이미지",
  args: {
    domain: "brunch.co.kr",
    title: "기록하는 습관이 바꾼 것들",
    thumbnailUrl: "https://example.invalid/broken.jpg",
  },
};

export const AiFailure: Story = {
  name: "AI 정리 실패",
  render: (args) => (
    <View className="flex-row gap-2">
      <View className="w-[170px]">
        <LinkCard
          {...args}
          title="페이지 접근 차단"
          statusLabel={contentFailure.label}
          statusVariant={contentFailure.variant}
        />
      </View>
      <View className="w-[170px]">
        <LinkCard
          {...args}
          title="AI 연결 설정 오류"
          statusLabel={configurationFailure.label}
          statusVariant={configurationFailure.variant}
        />
      </View>
    </View>
  ),
  args: {
    thumbnailUrl: null,
    actionCounts: null,
  },
};

export const Hover: Story = {
  name: "와이드 호버 액션",
  args: {
    active: true,
    bookmarkHoverAction: <StarBadge on={false} />,
    trailingHoverActions: (
      <>
        <HoverIconButton icon={ExternalLink} />
        <HoverIconButton icon={FolderOpen} />
        <HoverIconButton
          destructive
          icon={Trash2}
        />
      </>
    ),
  },
};

export const LongContent: Story = {
  name: "긴 제목·많은 태그",
  args: {
    title:
      "expo/expo: An open-source framework for making universal native apps with React, which runs on Android, iOS, and the web",
    tags: ["Expo", "React Native", "크로스플랫폼", "오픈소스", "모바일", "웹"],
  },
};

export const LongTags: Story = {
  name: "긴 태그 말줄임",
  args: {
    tags: ["여행기", "가나다라마바사", "기록장"],
    actionCounts: mapActionCounts({ open: 3, dueSoon: 1, overdue: 1, completed: 0 }),
  },
};

export const Excerpt: Story = {
  name: "발췌 한 줄",
  args: {
    // Like the server's excerpt: at most 100 characters + "…".
    excerpt:
      "The v5 release removes the deprecated callbacks on useQuery and renames cacheTime to gcTime. Start…",
  },
};

export const SearchSnippet: Story = {
  name: "검색 문맥 (본문만 일치)",
  args: {
    domain: "brunch.co.kr",
    title: "제주 2박 3일 동쪽 일주 코스와 비용 정리",
    tags: ["제주", "여행코스"],
    actionCounts: null,
    excerpt: "제주 동쪽은 해안도로를 따라 짰다…",
    snippet: {
      text: "…도로를 따라 짰다. 공항에서 성산일출봉으로 이동할 때 1132번 도로를 타면 1시간 10분, 중간에 함덕해수욕장과 김녕 해변에 들러도 점심 전…",
      highlights: [{ start: 17, end: 22 }],
    },
    highlightQuery: "성산일출봉",
  },
};

export const SearchTitleMatch: Story = {
  name: "검색 제목 강조",
  args: {
    title: "성산일출봉 일출 시간표와 입장 마감 안내",
    domain: "visitjeju.net",
    tags: ["제주"],
    actionCounts: null,
    excerpt: "성산일출봉은 유네스코 세계자연유산으로 지정된 수성화산체로…",
    highlightQuery: "성산일출봉",
  },
};

export const Skeleton: Story = {
  name: "불러오는 중",
  render: () => <LinkCardSkeleton />,
};
