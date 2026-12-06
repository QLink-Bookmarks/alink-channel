import { create } from "zustand";

type ToastVariant = "success" | "error" | "info";

type ShowToastInput = {
  id?: string;
  variant?: ToastVariant;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  actionError?: { title: string; description?: string };
  sourceKey?: string;
};

type ToastItem = Omit<ShowToastInput, "id" | "variant"> & {
  id: string;
  variant: ToastVariant;
  sequence: number;
  durationMs: number;
  remainingMs: number;
  deadline: number | null;
};

type ToastInteraction = {
  expanded: boolean;
  hoveredId: string | null;
  focusedId: string | null;
  touchedId: string | null;
  screenReader: boolean;
};

type ToastState = {
  items: ToastItem[];
  interaction: ToastInteraction;
  showToast: (toast: ShowToastInput) => string;
  dismissToast: (id: string) => void;
  dismissAllToasts: () => void;
  setInteraction: (interaction: Partial<ToastInteraction>) => void;
  pruneExpiredToasts: () => void;
};

const MAX_VISIBLE_TOASTS = 3;
const MIN_PROMOTED_MS = 1500;
const DURATION_MS: Record<ToastVariant, number> = { success: 3000, info: 4000, error: 5000 };
const initialInteraction: ToastInteraction = {
  expanded: false,
  hoveredId: null,
  focusedId: null,
  touchedId: null,
  screenReader: false,
};
let nextSequence = 0;

function hasToastAction(toast: ShowToastInput) {
  return Boolean(toast.actionLabel && toast.onAction);
}

function getToastRemainingMs(item: ToastItem, now: number) {
  return item.deadline === null ? item.remainingMs : Math.max(0, item.deadline - now);
}

function getActiveItems(
  items: ToastItem[],
  previousFrontId: string | undefined,
  interaction: ToastInteraction,
  now: number,
) {
  return items.map((item, index) => {
    const hasAction = hasToastAction(item);
    const wasPromoted = index === 0 && previousFrontId !== undefined && item.id !== previousFrontId;
    const paused =
      (interaction.expanded && items.length > 1) ||
      interaction.hoveredId === item.id ||
      interaction.focusedId === item.id ||
      interaction.touchedId === item.id ||
      (interaction.screenReader && hasAction) ||
      (index > 0 && (item.variant !== "success" || hasAction));

    if ((item.deadline === null) === paused && !wasPromoted) return item;

    const remainingMs = Math.max(wasPromoted ? MIN_PROMOTED_MS : 0, getToastRemainingMs(item, now));
    return { ...item, remainingMs, deadline: paused ? null : now + remainingMs };
  });
}

function removeExpired(items: ToastItem[], now: number) {
  return items.filter((item) => item.deadline === null || item.deadline > now);
}

const useToastStore = create<ToastState>((set) => ({
  items: [],
  interaction: initialInteraction,
  showToast: (toast) => {
    const now = Date.now();
    const sequence = ++nextSequence;
    let id = toast.id ?? `toast-${sequence}`;

    set((state) => {
      const items = removeExpired(state.items, now);
      const existingIndex = items.findIndex(
        (item) =>
          item.id === id || (toast.sourceKey !== undefined && item.sourceKey === toast.sourceKey),
      );
      const variant = toast.variant ?? "info";
      const durationMs = hasToastAction(toast) ? 6000 : DURATION_MS[variant];
      id = items[existingIndex]?.id ?? id;
      const item: ToastItem = {
        ...toast,
        id,
        variant,
        sequence,
        durationMs,
        remainingMs: durationMs,
        deadline: null,
      };

      if (existingIndex >= 0) {
        items[existingIndex] = item;
      } else {
        const front = items[0];
        const index = front && hasToastAction(front) && variant !== "error" ? 1 : 0;
        items.splice(index, 0, item);

        if (items.length > MAX_VISIBLE_TOASTS) {
          const oldestWithoutAction = items.reduce<ToastItem | undefined>((oldest, candidate) => {
            if (hasToastAction(candidate)) return oldest;
            return !oldest || candidate.sequence < oldest.sequence ? candidate : oldest;
          }, undefined);
          items.splice(items.indexOf(oldestWithoutAction ?? item), 1);
        }
      }

      return { items: getActiveItems(items, state.items[0]?.id, state.interaction, now) };
    });

    return id;
  },
  dismissToast: (id) =>
    set((state) => {
      if (!state.items.some((item) => item.id === id)) return state;

      const now = Date.now();
      const items = removeExpired(state.items, now).filter((item) => item.id !== id);
      return { items: getActiveItems(items, state.items[0]?.id, state.interaction, now) };
    }),
  dismissAllToasts: () =>
    set((state) => ({
      items: [],
      interaction: { ...initialInteraction, screenReader: state.interaction.screenReader },
    })),
  setInteraction: (change) =>
    set((state) => {
      const keys = Object.keys(change) as (keyof ToastInteraction)[];
      if (keys.every((key) => change[key] === state.interaction[key])) return state;

      const interaction = { ...state.interaction, ...change };
      const now = Date.now();
      const items = removeExpired(state.items, now);
      return { interaction, items: getActiveItems(items, state.items[0]?.id, interaction, now) };
    }),
  pruneExpiredToasts: () =>
    set((state) => {
      const now = Date.now();
      const items = removeExpired(state.items, now);
      if (items.length === state.items.length) return state;

      return { items: getActiveItems(items, state.items[0]?.id, state.interaction, now) };
    }),
}));

export { getToastRemainingMs, hasToastAction, useToastStore };
export type { ShowToastInput, ToastItem, ToastVariant };
