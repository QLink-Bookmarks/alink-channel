const LINK_CARD_TAG_GAP = 6;
const MIN_FIRST_TRUNCATED_TAG_WIDTH = 26;
const MIN_TRUNCATED_TAG_WIDTH = 52;

type FittedTag = {
  tag: string;
  width?: number;
};

function fitLinkCardTags(
  tags: readonly string[],
  tagWidths: ReadonlyMap<string, number>,
  rowWidth: number,
): FittedTag[] {
  const fitted: FittedTag[] = [];
  let remainingWidth = rowWidth;

  for (const tag of tags) {
    const width = tagWidths.get(tag);
    if (width === undefined || remainingWidth <= 0) break;

    if (width > remainingWidth) {
      const minimumWidth =
        fitted.length === 0 ? MIN_FIRST_TRUNCATED_TAG_WIDTH : MIN_TRUNCATED_TAG_WIDTH;
      if (remainingWidth >= minimumWidth) {
        fitted.push({ tag, width: remainingWidth });
      }
      break;
    }

    fitted.push({ tag });
    remainingWidth -= width + LINK_CARD_TAG_GAP;
  }

  return fitted;
}

export { LINK_CARD_TAG_GAP, fitLinkCardTags };
