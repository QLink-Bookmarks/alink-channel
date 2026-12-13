export type ShowcasePlatform = "phone" | "web" | "extension";
export type ShowcaseCrop = readonly [x: number, y: number, width: number, height: number];

export type ShowcaseMedia = {
  still: number;
  webm: number;
  mp4: number;
  label: string;
  crop?: ShowcaseCrop;
  wideCrop?: ShowcaseCrop;
  keepCrop?: boolean;
};

export type ShowcaseScene = Record<ShowcasePlatform, ShowcaseMedia> & {
  id: string;
  title: string;
  description: string;
  background: string;
  circle: string;
};

export const SHOWCASE_SCENES: readonly ShowcaseScene[] = [
  {
    id: "archive",
    title: "Archive",
    description: "흩어지는 링크, 어디서든 간단하게 에이링크로 아카이브",
    background: "#E9ECF3",
    circle: "#AEB8D4",
    extension: {
      still: require("@/assets/landing/showcase/extension/archive/archive-1-form.png"),
      webm: require("@/assets/landing/showcase/extension/archive/archive-3-save-flow.webm"),
      mp4: require("@/assets/landing/showcase/extension/archive/archive-3-save-flow.mp4"),
      crop: [320, 280, 693, 520],
      wideCrop: [280, 290, 816, 510],
      label: "YouTube 영상 페이지에서 에이링크 익스텐션 저장 폼을 연 데스크톱 화면",
    },
    web: {
      still: require("@/assets/landing/showcase/web/archive/archive-1-form.png"),
      webm: require("@/assets/landing/showcase/web/archive/archive-3-save-flow.webm"),
      mp4: require("@/assets/landing/showcase/web/archive/archive-3-save-flow.mp4"),
      crop: [220, 84, 843, 632],
      label: "웹앱의 새 링크 추가 창에 YouTube 영상 주소와 제목, 영상 폴더가 채워진 데스크톱 화면",
    },
    phone: {
      still: require("@/assets/landing/showcase/ios/archive/archive-1-form.png"),
      webm: require("@/assets/landing/showcase/ios/archive/archive-3-save-flow.webm"),
      mp4: require("@/assets/landing/showcase/ios/archive/archive-3-save-flow.mp4"),
      label: "iPhone에서 공유로 연 에이링크 저장 폼",
    },
  },
  {
    id: "ask",
    title: "Ask",
    description: "잊고 있던 링크, 기억나는 키워드로 간편하게 검색",
    background: "#EEE6FB",
    circle: "#C4A9EE",
    extension: {
      still: require("@/assets/landing/showcase/extension/ask/ask-2-results.png"),
      webm: require("@/assets/landing/showcase/extension/ask/ask-3-search-flow.webm"),
      mp4: require("@/assets/landing/showcase/extension/ask/ask-3-search-flow.mp4"),
      crop: [720, 270, 560, 420],
      label: "읽던 글 위에서 익스텐션 검색으로 북마크를 찾은 두 결과",
    },
    web: {
      still: require("@/assets/landing/showcase/web/ask/ask-2-results.png"),
      webm: require("@/assets/landing/showcase/web/ask/ask-3-search-flow.webm"),
      mp4: require("@/assets/landing/showcase/web/ask/ask-3-search-flow.mp4"),
      crop: [300, 200, 680, 510],
      label: "웹앱 검색에서 북마크로 찾은 두 결과",
    },
    phone: {
      still: require("@/assets/landing/showcase/ios/ask/ask-2-results.png"),
      webm: require("@/assets/landing/showcase/ios/ask/ask-3-search-flow.webm"),
      mp4: require("@/assets/landing/showcase/ios/ask/ask-3-search-flow.mp4"),
      label: "iPhone 검색에서 북마크로 찾은 두 결과",
    },
  },
  {
    id: "action",
    title: "Action",
    description: "액션과 알림을 더해 저장을 넘어 행동으로",
    background: "#FCEFDE",
    circle: "#F2C889",
    extension: {
      still: require("@/assets/landing/showcase/extension/action/action-1-reminder.png"),
      webm: require("@/assets/landing/showcase/extension/action/action-4-action-flow.webm"),
      mp4: require("@/assets/landing/showcase/extension/action/action-4-action-flow.mp4"),
      crop: [700, 380, 560, 420],
      wideCrop: [680, 425, 600, 375],
      keepCrop: true,
      label: "익스텐션에서 액션 제목과 12월 14일 오전 10시 알림을 입력한 데스크톱 화면",
    },
    web: {
      still: require("@/assets/landing/showcase/web/action/action-1-detail.png"),
      webm: require("@/assets/landing/showcase/web/action/action-2-detail-flow.webm"),
      mp4: require("@/assets/landing/showcase/web/action/action-2-detail-flow.mp4"),
      crop: [846, 450, 434, 326],
      label: "웹앱 상세에 메모, 액션, 12/14 10:00 알림이 보이는 데스크톱 화면",
    },
    phone: {
      still: require("@/assets/landing/showcase/ios/action/action-3-adding.png"),
      webm: require("@/assets/landing/showcase/ios/action/action-4-add-flow.webm"),
      mp4: require("@/assets/landing/showcase/ios/action/action-4-add-flow.mp4"),
      label: "iPhone 상세에서 액션과 12/14 10:00 알림을 입력한 화면",
    },
  },
];
