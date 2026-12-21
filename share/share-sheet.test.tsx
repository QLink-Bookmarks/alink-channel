import * as React from "react";

import type { AiProviderWithModels } from "@/features/ai/types";
import type { Folder } from "@/features/folders/types";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

import {
  createSharedFolder,
  createSharedLink,
  fetchFolders,
  fetchProviderModels,
  hasAuth,
  isDuplicateFolderError,
  requestSharedAiSummary,
} from "./share-api";
import * as shareLinkInfo from "./share-link-info";
import { ShareSheet } from "./share-sheet";
import { FACE_FALLBACK_MS, ShareSheetFrame } from "./share-sheet-frame";

import { close, openHostApp } from "expo-share-extension";

/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require */
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
let mockReducedMotion = false;
jest.mock("react-native-reanimated", () => ({
  ...require("react-native-reanimated/mock"),
  useReducedMotion: () => mockReducedMotion,
}));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-gesture-handler", () => {
  const { View } = require("react-native");
  const chain = () => {
    const gesture: Record<string, unknown> = {};
    for (const key of [
      "enabled",
      "activeOffsetY",
      "blocksExternalGesture",
      "failOffsetX",
      "maxPointers",
      "minDistance",
      "onTouchesDown",
      "onUpdate",
      "onEnd",
      "onFinalize",
      "withRef",
    ]) {
      gesture[key] = () => gesture;
    }
    return gesture;
  };
  return {
    Gesture: { Pan: chain },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    GestureHandlerRootView: View,
  };
});
/* eslint-enable @typescript-eslint/no-require-imports */

jest.mock("expo-share-extension", () => ({ close: jest.fn(), openHostApp: jest.fn() }));
jest.mock("./share-api", () => ({
  createSharedFolder: jest.fn(),
  createSharedLink: jest.fn(),
  fetchFolders: jest.fn(),
  fetchProviderModels: jest.fn(),
  hasAuth: jest.fn(),
  isDuplicateFolderError: jest.fn(),
  requestSharedAiSummary: jest.fn(),
  uploadSharedPreviewImage: jest.fn(),
}));

const mockCreateSharedLink = jest.mocked(createSharedLink);
const mockCreateSharedFolder = jest.mocked(createSharedFolder);
const mockIsDuplicateFolderError = jest.mocked(isDuplicateFolderError);
const mockRequestSharedAiSummary = jest.mocked(requestSharedAiSummary);
const mockFetchFolders = jest.mocked(fetchFolders);
const mockFetchProviderModels = jest.mocked(fetchProviderModels);
const mockHasAuth = jest.mocked(hasAuth);
const mockClose = jest.mocked(close);
const mockOpenHostApp = jest.mocked(openHostApp);

const SHARED_URL = "https://www.jejutrail.kr/hallasan";
const FAILURE_MESSAGE = "저장에 실패했어요. 잠시 후 다시 시도해주세요";
const FOLDER_NAME = "새 폴더 이름";
const CREATE_FOLDER_FAILURE = "폴더 생성에 실패했어요. 잠시 후 다시 시도해주세요.";
const DUPLICATE_FOLDER_NAME = "같은 이름의 폴더가 이미 있어요";
const PREPROCESSING = {
  title: "한라산 성판악 코스 완벽 가이드",
  url: SHARED_URL,
  meta: { "og:title": "사이트 기본 제목" },
};

function folder(id: number, name: string, emoji: string | null, isShared = false): Folder {
  return {
    id,
    name,
    emoji,
    isShared,
    isPublic: false,
    shareCounts: 0,
    linkCounts: 0,
    myLinkCounts: 0,
  };
}

const FOLDERS: Folder[] = [
  folder(1, "읽을거리", "📚"),
  folder(2, "제주 여행", "✈️"),
  folder(100, "가족 여행", "🧳", true),
];

