const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

function savedAgo(createdAt: string, now: number) {
  const minutes = Math.max(1, Math.floor((now - Date.parse(createdAt)) / MINUTE_MS));
  if (minutes < HOUR_MINUTES) return `${minutes}분 전 저장`;
  if (minutes < DAY_MINUTES) return `${Math.floor(minutes / HOUR_MINUTES)}시간 전 저장`;
  return `${Math.floor(minutes / DAY_MINUTES)}일 전 저장`;
}

export { savedAgo };
