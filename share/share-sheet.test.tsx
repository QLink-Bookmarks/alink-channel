import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { AiProviderWithModels } from "@/features/ai/types";
import type { Folder } from "@/features/folders/types";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

import {
  createSharedLink,
  fetchFolders,
  fetchProviderModels,
  hasAuth,
  requestSharedAiSummary,
} from "./share-api";
import * as shareLinkInfo from "./share-link-info";
import { ShareSheet } from "./share-sheet";
import { FACE_FALLBACK_MS } from "./share-sheet-frame";

import { Image } from "expo-image";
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
  createSharedLink: jest.fn(),
  fetchFolders: jest.fn(),
  fetchProviderModels: jest.fn(),
  hasAuth: jest.fn(),
  requestSharedAiSummary: jest.fn(),
  uploadSharedPreviewImage: jest.fn(),
}));

const mockCreateSharedLink = jest.mocked(createSharedLink);
const mockRequestSharedAiSummary = jest.mocked(requestSharedAiSummary);
const mockFetchFolders = jest.mocked(fetchFolders);
const mockFetchProviderModels = jest.mocked(fetchProviderModels);
const mockHasAuth = jest.mocked(hasAuth);
const mockClose = jest.mocked(close);
const mockOpenHostApp = jest.mocked(openHostApp);

const SHARED_URL = "https://www.jejutrail.kr/hallasan";
const FAILURE_MESSAGE = "저장에 실패했어요. 잠시 후 다시 시도해주세요";
const PREPROCESSING = {
  title: "document title",
  url: SHARED_URL,
  meta: { "og:title": "한라산 성판악 코스 완벽 가이드" },
};
const PAGE_WITH_IMAGE = {
  ...PREPROCESSING,
  meta: { "og:title": "사이트 기본 제목", "og:image": "/site.jpg" },
};

