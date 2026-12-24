const AI_FAILURE_REASON_COPY = {
  SOURCE_UNREADABLE: "원본 페이지를 열 수 없었어요. URL을 확인해주세요.",
  SOURCE_RESTRICTED: "로그인이 필요하거나 접근이 막힌 페이지라 AI가 읽지 못했어요.",
  CONTENT_BLOCKED: "AI가 보안 정책의 이유로 정리를 거절했어요",
  APP_DAILY_LIMIT: "오늘 쓸 수 있는 AI 정리 횟수를 다 썼어요. 내일 다시 시도해주세요.",
  APP_MODEL_UNAVAILABLE:
    "AI 연결 설정에 문제가 발생했어요. 설정의 피드백이나 이메일로 제보해주시면 빠른 시일 내로 조치해드려요",
  REQUEST_REJECTED: "AI 연결에 문제가 있어요. 잠시 후 다시 시도해주세요.",
  PROVIDER_UNAVAILABLE:
    "연결된 AI 제공자로부터 응답을 받지 못했어요. AI 제공자의 상태 이상일 가능성이 커요",
  RESPONSE_INVALID: "AI가 정리해준 응답에 문제가 있어요. 나중에 다시 시도해주세요",
  UNKNOWN:
    "알 수 없는 문제로 AI 정리를 실패했어요. 이메일로 문의주시거나 설정의 피드백으로 제보해주세요",
  LEGACY: "다시 시도해주세요.",
} satisfies Record<string, string>;

const AI_FAILURE_STATUS_TEXT_CLASSES = {
  warning: "text-warning",
  error: "text-destructive",
};

const FAILURE_COPY = {
  admin: "AI 정리 실패 - 관리자에게 문의해주세요",
  provider: "AI 제공사 오류 - 관리자에게 문의해주세요",
};

const AI_FAILURE_STATUS = {
  SOURCE_UNREADABLE: { label: "AI가 페이지 접근을 실패했어요", variant: "warning" },
  SOURCE_RESTRICTED: { label: "AI의 접근을 허용하지 않는 페이지예요", variant: "warning" },
  CONTENT_BLOCKED: { label: "AI 제공사의 정책이 페이지 접근을 차단했어요", variant: "warning" },
  REQUEST_REJECTED: { label: FAILURE_COPY.admin, variant: "error" },
  APP_DAILY_LIMIT: { label: "오늘 사용 가능한 횟수를 소진했어요", variant: "warning" },
  APP_MODEL_UNAVAILABLE: { label: FAILURE_COPY.admin, variant: "error" },
  PROVIDER_UNAVAILABLE: { label: FAILURE_COPY.provider, variant: "warning" },
  RESPONSE_INVALID: { label: FAILURE_COPY.provider, variant: "warning" },
  UNKNOWN: { label: FAILURE_COPY.admin, variant: "error" },
  LEGACY: { label: FAILURE_COPY.admin, variant: "error" },
} satisfies Record<
  keyof typeof AI_FAILURE_REASON_COPY,
  { label: string; variant: keyof typeof AI_FAILURE_STATUS_TEXT_CLASSES }
>;

function getAiFailureReasonCopy(reason: string) {
  if (Object.prototype.hasOwnProperty.call(AI_FAILURE_REASON_COPY, reason)) {
    return AI_FAILURE_REASON_COPY[reason as keyof typeof AI_FAILURE_REASON_COPY];
  }
  return AI_FAILURE_REASON_COPY.UNKNOWN;
}

function getAiFailureStatus(reason: string | null | undefined) {
  if (reason && Object.prototype.hasOwnProperty.call(AI_FAILURE_STATUS, reason)) {
    return AI_FAILURE_STATUS[reason as keyof typeof AI_FAILURE_STATUS];
  }
  return AI_FAILURE_STATUS.UNKNOWN;
}

export { AI_FAILURE_STATUS_TEXT_CLASSES, getAiFailureReasonCopy, getAiFailureStatus };
