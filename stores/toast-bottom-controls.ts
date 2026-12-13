import type { SharedValue } from "react-native-reanimated";

import { create } from "zustand";

type ToastFooters = {
  insets: SharedValue<number>[];
  register: (inset: SharedValue<number>) => () => void;
};

const useToastFooters = create<ToastFooters>((set) => ({
  insets: [],
  register: (inset) => {
    set(({ insets }) => ({ insets: [...insets, inset] }));
    return () => set(({ insets }) => ({ insets: insets.filter((entry) => entry !== inset) }));
  },
}));

const bottomControlListeners = new Set<() => void>();

function subscribeToToastBottomControlPress(listener: () => void) {
  bottomControlListeners.add(listener);
  return () => {
    bottomControlListeners.delete(listener);
  };
}

function notifyToastBottomControlPress() {
  for (const listener of bottomControlListeners) listener();
}

export { notifyToastBottomControlPress, subscribeToToastBottomControlPress, useToastFooters };