function htmlResponse(html: string): Response {
  return new Response(html, { headers: { "Content-Type": "text/html" } });
}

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
  jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  mockHasAuth.mockResolvedValue(true);
  mockFetchFolders.mockResolvedValue(FOLDERS);
  mockFetchProviderModels.mockResolvedValue(PROVIDERS);
  mockCreateSharedLink.mockResolvedValue({} as Awaited<ReturnType<typeof createSharedLink>>);
  mockRequestSharedAiSummary.mockResolvedValue(
    {} as Awaited<ReturnType<typeof requestSharedAiSummary>>,
  );
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("ShareSheet", () => {
  it("fetches the shared URL and waits for the same HTML title and image it displays before saving", async () => {
    const url = `${SHARED_URL}?utm_source=test`;
    const response = deferred<Response>();
    const fetchPage = jest.spyOn(globalThis, "fetch").mockReturnValue(response.promise);
    const storeThumbnail = jest
      .spyOn(shareLinkInfo, "storeSharedThumbnail")
      .mockResolvedValue("https://cdn.example.com/stored.jpg");
    await renderReady({ url, preprocessingResults: PAGE_WITH_IMAGE });

    expect(screen.getByText(url)).toBeTruthy();
    expect(screen.UNSAFE_getAllByType(Skeleton).length).toBeGreaterThan(0);
    expect(screen.queryByText("사이트 기본 제목", { includeHiddenElements: true })).toBeNull();
    fireEvent.press(screen.getByText("저장"));
    expect(mockCreateSharedLink).not.toHaveBeenCalled();

    await act(async () => {
      response.resolve(
        htmlResponse(`
        <meta property="og:title" content="공유한 페이지 제목">
        <meta property="og:title" content="사이트 기본 제목">
        <meta property="og:image" content="/page.jpg">`),
      );
    });

    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith(url, expect.anything());
    expect(screen.getByText("공유한 페이지 제목", { includeHiddenElements: true })).toBeTruthy();
    expect(
      screen
        .UNSAFE_getAllByType(Image)
        .some(({ props }) => props.source?.uri === "https://www.jejutrail.kr/page.jpg"),
    ).toBe(true);
    expect(storeThumbnail).toHaveBeenCalledWith(url, ["https://www.jejutrail.kr/page.jpg"]);
    expect(mockCreateSharedLink).toHaveBeenCalledWith({
      url,
      title: "공유한 페이지 제목",
      folderId: null,
      thumbnailUrl: "https://cdn.example.com/stored.jpg",
    });
  });

  it("uses the fetched document title without an image when neither source has one", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(htmlResponse("<title>현재 문서 제목</title>"));
    const storeThumbnail = jest
      .spyOn(shareLinkInfo, "storeSharedThumbnail")
      .mockResolvedValue(null);
    await renderReady();

    expect(screen.getByText("현재 문서 제목")).toBeTruthy();
    fireEvent.press(screen.getByText("저장"));
    await flush();
    expect(storeThumbnail).toHaveBeenCalledWith(SHARED_URL, []);
    expect(mockCreateSharedLink).toHaveBeenCalledWith(
      expect.objectContaining({ title: "현재 문서 제목" }),
    );
  });

  it.each([
    {
      missing: "title",
      html: '<meta property="og:image" content="/page.jpg">',
      title: "사이트 기본 제목",
      image: "https://www.jejutrail.kr/page.jpg",
    },
    {
      missing: "image",
      html: "<title>현재 문서 제목</title>",
      title: "현재 문서 제목",
      image: "https://www.jejutrail.kr/site.jpg",
    },
  ])(
    "shows and saves the in-page $missing when the fetched HTML omits it",
    async ({ html, title, image }) => {
      jest.spyOn(globalThis, "fetch").mockResolvedValue(htmlResponse(html));
      const thumbnailUrl = "https://cdn.example.com/stored.jpg";
      const storeThumbnail = jest
        .spyOn(shareLinkInfo, "storeSharedThumbnail")
        .mockResolvedValue(thumbnailUrl);
      await renderReady({ preprocessingResults: PAGE_WITH_IMAGE });

      expect(screen.getByText(title)).toBeTruthy();
      expect(
        screen.UNSAFE_getAllByType(Image).some(({ props }) => props.source?.uri === image),
      ).toBe(true);
      fireEvent.press(screen.getByText("저장"));
      await flush();
      expect(storeThumbnail).toHaveBeenCalledWith(SHARED_URL, [image]);
      expect(mockCreateSharedLink).toHaveBeenCalledWith({
        url: SHARED_URL,
        title,
        folderId: null,
        thumbnailUrl,
      });
    },
  );

  it("shows and saves the in-page title and image when fetching fails", async () => {
    const storeThumbnail = jest
      .spyOn(shareLinkInfo, "storeSharedThumbnail")
      .mockResolvedValue("https://cdn.example.com/site.jpg");
    await renderReady({ preprocessingResults: PAGE_WITH_IMAGE });

    expect(screen.getByText("사이트 기본 제목")).toBeTruthy();
    expect(
      screen
        .UNSAFE_getAllByType(Image)
        .some(({ props }) => props.source?.uri === "https://www.jejutrail.kr/site.jpg"),
    ).toBe(true);
    fireEvent.press(screen.getByText("저장"));
    await flush();
    expect(storeThumbnail).toHaveBeenCalledWith(SHARED_URL, ["https://www.jejutrail.kr/site.jpg"]);
    expect(mockCreateSharedLink).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "사이트 기본 제목",
        thumbnailUrl: "https://cdn.example.com/site.jpg",
      }),
    );
  });

  it("falls back to the in-page title and image when the HTML body times out", async () => {
    const body = deferred<string>();
    const response = htmlResponse("");
    jest.spyOn(response, "text").mockReturnValue(body.promise);
    jest.spyOn(globalThis, "fetch").mockResolvedValue(response);
    const storeThumbnail = jest
      .spyOn(shareLinkInfo, "storeSharedThumbnail")
      .mockResolvedValue(null);
    await renderReady({ preprocessingResults: PAGE_WITH_IMAGE });
    fireEvent.press(screen.getByText("저장"));

    await act(async () => {
      jest.advanceTimersByTime(5000);
    });

    expect(screen.getByText("사이트 기본 제목", { includeHiddenElements: true })).toBeTruthy();
    expect(storeThumbnail).toHaveBeenCalledWith(SHARED_URL, ["https://www.jejutrail.kr/site.jpg"]);
    expect(mockCreateSharedLink).toHaveBeenCalledWith(
      expect.objectContaining({ title: "사이트 기본 제목" }),
    );
  });

  it("fetches and saves a preview for a URL shared as text", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      htmlResponse(`
      <title>텍스트 공유 제목</title>
      <meta property="og:image" content="/text.jpg">`),
    );
    const storeThumbnail = jest
      .spyOn(shareLinkInfo, "storeSharedThumbnail")
      .mockResolvedValue(null);
    await renderReady({ url: undefined, text: SHARED_URL, preprocessingResults: undefined });

    expect(screen.getByText("텍스트 공유 제목")).toBeTruthy();
    fireEvent.press(screen.getByText("저장"));
    await flush();
    expect(storeThumbnail).toHaveBeenCalledWith(SHARED_URL, ["https://www.jejutrail.kr/text.jpg"]);
    expect(mockCreateSharedLink).toHaveBeenCalledWith(
      expect.objectContaining({
        url: SHARED_URL,
        title: "텍스트 공유 제목",
      }),
    );
  });

  it("shows the link, 미분류 folder, AI option summary, hint and both buttons once loaded", async () => {
    await renderReady();

    expect(screen.getByText("한라산 성판악 코스 완벽 가이드")).toBeTruthy();
    expect(screen.getByText("jejutrail.kr")).toBeTruthy();
    expect(screen.getByLabelText("폴더, 미분류")).toBeTruthy();
    expect(screen.getByLabelText("AI 옵션, Gemini, 액션 끔")).toBeTruthy();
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
    await flush();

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
      generateTodo: false,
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

  it("shows only 미분류 in the picker when the account has no folders", async () => {
    mockFetchFolders.mockResolvedValue([]);
    await renderReady();

    fireEvent.press(screen.getByLabelText("폴더, 미분류"));

    expect(screen.getByLabelText("미분류")).toBeTruthy();
    expect(screen.queryByText("내 폴더")).toBeNull();
    expect(screen.queryByText("공유 폴더")).toBeNull();
  });

  it("applies the provider and action options from the AI options step", async () => {
    await renderReady();

    fireEvent.press(screen.getByLabelText("AI 옵션, Gemini, 액션 끔"));
    fireEvent.press(screen.getByLabelText("OpenAI"));
    fireEvent.press(screen.getByRole("switch", { name: "액션 생성" }));
    fireEvent.press(screen.getByLabelText("뒤로"));

    expect(screen.getByLabelText("AI 옵션, OpenAI, 액션 켬")).toBeTruthy();

    fireEvent.press(screen.getByText("AI 정리"));
    await flush();

    expect(mockRequestSharedAiSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        folderId: null,
        userProviderId: 201,
        modelId: 21,
        generateTodo: true,
      }),
    );
  });

  it("hides AI options and keeps one full-width 저장 when no provider is registered", async () => {
    mockFetchProviderModels.mockResolvedValue([]);
    await renderReady();

    expect(screen.queryByText("AI 옵션")).toBeNull();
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
