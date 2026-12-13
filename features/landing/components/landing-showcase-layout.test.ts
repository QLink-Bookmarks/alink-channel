import {
  getShowcaseChoice,
  getShowcaseCrop,
  getShowcaseDesktopPan,
} from "./landing-showcase-layout";

describe("showcase layout", () => {
  it("wraps arrow navigation and supports the first and last shortcuts", () => {
    expect(getShowcaseChoice("ArrowRight", 2, 3)).toBe(0);
    expect(getShowcaseChoice("ArrowLeft", 0, 3)).toBe(2);
    expect(getShowcaseChoice("ArrowUp", 1, 3, true)).toBe(0);
    expect(getShowcaseChoice("ArrowDown", 1, 3, true)).toBe(2);
    expect(getShowcaseChoice("ArrowUp", 1, 3)).toBeUndefined();
    expect(getShowcaseChoice("Home", 2, 3)).toBe(0);
    expect(getShowcaseChoice("End", 0, 3)).toBe(2);
  });

  it("uses the same crop geometry for a still and its clip", () => {
    expect(getShowcaseCrop([640, 400, 640, 400])).toEqual({
      width: "200%",
      height: "200%",
      left: "-100%",
      top: "-100%",
    });
  });

  it("keeps a right-side panel within the visible browser area", () => {
    expect(getShowcaseDesktopPan(380, [720, 270, 560, 420])).toBeCloseTo(510.47, 1);
    expect(getShowcaseDesktopPan(980, [720, 270, 560, 420])).toBe(0);
    expect(getShowcaseDesktopPan(300, [1216, 450, 64, 80])).toBe(678);
  });
});
