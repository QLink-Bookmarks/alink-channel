import { compareDottedVersions, isDottedVersion } from "./version";

describe("app versions", () => {
  it.each([
    ["2.2", "2.2.0", 0],
    ["002.02.000", "2.2", 0],
    ["2.10.0", "2.9.0", 1],
    ["2.1.9", "2.2.0", -1],
    ["2.2.10000000000000000001", "2.2.10000000000000000000", 1],
  ])("compares %s to %s by numeric component", (left, right, expected) => {
    expect(Math.sign(compareDottedVersions(left, right))).toBe(expected);
  });

  it.each(["", "2..0", ".2", "2.", "2.2-beta", "2.2.0\n", " 2.2.0", "２.２"])(
    "rejects malformed version %j",
    (version) => {
      expect(isDottedVersion(version)).toBe(false);
    },
  );
});
