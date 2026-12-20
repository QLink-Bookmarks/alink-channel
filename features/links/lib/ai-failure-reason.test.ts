import { getAiFailureReasonCopy } from "./ai-failure-reason";

it.each([
  ["SOURCE_UNREADABLE", "원본 페이지를 열 수 없었어요. URL을 확인해주세요."],
  ["SOURCE_RESTRICTED", "로그인이 필요하거나 접근이 막힌 페이지라 AI가 읽지 못했어요."],
  ["CONTENT_BLOCKED", "AI가 보안 정책의 이유로 정리를 거절했어요"],
  ["APP_DAILY_LIMIT", "오늘 쓸 수 있는 AI 정리 횟수를 다 썼어요. 내일 다시 시도해주세요."],
  [
    "APP_MODEL_UNAVAILABLE",
    "AI 연결 설정에 문제가 발생했어요. 설정의 피드백이나 이메일로 제보해주시면 빠른 시일 내로 조치해드려요",
  ],
  ["REQUEST_REJECTED", "AI 연결에 문제가 있어요. 잠시 후 다시 시도해주세요."],
  [
    "PROVIDER_UNAVAILABLE",
    "연결된 AI 제공자로부터 응답을 받지 못했어요. AI 제공자의 상태 이상일 가능성이 커요",
  ],
  ["RESPONSE_INVALID", "AI가 정리해준 응답에 문제가 있어요. 나중에 다시 시도해주세요"],
  [
    "UNKNOWN",
    "알 수 없는 문제로 AI 정리를 실패했어요. 이메일로 문의주시거나 설정의 피드백으로 제보해주세요",
  ],
  ["LEGACY", "다시 시도해주세요."],
])("uses the approved wording for %s", (reason, copy) => {
  expect(getAiFailureReasonCopy(reason)).toBe(copy);
});

it.each(["NEW_SERVER_REASON", "constructor"])("uses UNKNOWN for %s", (reason) => {
  expect(getAiFailureReasonCopy(reason)).toBe(getAiFailureReasonCopy("UNKNOWN"));
});
