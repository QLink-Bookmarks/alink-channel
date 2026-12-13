import { getToastRemainingMs, useToastStore } from "./toast-store";

const store = useToastStore.getState;
const action = { actionLabel: "이동", onAction: () => {} };

function titles() {
  return store().items.map((item) => item.title);
}

function advance(ms: number) {
  jest.setSystemTime(Date.now() + ms);
  store().pruneExpiredToasts();
}

beforeEach(() => {
  jest.useFakeTimers({ now: 100_000 });
  store().setInteraction({ screenReader: false });
  store().dismissAllToasts();
});

afterEach(() => {
  jest.useRealTimers();
});

it.each([
  ["success", 3000],
  ["info", 4000],
  ["error", 5000],
] as const)("keeps a %s toast for %i ms", (variant, duration) => {
  store().showToast({ title: "알림", variant });
  advance(duration - 1);
  expect(titles()).toEqual(["알림"]);
  advance(1);
  expect(titles()).toEqual([]);
});

it("resumes the front card after overlapping hover, touch and focus have all ended", () => {
  const id = store().showToast({ ...action, title: "복사" });
  advance(5500);
  store().setInteraction({ hoveredId: id });
  advance(1000);
  store().setInteraction({ touchedId: id, focusedId: id, hoveredId: null });
  advance(1000);
  store().setInteraction({ touchedId: null });
  advance(1000);
  expect(getToastRemainingMs(store().items[0], Date.now())).toBe(500);
  store().setInteraction({ focusedId: null });
  advance(499);
  expect(titles()).toEqual(["복사"]);
  advance(1);
  expect(titles()).toEqual([]);
});

it("keeps an action in front of success and info, then gives it 1.5 seconds when promoted after an error", () => {
  store().showToast({ ...action, title: "복사", variant: "success" });
  advance(5800);
  store().showToast({ title: "성공", variant: "success" });
  store().showToast({ title: "안내", variant: "info" });
  expect(titles()).toEqual(["복사", "안내", "성공"]);

  store().showToast({ title: "실패", variant: "error" });
  expect(titles()).toEqual(["실패", "복사", "안내"]);
  advance(5000);
  expect(titles()).toEqual(["복사", "안내"]);
  expect(getToastRemainingMs(store().items[0], Date.now())).toBe(1500);
});

it("ages a hidden success and pauses a hidden info or error until it comes to the front", () => {
  const success = store().showToast({ title: "성공", variant: "success" });
  const info = store().showToast({ title: "안내", variant: "info" });
  const error = store().showToast({ title: "실패", variant: "error" });
  advance(3000);
  expect(titles()).toEqual(["실패", "안내"]);
  expect(store().items.find((item) => item.id === success)).toBeUndefined();
  store().showToast({ ...action, title: "복사" });
  advance(2500);
  const hidden = (id: string) => store().items.find((item) => item.id === id)!;
  expect(getToastRemainingMs(hidden(error), Date.now())).toBe(2000);
  expect(getToastRemainingMs(hidden(info), Date.now())).toBe(4000);
});

it("gives the AI provider notice at least 1.5 seconds after a failure temporarily hides it", () => {
  const notice = "AI 제공자가 필요해요";
  store().showToast({ title: notice, variant: "info" });
  advance(3750);
  store().showToast({ title: "AI 정리 실패", variant: "error" });
  advance(4999);
  expect(titles()).toEqual(["AI 정리 실패", notice]);
  advance(1);
  expect(titles()).toEqual([notice]);
  advance(1499);
  expect(titles()).toEqual([notice]);
  advance(1);
  expect(titles()).toEqual([]);
});

it("pauses each card while expanded and preserves the remaining time on collapse", () => {
  const success = store().showToast({ title: "성공", variant: "success" });
  store().showToast({ title: "실패", variant: "error" });
  advance(2000);
  store().setInteraction({ expanded: true });
  advance(10_000);
  expect(titles()).toEqual(["실패", "성공"]);
  expect(getToastRemainingMs(store().items[1], Date.now())).toBe(1000);
  store().setInteraction({ expanded: false });
  advance(1000);
  expect(store().items.map((item) => item.id)).not.toContain(success);
});

it("evicts the oldest toast without an action regardless of its position", () => {
  store().showToast({ ...action, title: "복사" });
  store().showToast({ title: "오래된 성공", variant: "success" });
  store().showToast({ title: "최근 성공", variant: "success" });
  store().showToast({ title: "새로운 성공", variant: "success" });

  expect(titles()).toEqual(["복사", "새로운 성공", "최근 성공"]);
});

it("keeps three existing actions when another action arrives", () => {
  for (const title of ["첫 번째", "두 번째", "세 번째", "네 번째"]) {
    store().showToast({ ...action, title });
  }
  expect(titles()).toEqual(["첫 번째", "세 번째", "두 번째"]);
});

it("replaces a source in place, returns its existing ID, and restarts its timer", () => {
  const first = store().showToast({ title: "수정했어요", sourceKey: "edit", variant: "success" });
  const front = store().showToast({ title: "복사했어요", ...action });
  advance(2900);
  const replacement = store().showToast({
    title: "수정 실패",
    sourceKey: "edit",
    variant: "error",
  });

  expect(replacement).toBe(first);
  expect(titles()).toEqual(["복사했어요", "수정 실패"]);
  store().dismissToast(front);
  advance(4999);
  expect(titles()).toEqual(["수정 실패"]);
  advance(1);
  expect(titles()).toEqual([]);
});

it("keeps action toasts available for VoiceOver until they are dismissed", () => {
  store().setInteraction({ screenReader: true });
  const id = store().showToast({ ...action, title: "복사" });
  advance(20_000);
  expect(titles()).toEqual(["복사"]);

  store().dismissToast(id);
  expect(titles()).toEqual([]);
});
