import { fitLinkCardTags } from "./link-card-tag-layout";

const tags = ["여행기", "가나다라마바사", "기록장"];
const widths = new Map([
  ["여행기", 50],
  ["가나다라마바사", 88],
  ["기록장", 50],
]);

describe("fitLinkCardTags", () => {
  it("fits tags at their natural widths in their original order", () => {
    expect(fitLinkCardTags(tags, widths, 200)).toEqual(tags.map((tag) => ({ tag })));
  });

  it("uses the remaining width for the first tag that needs an ellipsis", () => {
    expect(fitLinkCardTags(tags, widths, 128)).toEqual([
      { tag: tags[0] },
      { tag: tags[1], width: 72 },
    ]);
  });

  it("drops trailing tags when the remaining width is below the ellipsis threshold", () => {
    expect(fitLinkCardTags(tags, widths, 107.9)).toEqual([{ tag: tags[0] }]);
    expect(fitLinkCardTags(tags, widths, 108)).toEqual([
      { tag: tags[0] },
      { tag: tags[1], width: 52 },
    ]);
  });

  it("shows a shorter tag when it fits in full below the ellipsis threshold", () => {
    expect(fitLinkCardTags([tags[0], tags[2]], widths, 106)).toEqual([
      { tag: tags[0] },
      { tag: tags[2] },
    ]);
  });

  it("can truncate the first tag", () => {
    expect(fitLinkCardTags([tags[1], tags[0]], widths, 58)).toEqual([{ tag: tags[1], width: 58 }]);
    expect(fitLinkCardTags([tags[1], tags[0]], widths, 36)).toEqual([{ tag: tags[1], width: 36 }]);
    expect(fitLinkCardTags([tags[1], tags[0]], widths, 25)).toEqual([]);
  });

  it("waits for layout and preserves the prefix while a later tag is still being measured", () => {
    expect(fitLinkCardTags(tags, widths, 0)).toEqual([]);
    expect(
      fitLinkCardTags(
        tags,
        new Map([
          [tags[0], 50],
          [tags[2], 50],
        ]),
        200,
      ),
    ).toEqual([{ tag: tags[0] }]);
  });
});
