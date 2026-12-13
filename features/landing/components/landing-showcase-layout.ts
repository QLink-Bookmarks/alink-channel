import type { ShowcaseCrop } from "./landing-showcase-data";

export const SHOWCASE_PHONE_WIDTH = (520 * 1206) / 2622;
export const SHOWCASE_DESKTOP_WIDTH = 980;
export const SHOWCASE_DESKTOP_OFFSET = 112;

const DESKTOP_SOURCE_WIDTH = 1280;
const DESKTOP_SOURCE_HEIGHT = 800;

export function getShowcaseChoice(key: string, index: number, count: number, vertical = false) {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowRight" || (vertical && key === "ArrowDown")) return (index + 1) % count;
  if (key === "ArrowLeft" || (vertical && key === "ArrowUp")) return (index + count - 1) % count;
  return undefined;
}

export function getShowcaseCrop([x, y, width, height]: ShowcaseCrop) {
  return {
    width: `${(DESKTOP_SOURCE_WIDTH / width) * 100}%`,
    height: `${(DESKTOP_SOURCE_HEIGHT / height) * 100}%`,
    left: `${(-x / width) * 100}%`,
    top: `${(-y / height) * 100}%`,
  } as const;
}

export function getShowcaseDesktopPan(
  visibleWidth: number,
  crop?: ShowcaseCrop,
  wideCrop?: ShowcaseCrop,
) {
  const width = SHOWCASE_DESKTOP_WIDTH - 2;
  const visible = Math.min(visibleWidth, width);
  const phoneOverlap = Math.min(visible, SHOWCASE_PHONE_WIDTH - SHOWCASE_DESKTOP_OFFSET);
  const cropCenter = crop ? crop[0] + crop[2] / 2 : DESKTOP_SOURCE_WIDTH / 2;
  const center =
    ((cropCenter - (wideCrop?.[0] ?? 0)) / (wideCrop?.[2] ?? DESKTOP_SOURCE_WIDTH)) * width;
  return Math.max(0, Math.min(width - visible, center - (phoneOverlap + visible) / 2));
}
