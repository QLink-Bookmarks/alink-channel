import {
  createSharedFolder,
  createSharedLink,
  fetchFolders,
  isDuplicateFolderError,
  requestSharedAiSummary,
} from "./share-api";

import { AxiosError, type InternalAxiosRequestConfig } from "axios";

const mockSentHeaders: InternalAxiosRequestConfig["headers"][] = [];
const mockSentRequests: InternalAxiosRequestConfig[] = [];
const mockResponses: { status: number; data: unknown }[] = [];

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => JSON.stringify({ accessToken: "token", refreshToken: null })),
  setItemAsync: jest.fn(async () => undefined),
}));

jest.mock("axios", () => {
  const actual = jest.requireActual("axios");
  const create = (config: Record<string, unknown>) =>
    actual.create({
      ...config,
      adapter: async (requestConfig: InternalAxiosRequestConfig) => {
        mockSentHeaders.push(requestConfig.headers);
        mockSentRequests.push(requestConfig);
        const result = mockResponses.shift();
        const response = {
          data: result?.data ?? {
            success: true,
            data: { contents: [], hasNext: false, nextCursor: null },
          },
          status: result?.status ?? 200,
          statusText: "OK",
          headers: {},
          config: requestConfig,
        };
        if (response.status >= 400) {
          throw new actual.AxiosError(
            "Request failed",
            undefined,
            requestConfig,
            undefined,
            response,
          );
        }
        return response;
      },
    });
  return { ...actual, __esModule: true, create, default: { ...actual.default, create } };
});

function lastRequest() {
  const request = mockSentRequests[mockSentRequests.length - 1];
  return {
    method: request.method,
    url: request.url,
    body: JSON.parse(request.data as string) as Record<string, unknown>,
  };
}

describe("share extension API", () => {
  beforeEach(() => {
    mockSentHeaders.length = 0;
    mockSentRequests.length = 0;
    mockResponses.length = 0;
  });

  it("sends Alink-Requester: client with requests to the backend", async () => {
    await fetchFolders();

    expect(mockSentHeaders).toHaveLength(1);
    expect(mockSentHeaders[0].get("Alink-Requester")).toBe("client");
  });

  it("creates a folder with only its name and returns the server id", async () => {
    mockResponses.push({ status: 201, data: { success: true, data: { id: 42 } } });
    await expect(createSharedFolder("한글 자료")).resolves.toBe(42);
    expect(lastRequest()).toEqual({
      method: "post",
      url: "/api/folders",
      body: { name: "한글 자료" },
    });
    expect(mockSentHeaders[0].get("Authorization")).toBe("Bearer token");
  });

  it("renews expired access and retries the same folder request", async () => {
    mockResponses.push(
      { status: 401, data: { error: { code: "AUTH_401_0002" } } },
      { status: 200, data: { data: { accessToken: "new-token" } } },
      { status: 201, data: { data: { id: 42 } } },
    );
    await expect(createSharedFolder("한글 자료")).resolves.toBe(42);
    expect(mockSentRequests.map((request) => request.url)).toEqual([
      "/api/folders",
      "/api/auth/token/refresh/native",
      "/api/folders",
    ]);
    expect(lastRequest().body).toEqual({ name: "한글 자료" });
    expect(mockSentHeaders[2].get("Authorization")).toBe("Bearer new-token");
  });

  it.each([
    [409, "FOLDER_409_0001", true],
    [409, "OTHER_409", false],
    [400, "FOLDER_400_0002", false],
    [401, "AUTH_401_0002", false],
  ])("classifies a %i %s response after any failed refresh", async (status, code, duplicate) => {
    mockResponses.push(
      { status, data: { error: { code } } },
      { status: 401, data: { error: { code: "AUTH_401_0002" } } },
    );
    await expect(createSharedFolder("한글 자료").catch(isDuplicateFolderError)).resolves.toBe(
      duplicate,
    );
    expect(mockSentRequests).toHaveLength(status === 401 ? 2 : 1);
  });

  it("treats a network error as a generic failure", () => {
    expect(isDuplicateFolderError(new AxiosError("Network Error", "ERR_NETWORK"))).toBe(false);
  });

  it("saves to 미분류 with a null folder id", async () => {
    await createSharedLink({
      url: "https://jejutrail.kr/a",
      title: "한라산",
      folderId: null,
      thumbnailUrl: null,
    });

    expect(lastRequest()).toEqual({
      method: "post",
      url: "/api/links",
      body: expect.objectContaining({
        url: "https://jejutrail.kr/a",
        title: "한라산",
        folderId: null,
        sourceType: "INPUT",
      }),
    });
  });

  it("saves into the chosen folder", async () => {
    await createSharedLink({
      url: "https://jejutrail.kr/a",
      title: "한라산",
      folderId: 7,
      thumbnailUrl: "https://cdn/t.jpg",
    });

    expect(lastRequest().body).toEqual(
      expect.objectContaining({ folderId: 7, thumbnailUrl: "https://cdn/t.jpg" }),
    );
  });

  it("asks AI to pick the folder when 미분류 and keeps the chosen folder otherwise", async () => {
    await requestSharedAiSummary({
      url: "https://jejutrail.kr/a",
      title: "",
      folderId: null,
      userProviderId: 101,
      modelId: 12,
      generateAction: true,
      thumbnailUrl: null,
    });
    expect(lastRequest()).toEqual({
      method: "put",
      url: "/api/links/ai",
      body: {
        url: "https://jejutrail.kr/a",
        thumbnailUrl: null,
        title: null,
        folderId: null,
        userProviderId: 101,
        modelId: 12,
        generateAction: true,
      },
    });

    await requestSharedAiSummary({
      url: "https://jejutrail.kr/a",
      title: "한라산",
      folderId: 7,
      userProviderId: 101,
      modelId: 12,
      generateAction: false,
      thumbnailUrl: null,
    });
    expect(lastRequest().body).toEqual(
      expect.objectContaining({ folderId: 7, title: "한라산", generateAction: false }),
    );
  });
});