const PROVIDERS: AiProviderWithModels[] = [
  {
    providerId: 1,
    providerType: "GEMINI",
    models: [{ id: 12, model: "gemini", priority: 1, userProviderId: 101 }],
  },
  {
    providerId: 2,
    providerType: "OPENAI",
    models: [{ id: 21, model: "gpt", priority: 1, userProviderId: 201 }],
  },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

function passFaceFallback() {
  act(() => {
    jest.advanceTimersByTime(FACE_FALLBACK_MS);
  });
}

async function renderReady(props: Partial<React.ComponentProps<typeof ShareSheet>> = {}) {
  render(
    <ShareSheet
      preprocessingResults={PREPROCESSING}
      url={SHARED_URL}
      {...props}
    />,
  );
  await flush();
  await flush();
  passFaceFallback();
}

beforeEach(() => {
  mockReducedMotion = false;
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockHasAuth.mockResolvedValue(true);
  mockFetchFolders.mockResolvedValue(FOLDERS);
  mockFetchProviderModels.mockResolvedValue(PROVIDERS);
  mockCreateSharedFolder.mockResolvedValue(99);
  mockIsDuplicateFolderError.mockReturnValue(false);
  mockCreateSharedLink.mockResolvedValue({} as Awaited<ReturnType<typeof createSharedLink>>);
  mockRequestSharedAiSummary.mockResolvedValue(
    {} as Awaited<ReturnType<typeof requestSharedAiSummary>>,
  );
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("ShareSheetFrame", () => {
  it("uses the host layout height as soon as the container is laid out", () => {
    const onAvailableHeightChange = jest.fn();
    render(
      <ShareSheetFrame
        contentHeight={200}
        hasRoundedCorners
        isCompleting={false}
        isDismissEnabled
        isReducedMotion={false}
        isSwipeEnabled
        onAvailableHeightChange={onAvailableHeightChange}
        onDismiss={jest.fn()}
      >
        <></>
      </ShareSheetFrame>,
    );

    expect(screen.queryByTestId("share-sheet")).toBeNull();

    fireEvent(screen.root, "layout", { nativeEvent: { layout: { height: 335 } } });

    expect(onAvailableHeightChange).toHaveBeenLastCalledWith(335);
    expect(screen.getByTestId("share-sheet")).toBeTruthy();

    fireEvent(screen.root, "layout", { nativeEvent: { layout: { height: 392 } } });

    expect(onAvailableHeightChange).toHaveBeenLastCalledWith(392);
  });
});

describe("ShareSheet", () => {
  it("shows and saves the document title ahead of the Open Graph title", async () => {
    await renderReady();

    expect(screen.getByText(PREPROCESSING.title)).toBeTruthy();
    fireEvent.press(screen.getByText("저장"));
    await flush();

    expect(mockCreateSharedLink).toHaveBeenCalledWith(
      expect.objectContaining({ title: PREPROCESSING.title }),
    );
  });

  it.each([
    { ogTitle: "Open Graph title", title: "Open Graph title" },
    { ogTitle: " ", title: "Twitter title" },
  ])("uses $title when the document title is blank", async ({ ogTitle, title }) => {
    await renderReady({
      preprocessingResults: {
        title: " ",
        meta: { "og:title": ogTitle, "twitter:title": "Twitter title" },
      },
    });

    expect(screen.getByText(title)).toBeTruthy();
  });

  it("keeps the fetched title and image for a URL shared without browser preprocessing", async () => {
    const request = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(`
        <title>Document title</title>
        <meta name="twitter:title" content="Fetched title">
        <meta property="og:image" content="/preview.jpg">
      `),
    );
    const thumbnailUrl = "https://cdn.example.com/preview.jpg";
    const storeThumbnail = jest
      .spyOn(shareLinkInfo, "storeSharedThumbnail")
      .mockResolvedValue(thumbnailUrl);
    await renderReady({ url: undefined, text: SHARED_URL, preprocessingResults: undefined });

    expect(request).toHaveBeenCalledWith(SHARED_URL, expect.anything());
    expect(screen.getByText("Fetched title")).toBeTruthy();
    fireEvent.press(screen.getByText("저장"));
    await flush();

    expect(storeThumbnail).toHaveBeenCalledWith(SHARED_URL, [
      "https://www.jejutrail.kr/preview.jpg",
    ]);
    expect(mockCreateSharedLink).toHaveBeenCalledWith({
      url: SHARED_URL,
      title: "Fetched title",
      folderId: null,
      thumbnailUrl,
    });
  });

  it("shows the link, 미분류 folder, AI 정리 옵션 row with 액션 자동 추가 off, hint and both buttons once loaded", async () => {
    await renderReady();

    expect(screen.getByText("한라산 성판악 코스 완벽 가이드")).toBeTruthy();
    expect(screen.getByText("jejutrail.kr")).toBeTruthy();
    expect(screen.getByLabelText("폴더, 미분류")).toBeTruthy();
    expect(screen.getByText("AI 정리 옵션")).toBeTruthy();
    expect(screen.getByRole("button", { name: "AI 제공자, Gemini" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: false })).toBeTruthy();
    expect(screen.queryByText("AI 옵션")).toBeNull();
    expect(screen.queryByText("GEMINI")).toBeNull();
    expect(screen.getByText("미분류면 AI가 알맞은 폴더에 넣어요")).toBeTruthy();
    expect(screen.getByText("저장")).toBeTruthy();
    expect(screen.getByText("AI 정리")).toBeTruthy();
    expect(screen.getByText("그대로 보관", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("요약·태그까지 정리", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows the sheet after the fallback delay even when no layout is ever measured", async () => {
    render(
      <ShareSheet
        preprocessingResults={PREPROCESSING}
        url={SHARED_URL}
      />,
    );
    await flush();
    await flush();

    expect(screen.getByText("저장", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("저장")).toBeNull();

    act(() => {
      jest.advanceTimersByTime(FACE_FALLBACK_MS - 1);
    });
    expect(screen.queryByText("저장")).toBeNull();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.getByText("저장")).toBeTruthy();
  });

  it("ignores presses while folders and providers are still loading", async () => {
    const folders = deferred<Folder[]>();
    mockFetchFolders.mockReturnValue(folders.promise);
    render(
      <ShareSheet
        preprocessingResults={PREPROCESSING}
        url={SHARED_URL}
      />,
    );
    await flush();
    passFaceFallback();

    fireEvent.press(screen.getByText("저장"));
    fireEvent.press(screen.getByText("AI 정리"));
    fireEvent.press(screen.getByRole("button", { name: "AI 제공자", disabled: true }));
    fireEvent.press(screen.getByRole("switch", { name: "액션 자동 추가", disabled: true }));
    await flush();

    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: false })).toBeTruthy();
    expect(mockCreateSharedLink).not.toHaveBeenCalled();
    expect(mockRequestSharedAiSummary).not.toHaveBeenCalled();
  });

  it("saves to 미분류, shows the completion and closes once it finishes", async () => {
    const request = deferred<Awaited<ReturnType<typeof createSharedLink>>>();
    mockCreateSharedLink.mockReturnValue(request.promise);
    await renderReady();

    fireEvent.press(screen.getByText("저장"));
    await flush();

    expect(screen.getByText("보내는 중", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "저장", busy: true })).toBeTruthy();
    expect(mockCreateSharedLink).toHaveBeenCalledWith({
      url: SHARED_URL,
      title: "한라산 성판악 코스 완벽 가이드",
      folderId: null,
      thumbnailUrl: null,
    });

    await act(async () => {
      request.resolve({} as Awaited<ReturnType<typeof createSharedLink>>);
    });
    await flush();

    expect(within(screen.getByTestId("share-sheet")).getByLabelText("저장됨")).toBeTruthy();
    expect(screen.queryByLabelText("폴더, 미분류")).toBeNull();
    expect(screen.getByLabelText("폴더, 미분류", { includeHiddenElements: true })).toBeTruthy();
    expect(mockClose).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(2249);
    });
    expect(mockClose).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("plays the reduced-motion completion on the sheet and closes sooner", async () => {
    mockReducedMotion = true;
    await renderReady();

    fireEvent.press(screen.getByText("저장"));
    await flush();
    await flush();

    expect(within(screen.getByTestId("share-sheet")).getByLabelText("저장됨")).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1200);
    });
    expect(mockClose).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("returns from the folder picker with the chosen folder and saves AI results into it", async () => {
    await renderReady();

    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    expect(screen.getByLabelText("내 폴더 목록")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("✈️ 제주 여행"));

    expect(screen.getByLabelText("폴더, 제주 여행")).toBeTruthy();
    expect(screen.queryByText("미분류면 AI가 알맞은 폴더에 넣어요")).toBeNull();

    fireEvent.press(screen.getByText("AI 정리"));
    await flush();

    expect(mockRequestSharedAiSummary).toHaveBeenCalledWith({
      url: SHARED_URL,
      title: "한라산 성판악 코스 완벽 가이드",
      folderId: 2,
      userProviderId: 101,
      modelId: 12,
      generateAction: false,
      thumbnailUrl: null,
    });
  });

  it("keeps the selection when going back and shows the hint again for 미분류", async () => {
    await renderReady();

    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.press(screen.getByLabelText("뒤로"));
    expect(screen.getByLabelText("폴더, 미분류")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.press(screen.getByLabelText("✈️ 제주 여행"));
    expect(screen.queryByText("미분류면 AI가 알맞은 폴더에 넣어요")).toBeNull();

    fireEvent.press(screen.getByLabelText("폴더, 제주 여행"));
    fireEvent.press(screen.getByLabelText("미분류"));
    expect(screen.getByText("미분류면 AI가 알맞은 폴더에 넣어요")).toBeTruthy();
  });

  it("creates and selects the first folder without saving the link", async () => {
    mockFetchFolders.mockResolvedValue([]);
    await renderReady();

    fireEvent.press(screen.getByLabelText("폴더, 미분류"));

    expect(screen.getByLabelText("미분류")).toBeTruthy();
    expect(screen.getByRole("button", { name: "내 폴더에 폴더 추가" })).toBeTruthy();
    expect(screen.queryByText("공유 폴더")).toBeNull();

    openFolderInput();
    fireEvent.changeText(screen.getByPlaceholderText(FOLDER_NAME), "한글 자료");
    fireEvent.press(screen.getByRole("button", { name: "폴더 만들기" }));
    await flush();
    expect(mockCreateSharedFolder).toHaveBeenCalledWith("한글 자료");
    expect(mockCreateSharedLink).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText("폴더, 한글 자료"));
    expect(screen.getByRole("radio", { name: "한글 자료", checked: true })).toBeTruthy();
    expect(screen.queryByPlaceholderText(FOLDER_NAME)).toBeNull();
    fireEvent.press(screen.getByLabelText("뒤로"));
    fireEvent.press(screen.getByText("저장"));
    await flush();
    expect(mockCreateSharedLink).toHaveBeenCalledWith(expect.objectContaining({ folderId: 99 }));
  });

  function openFolderInput() {
    fireEvent.press(screen.getByRole("button", { name: "내 폴더에 폴더 추가" }));
    return screen.getByPlaceholderText(FOLDER_NAME);
  }

  function submitFolderInput(text: string) {
    fireEvent(screen.getByPlaceholderText(FOLDER_NAME), "submitEditing", { nativeEvent: { text } });
  }

  it("opens a folded personal section and accepts a Korean name up to the server limit", async () => {
    await renderReady();
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.press(screen.getByLabelText("공유 폴더 펼치기"));
    expect(screen.queryByLabelText("공유 폴더에 폴더 추가")).toBeNull();
    const input = openFolderInput();
    expect(screen.getByLabelText("공유 폴더 펼치기")).toBeTruthy();
    expect(input.props.autoFocus).toBe(true);
    fireEvent.changeText(input, "  ");
    expect(screen.getByRole("button", { name: "폴더 만들기", disabled: true })).toBeTruthy();
    submitFolderInput("  ");
    expect(mockCreateSharedFolder).not.toHaveBeenCalled();
    const prefix = "가".repeat(99);
    fireEvent.changeText(input, prefix + "바");
    fireEvent.changeText(input, prefix + "받나");
    expect(screen.getByDisplayValue(prefix + "받")).toBeTruthy();
    submitFolderInput(prefix + "받");
    await flush();
    expect(mockCreateSharedFolder).toHaveBeenCalledWith(prefix + "받");
    expect(screen.getByLabelText(`폴더, ${prefix}받`)).toBeTruthy();
  });

  it("resets and refocuses the input after a 101st character leaves the 100-character draft unchanged", async () => {
    await renderReady();
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    const name = "가".repeat(99) + "받";
    fireEvent.changeText(openFolderInput(), name);

    const input = screen.getByDisplayValue(name);
    fireEvent.changeText(input, name + "ㄴ");

    const resetInput = screen.getByDisplayValue(name);
    expect(resetInput).not.toBe(input);
    expect(resetInput.props.autoFocus).toBe(true);
    fireEvent.press(screen.getByRole("button", { name: "폴더 만들기" }));
    await flush();
    expect(mockCreateSharedFolder).toHaveBeenCalledWith(name);
  });

  it("clears the draft on second add, folder changes, or back", async () => {
    await renderReady();
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.changeText(openFolderInput(), "작성 중");
    fireEvent.press(screen.getByRole("button", { name: "내 폴더에 폴더 추가" }));
    expect(screen.queryByPlaceholderText(FOLDER_NAME)).toBeNull();
    expect(screen.getByLabelText("내 폴더 접기")).toBeTruthy();
    expect(openFolderInput().props.value).toBe("");
    fireEvent.press(screen.getByLabelText("내 폴더 접기"));
    expect(screen.queryByPlaceholderText(FOLDER_NAME)).toBeNull();
    fireEvent.changeText(openFolderInput(), "작성 중");
    fireEvent.press(screen.getByLabelText("공유 폴더 펼치기"));
    expect(screen.queryByPlaceholderText(FOLDER_NAME)).toBeNull();
    fireEvent.changeText(openFolderInput(), "작성 중");
    fireEvent.press(screen.getByLabelText("✈️ 제주 여행"));
    fireEvent.press(screen.getByLabelText("폴더, 제주 여행"));
    fireEvent.changeText(openFolderInput(), "작성 중");
    fireEvent.press(screen.getByLabelText("뒤로"));
    expect(screen.getByLabelText("폴더, 제주 여행")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("폴더, 제주 여행"));
    expect(screen.queryByPlaceholderText(FOLDER_NAME)).toBeNull();
    expect(mockCreateSharedFolder).not.toHaveBeenCalled();
  });

  it("keeps the input on duplicate and other failures and allows retrying the same name", async () => {
    mockCreateSharedFolder
      .mockRejectedValueOnce(new Error("duplicate"))
      .mockRejectedValueOnce(new Error("offline"));
    mockIsDuplicateFolderError.mockReturnValueOnce(true);
    await renderReady();
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.changeText(openFolderInput(), "읽을거리");
    submitFolderInput("읽을거리");
    await flush();
    expect(screen.getByDisplayValue("읽을거리")).toBeTruthy();
    expect(screen.getByRole("alert", { name: DUPLICATE_FOLDER_NAME })).toBeTruthy();
    fireEvent.changeText(screen.getByPlaceholderText(FOLDER_NAME), "새 이름");
    expect(screen.queryByRole("alert")).toBeNull();
    submitFolderInput("새 이름");
    await flush();
    expect(screen.getByDisplayValue("새 이름")).toBeTruthy();
    expect(screen.getByRole("alert", { name: CREATE_FOLDER_FAILURE })).toBeTruthy();
    submitFolderInput("새 이름");
    await flush();
    expect(screen.getByLabelText("폴더, 새 이름")).toBeTruthy();
  });

  it.each(["닫기", "뒤로", "이름 수정", "수정 후 원래 이름"])(
    "adds a late result to the list without selecting it after %s",
    async (action) => {
      const creation = deferred<number>();
      mockCreateSharedFolder.mockReturnValueOnce(creation.promise);
      await renderReady();
      fireEvent.press(screen.getByLabelText("폴더, 미분류"));
      fireEvent.changeText(openFolderInput(), "요청한 이름");
      submitFolderInput("요청한 이름");
      fireEvent.press(screen.getByRole("button", { name: "폴더 만들기", disabled: true }));
      submitFolderInput("요청한 이름");
      expect(mockCreateSharedFolder).toHaveBeenCalledTimes(1);

      if (action === "닫기") {
        fireEvent.press(screen.getByLabelText("내 폴더에 폴더 추가"));
      } else if (action === "뒤로") {
        fireEvent.press(screen.getByLabelText("뒤로"));
      } else {
        fireEvent.changeText(screen.getByPlaceholderText(FOLDER_NAME), "바꾼 이름");
        if (action === "수정 후 원래 이름") {
          fireEvent.changeText(screen.getByPlaceholderText(FOLDER_NAME), "요청한 이름");
        }
      }
      creation.resolve(99);
      await flush();

      if (action === "뒤로") fireEvent.press(screen.getByLabelText("폴더, 미분류"));
      if (action === "이름 수정") expect(screen.getByDisplayValue("바꾼 이름")).toBeTruthy();
      expect(screen.getByRole("radio", { name: "요청한 이름", checked: false })).toBeTruthy();
      expect(screen.getByRole("radio", { name: "미분류", checked: true })).toBeTruthy();
    },
  );

  it("ignores a previous request's error after the draft name changes", async () => {
    const creation = deferred<number>();
    mockCreateSharedFolder.mockReturnValueOnce(creation.promise);
    await renderReady();
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.changeText(openFolderInput(), "요청한 이름");
    submitFolderInput("요청한 이름");
    fireEvent.changeText(screen.getByPlaceholderText(FOLDER_NAME), "바꾼 이름");
    creation.reject(new Error("offline"));
    await flush();
    expect(screen.getByDisplayValue("바꾼 이름")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("picks a provider from the popover and sends it with the action switch", async () => {
    await renderReady();

    fireEvent.press(screen.getByRole("button", { name: "AI 제공자, Gemini" }));
    const popover = screen.getByTestId("share-provider-popover");
    expect(within(popover).getByRole("radio", { name: "Gemini", checked: true })).toBeTruthy();
    expect(within(popover).getByRole("radio", { name: "OpenAI", checked: false })).toBeTruthy();
    expect(within(popover).queryByText("기본")).toBeNull();

    fireEvent.press(within(popover).getByRole("radio", { name: "OpenAI" }));
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(screen.getByRole("button", { name: "AI 제공자, OpenAI" })).toBeTruthy();

    fireEvent.press(screen.getByRole("button", { name: "AI 제공자, OpenAI" }));
    expect(screen.getByRole("radio", { name: "OpenAI", checked: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("radio", { name: "OpenAI" }));
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(screen.getByRole("button", { name: "AI 제공자, OpenAI" })).toBeTruthy();

    fireEvent.press(screen.getByRole("switch", { name: "액션 자동 추가" }));
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: true })).toBeTruthy();
    expect(screen.queryByLabelText("내 폴더 목록")).toBeNull();

    fireEvent.press(screen.getByText("AI 정리"));
    await flush();

    expect(mockRequestSharedAiSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        folderId: null,
        userProviderId: 201,
        modelId: 21,
        generateAction: true,
      }),
    );
  });

  it("shows the only provider checked in the popover", async () => {
    mockFetchProviderModels.mockResolvedValue([PROVIDERS[1]]);
    await renderReady();

    expect(screen.getByRole("button", { name: "AI 제공자, OpenAI" })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "AI 제공자, OpenAI" }));

    const popover = screen.getByTestId("share-provider-popover");
    expect(within(popover).getAllByRole("radio")).toHaveLength(1);
    expect(within(popover).getByRole("radio", { name: "OpenAI", checked: true })).toBeTruthy();
  });

  it("toggles 액션 자동 추가 back off from its switch without leaving the first screen", async () => {
    await renderReady();

    const toggle = screen.getByRole("switch", { name: "액션 자동 추가" });
    fireEvent.press(toggle);
    fireEvent.press(toggle);

    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: false })).toBeTruthy();
    expect(screen.getByTestId("share-step-main")).toBeTruthy();
    expect(screen.queryByLabelText("내 폴더 목록")).toBeNull();
  });

  it("closes only the popover when the sheet, the folder row, a button or the area above is tapped", async () => {
    await renderReady();
    const trigger = () => screen.getByRole("button", { name: "AI 제공자, Gemini" });
    const behind = { includeHiddenElements: true };

    fireEvent.press(trigger());
    expect(screen.queryByLabelText("폴더, 미분류")).toBeNull();
    fireEvent.press(screen.getByTestId("share-provider-popover-dismiss", behind));
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();

    fireEvent.press(trigger());
    fireEvent.press(screen.getByLabelText("폴더, 미분류", behind));
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(screen.queryByLabelText("내 폴더 목록")).toBeNull();

    fireEvent.press(trigger());
    fireEvent.press(screen.getByText("저장", behind));
    fireEvent.press(trigger());
    fireEvent.press(screen.getByText("AI 정리", behind));
    await flush();
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(mockCreateSharedLink).not.toHaveBeenCalled();
    expect(mockRequestSharedAiSummary).not.toHaveBeenCalled();

    fireEvent.press(trigger());
    fireEvent.press(screen.getByLabelText("액션 자동 추가", behind));
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: false })).toBeTruthy();

    fireEvent.press(trigger());
    fireEvent.press(screen.getByTestId("share-sheet-backdrop"));
    await act(async () => {
      jest.runAllTicks();
    });
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(mockClose).not.toHaveBeenCalled();
    expect(trigger()).toBeTruthy();
  });

  it("keeps the provider and action switch after picking a folder", async () => {
    await renderReady();

    fireEvent.press(screen.getByRole("button", { name: "AI 제공자, Gemini" }));
    fireEvent.press(screen.getByRole("radio", { name: "OpenAI" }));
    fireEvent.press(screen.getByRole("switch", { name: "액션 자동 추가" }));
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    fireEvent.press(screen.getByLabelText("✈️ 제주 여행"));

    expect(screen.getByRole("button", { name: "AI 제공자, OpenAI" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: true })).toBeTruthy();
  });

  it("locks the AI options while sending and keeps them after a failure", async () => {
    const request = deferred<Awaited<ReturnType<typeof requestSharedAiSummary>>>();
    mockRequestSharedAiSummary.mockReturnValue(request.promise);
    await renderReady();

    fireEvent.press(screen.getByRole("button", { name: "AI 제공자, Gemini" }));
    fireEvent.press(screen.getByRole("radio", { name: "OpenAI" }));
    fireEvent.press(screen.getByRole("switch", { name: "액션 자동 추가" }));
    fireEvent.press(screen.getByText("AI 정리"));
    await flush();

    expect(screen.getByRole("button", { name: "AI 정리", busy: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "AI 제공자, OpenAI", disabled: true })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", disabled: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "AI 제공자, OpenAI" }));
    fireEvent.press(screen.getByRole("switch", { name: "액션 자동 추가" }));
    expect(screen.queryByTestId("share-provider-popover")).toBeNull();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: true })).toBeTruthy();

    await act(async () => {
      request.reject(new Error("network"));
    });
    await flush();

    expect(screen.getByText(FAILURE_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: "AI 제공자, OpenAI", disabled: false })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "액션 자동 추가", checked: true })).toBeTruthy();

    mockRequestSharedAiSummary.mockResolvedValue(
      {} as Awaited<ReturnType<typeof requestSharedAiSummary>>,
    );
    fireEvent.press(screen.getByText("AI 정리"));
    await flush();
    await flush();

    expect(mockRequestSharedAiSummary).toHaveBeenLastCalledWith(
      expect.objectContaining({ userProviderId: 201, modelId: 21, generateAction: true }),
    );
    expect(within(screen.getByTestId("share-sheet")).getByLabelText("저장됨")).toBeTruthy();
  });

  it("hides AI options and keeps one full-width 저장 when no provider is registered", async () => {
    mockFetchProviderModels.mockResolvedValue([]);
    await renderReady();

    expect(screen.queryByText("AI 정리 옵션")).toBeNull();
    expect(screen.queryByTestId("share-ai-options")).toBeNull();
    expect(screen.queryByText("AI 정리")).toBeNull();
    expect(screen.queryByText("미분류면 AI가 알맞은 폴더에 넣어요")).toBeNull();
    expect(screen.getByText("저장")).toBeTruthy();
    expect(screen.getByText("그대로 보관", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows 보내는 중 under the single 저장 while saving without providers", async () => {
    mockFetchProviderModels.mockResolvedValue([]);
    const request = deferred<Awaited<ReturnType<typeof createSharedLink>>>();
    mockCreateSharedLink.mockReturnValue(request.promise);
    await renderReady();

    fireEvent.press(screen.getByText("저장"));
    await flush();

    expect(screen.getByText("보내는 중", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("그대로 보관", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole("button", { name: "저장", busy: true })).toBeTruthy();
  });

  it("shows the fixed failure toast with a time bar, hides it after five seconds and allows a retry", async () => {
    mockCreateSharedLink.mockRejectedValueOnce(
      Object.assign(new Error("Request failed"), {
        isAxiosError: true,
        response: { status: 500, data: { error: { message: "서버 내부 오류 원문" } } },
      }),
    );
    await renderReady();

    fireEvent.press(screen.getByText("저장"));
    await flush();
    await flush();

    expect(screen.getByText(FAILURE_MESSAGE)).toBeTruthy();
    expect(
      within(screen.getByTestId("share-failure-toast")).getByTestId("toast-time-remaining"),
    ).toBeTruthy();
    expect(screen.queryByText("서버 내부 오류 원문")).toBeNull();
    expect(screen.queryByLabelText("저장됨")).toBeNull();
    expect(screen.getByLabelText("폴더, 미분류")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(4999);
    });
    expect(screen.getByText(FAILURE_MESSAGE)).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.queryByText(FAILURE_MESSAGE)).toBeNull();

    fireEvent.press(screen.getByText("저장"));
    await flush();
    await flush();

    expect(mockCreateSharedLink).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("저장됨")).toBeTruthy();
  });

  it("restarts one toast on another failure and closes it from the X button", async () => {
    mockCreateSharedLink.mockRejectedValue(new Error("Request failed"));
    await renderReady();

    fireEvent.press(screen.getByRole("button", { name: "저장" }));
    await flush();
    act(() => {
      jest.advanceTimersByTime(4000);
    });
    fireEvent.press(screen.getByRole("button", { name: "저장" }));
    await flush();
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(mockCreateSharedLink).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText(FAILURE_MESSAGE)).toHaveLength(1);
    fireEvent.press(
      within(screen.getByTestId("share-failure-toast")).getByRole("button", { name: "닫기" }),
    );
    expect(screen.queryByText(FAILURE_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
  });

  it("opens the folder picker while the failure toast is showing", async () => {
    mockCreateSharedLink.mockRejectedValue(new Error("Request failed"));
    await renderReady();

    fireEvent.press(screen.getByRole("button", { name: "저장" }));
    await flush();
    expect(screen.getByText(FAILURE_MESSAGE)).toBeTruthy();

    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    expect(screen.getByLabelText("내 폴더 목록")).toBeTruthy();
    expect(screen.queryByText(FAILURE_MESSAGE)).toBeNull();
  });

  it("saves once when the buttons are pressed repeatedly", async () => {
    const request = deferred<Awaited<ReturnType<typeof createSharedLink>>>();
    mockCreateSharedLink.mockReturnValue(request.promise);
    await renderReady();

    fireEvent.press(screen.getByText("저장"));
    fireEvent.press(screen.getByText("저장"));
    fireEvent.press(screen.getByText("AI 정리"));
    fireEvent.press(screen.getByLabelText("폴더, 미분류"));
    await flush();

    expect(mockCreateSharedLink).toHaveBeenCalledTimes(1);
    expect(mockRequestSharedAiSummary).not.toHaveBeenCalled();

    await act(async () => {
      request.resolve({} as Awaited<ReturnType<typeof createSharedLink>>);
    });
    await flush();
    fireEvent.press(screen.getByText("저장", { includeHiddenElements: true }));
    await flush();

    expect(mockCreateSharedLink).toHaveBeenCalledTimes(1);
    expect(screen.getAllByLabelText("저장됨")).toHaveLength(1);
  });

  it("asks to log in and opens the app login when there is no session", async () => {
    mockHasAuth.mockResolvedValue(false);
    await renderReady();

    expect(screen.getByText("로그인을 먼저 해주세요")).toBeTruthy();
    fireEvent.press(screen.getByText("로그인 하러가기"));

    expect(mockOpenHostApp).toHaveBeenCalledWith(
      `login?sharedUrl=${encodeURIComponent(SHARED_URL)}`,
    );
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("closes without saving when the area above the sheet is tapped", async () => {
    await renderReady();

    fireEvent.press(screen.getByTestId("share-sheet-backdrop"));
    await act(async () => {
      jest.runAllTicks();
    });

    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockCreateSharedLink).not.toHaveBeenCalled();
    expect(mockRequestSharedAiSummary).not.toHaveBeenCalled();
  });

  it("ignores taps above the sheet while saving", async () => {
    const request = deferred<Awaited<ReturnType<typeof createSharedLink>>>();
    mockCreateSharedLink.mockReturnValue(request.promise);
    await renderReady();

    fireEvent.press(screen.getByText("저장"));
    await flush();
    fireEvent.press(screen.getByTestId("share-sheet-backdrop"));
    await act(async () => {
      jest.runAllTicks();
    });

    expect(mockClose).not.toHaveBeenCalled();
  });

  it("explains a non-web share and closes from 닫기", async () => {
    await renderReady({ url: undefined, text: "장보기 메모", preprocessingResults: undefined });

    expect(screen.getByText("북마크 가능한 웹페이지 url이 아니에요")).toBeTruthy();
    fireEvent.press(screen.getByText("닫기"));

    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockFetchFolders).not.toHaveBeenCalled();
  });
});
