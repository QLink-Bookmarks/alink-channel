import type { ActionListItem } from "../types";

function groupActionsByLink(
  actions: ActionListItem[],
): { linkId: number; linkTitle: string; linkUrl: string; actions: ActionListItem[] }[] {
  const map = new Map<
    number,
    { linkId: number; linkTitle: string; linkUrl: string; actions: ActionListItem[] }
  >();
  for (const action of actions) {
    const existing = map.get(action.linkId);
    if (existing) {
      existing.actions.push(action);
    } else {
      map.set(action.linkId, {
        linkId: action.linkId,
        linkTitle: action.linkTitle,
        linkUrl: action.linkUrl,
        actions: [action],
      });
    }
  }
  return Array.from(map.values());
}

export { groupActionsByLink };
