import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { Gesture, GestureDetector, type GestureType } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Toast } from "@/components/ui/toast";

const TOAST_VISIBLE_MS = 5000;
const SWIPE_DISTANCE = 64;
const MOTION_MS = 200;
const MOTION = {
  duration: MOTION_MS,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.Never,
};
const ENTER = FadeInDown.duration(MOTION_MS);
const EXIT = FadeOutDown.duration(MOTION_MS);
const ENTER_REDUCED = FadeIn.duration(MOTION_MS).reduceMotion(ReduceMotion.Never);
const EXIT_REDUCED = FadeOut.duration(MOTION_MS).reduceMotion(ReduceMotion.Never);

type ShareFailureToastProps = {
  message: string;
  showKey: number;
  sheetPanRef: React.RefObject<GestureType | undefined>;
  onHide: (showKey: number) => void;
};

function ShareFailureToast({ message, showKey, sheetPanRef, onHide }: ShareFailureToastProps) {
  const isReducedMotion = useReducedMotion();
  const [{ deadline, remainingMs }, setTiming] = React.useState<{
    deadline: number | null;
    remainingMs: number;
  }>(() => ({ deadline: Date.now() + TOAST_VISIBLE_MS, remainingMs: TOAST_VISIBLE_MS }));
  const swipeX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const swipeAxis = useSharedValue<"x" | "y" | null>(null);
  const isDismissing = useSharedValue(false);
  const lastShownKey = React.useRef<number | null>(null);

  const handleHide = React.useCallback(() => onHide(showKey), [onHide, showKey]);

  React.useEffect(() => {
    if (lastShownKey.current === showKey) return;
    lastShownKey.current = showKey;
    AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: false });
    const wasDismissing = isDismissing.get();
    setTiming(({ deadline }) => ({
      deadline: deadline === null && !wasDismissing ? null : Date.now() + TOAST_VISIBLE_MS,
      remainingMs: TOAST_VISIBLE_MS,
    }));
    isDismissing.set(false);
    swipeAxis.set(null);
    swipeX.set(0);
    opacity.set(1);
  }, [isDismissing, message, opacity, showKey, swipeAxis, swipeX]);

  React.useEffect(() => {
    if (deadline === null) return;
    const timer = setTimeout(handleHide, Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [deadline, handleHide]);

  const handleTouchStart = React.useCallback(() => {
    setTiming((timing) =>
      timing.deadline === null
        ? timing
        : { deadline: null, remainingMs: Math.max(0, timing.deadline - Date.now()) },
    );
  }, []);

  const handleTouchEnd = React.useCallback(() => {
    setTiming((timing) =>
      timing.deadline === null ? { ...timing, deadline: Date.now() + timing.remainingMs } : timing,
    );
  }, []);

  const pan = React.useMemo(
    () =>
      Gesture.Pan()
        .blocksExternalGesture(sheetPanRef)
        .minDistance(8)
        .maxPointers(1)
        .onTouchesDown(() => scheduleOnRN(handleTouchStart))
        .onUpdate(({ translationX, translationY }) => {
          if (isDismissing.get()) return;
          if (swipeAxis.get() === null) {
            swipeAxis.set(Math.abs(translationX) >= Math.abs(translationY) ? "x" : "y");
          }
          if (swipeAxis.get() !== "x") return;
          if (!isReducedMotion) swipeX.set(translationX);
          opacity.set(1 - Math.min(0.65, Math.abs(translationX) / 200));
        })
        .onEnd(({ translationX }, success) => {
          if (!success || swipeAxis.get() !== "x" || Math.abs(translationX) < SWIPE_DISTANCE)
            return;

          isDismissing.set(true);
          if (!isReducedMotion)
            swipeX.set(withTiming(translationX + Math.sign(translationX) * 100, MOTION));
          opacity.set(
            withTiming(0, MOTION, (finished) => {
              if (finished) scheduleOnRN(handleHide);
            }),
          );
        })
        .onFinalize(() => {
          if (isDismissing.get()) return;
          swipeAxis.set(null);
          swipeX.set(withTiming(0, MOTION));
          opacity.set(withTiming(1, MOTION));
          scheduleOnRN(handleTouchEnd);
        }),
    [
      handleHide,
      handleTouchEnd,
      handleTouchStart,
      isDismissing,
      isReducedMotion,
      opacity,
      sheetPanRef,
      swipeAxis,
      swipeX,
    ],
  );

  const swipeStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: swipeX.get() }],
  }));

  return (
    <Animated.View
      className="w-full max-w-sm self-center"
      entering={isReducedMotion ? ENTER_REDUCED : ENTER}
      exiting={isReducedMotion ? EXIT_REDUCED : EXIT}
      pointerEvents="box-none"
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          collapsable={false}
          style={swipeStyle}
        >
          <Toast
            deadline={deadline}
            durationMs={TOAST_VISIBLE_MS}
            remainingMs={remainingMs}
            testID="share-failure-toast"
            title={message}
            variant="error"
            onDismiss={handleHide}
          />
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

export { ShareFailureToast, TOAST_VISIBLE_MS };
