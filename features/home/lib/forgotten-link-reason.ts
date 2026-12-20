const DAY_MS = 86_400_000;

function elapsedTime(date: string, now: number) {
  const days = Math.max(0, Math.floor((now - Date.parse(date)) / DAY_MS));
  if (days >= 365) return `${Math.floor(days / 365)}년 전`;
  if (days >= 30) return `${Math.floor(days / 30)}개월 전`;
  return `${days}일 전`;
}

function forgottenLinkReason(
  createdAt: string,
  lastViewedAt: string | null | undefined,
  now: number,
) {
  const saved = `${elapsedTime(createdAt, now)} 저장`;
  return lastViewedAt ? `${saved} · ${elapsedTime(lastViewedAt, now)} 열람` : saved;
}

export { forgottenLinkReason };
