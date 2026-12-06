import * as React from "react";
import { Keyboard, type KeyboardEvent, useWindowDimensions } from "react-native";
import {
  Easing,
  type SharedValue,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useChromeStore } from "@/stores/chrome";
import { NavigationContext } from "@react-navigation/native";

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

function useToastBottomControlPress(listener: () => void) {
  React.useEffect(() => {
    bottomControlListeners.add(listener);
    return () => {
      bottomControlListeners.delete(listener);
    };
  }, [listener]);
}

function notifyToastBottomControlPress() {
  for (const listener of bottomControlListeners) listener();
}

function useRegisterToastFooterInset(inset: SharedValue<number>) {
  const register = useToastFooters((state) => state.register);
  const focused = useToastScreenFocused();
  React.useLayoutEffect(() => {
    if (focused) return register(inset);
  }, [focused, inset, register]);
}

function useToastScreenFocused() {
  const navigation = React.use(NavigationContext);
  const subscribe = React.useCallback(
    (update: () => void) => {
      const offFocus = navigation?.addListener("focus", update);
      const offBlur = navigation?.addListener("blur", update);
      return () => {
        offFocus?.();
        offBlur?.();
      };
    },
    [navigation],
  );
  const isFocused = () => navigation?.isFocused() ?? true;
  return React.useSyncExternalStore(subscribe, isFocused, isFocused);
}

type KeyboardInsets = {
  keyboard: number;
  fieldTop: number;
  fieldBottom: number;
};

const NO_KEYBOARD: KeyboardInsets = { keyboard: 0, fieldTop: 0, fieldBottom: 0 };

function readWebKeyboardInsets(viewport: VisualViewport): KeyboardInsets {
  const field = document.activeElement;
  const isEditing =
    field instanceof HTMLTextAreaElement ||
    (field instanceof HTMLInputElement &&
      /^(text|search|url|email|tel|password|number)$/.test(field.type)) ||
    (field instanceof HTMLElement && field.isContentEditable);
  const keyboard = window.innerHeight - viewport.height - viewport.offsetTop;
  if (!isEditing || viewport.scale !== 1 || keyboard <= 0) {
    return NO_KEYBOARD;
  }
  const { top, bottom } = field.getBoundingClientRect();
  return {
    keyboard,
    fieldTop: window.innerHeight - top,
    fieldBottom: window.innerHeight - bottom,
  };
}

function useWebKeyboardInsets(enabled: boolean) {
  const insets = useSharedValue(NO_KEYBOARD);
  React.useEffect(() => {
    if (!enabled || !window.visualViewport) return;

    const viewport = window.visualViewport;
    const update = () => insets.set(readWebKeyboardInsets(viewport));
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("scroll", update, true);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    update();

    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("scroll", update, true);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      insets.set(NO_KEYBOARD);
    };
  }, [enabled, insets]);
  return insets;
}

function useIOSKeyboardInset(enabled: boolean) {
  const { height } = useWindowDimensions();
  const inset = useSharedValue(0);
  React.useEffect(() => {
    if (!enabled) return;

    const current = Keyboard.metrics();
    inset.set(current ? Math.max(0, height - current.screenY) : 0);
    const update = (event: KeyboardEvent) => {
      const next = Math.max(0, height - event.endCoordinates.screenY);
      const easing = {
        easeIn: Easing.in(Easing.ease),
        easeOut: Easing.out(Easing.ease),
        easeInEaseOut: Easing.inOut(Easing.ease),
        keyboard: Easing.bezier(0.25, 0.1, 0.25, 1),
        linear: Easing.linear,
      }[event.easing];
      inset.set(event.duration > 0 ? withTiming(next, { duration: event.duration, easing }) : next);
    };
    const subscription = Keyboard.addListener("keyboardWillChangeFrame", update);
    return () => subscription.remove();
  }, [enabled, height, inset]);
  return inset;
}

function getToastBottomOffset(
  wide: boolean,
  safeBottom: number,
  tabs: number,
  footer: number,
  keyboard: number,
  webKeyboard: KeyboardInsets,
  stackHeight: number,
) {
  "worklet";
  if (wide) return 24;

  const control = Math.max(tabs, footer, keyboard, webKeyboard.keyboard);
  const bottom = control > 0 ? control + 12 : safeBottom + 16;
  if (
    webKeyboard.keyboard > 0 &&
    webKeyboard.fieldTop > bottom &&
    webKeyboard.fieldBottom < bottom + stackHeight
  ) {
    return webKeyboard.fieldTop + 12;
  }
  return bottom;
}

function useToastBottomOffset({
  isWeb,
  isIOS,
  wide,
  stackHeight,
}: {
  isWeb: boolean;
  isIOS: boolean;
  wide: boolean;
  stackHeight: number;
}) {
  const { bottom: safeBottom } = useSafeAreaInsets();
  const tabs = useChromeStore((state) => state.bottomTabsHeight);
  const footers = useToastFooters((state) => state.insets);
  const webKeyboard = useWebKeyboardInsets(isWeb && !wide);
  const iosKeyboard = useIOSKeyboardInset(isIOS);

  return useDerivedValue(() => {
    let footer = 0;
    for (const inset of footers) {
      footer = Math.max(footer, inset.get());
    }
    return getToastBottomOffset(
      wide,
      safeBottom,
      tabs,
      footer,
      iosKeyboard.get(),
      webKeyboard.get(),
      stackHeight,
    );
  });
}

export {
  getToastBottomOffset,
  notifyToastBottomControlPress,
  useRegisterToastFooterInset,
  useToastBottomControlPress,
  useToastBottomOffset,
  useToastScreenFocused,
};
