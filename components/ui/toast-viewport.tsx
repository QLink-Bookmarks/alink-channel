import * as React from "react";
import {
  AccessibilityInfo,
  AppState,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  View,
} from "react-native";
import { Gesture, GestureDetector, PointerType } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Text } from "@/components/ui/text";
import { Toast, type ToastPressable } from "@/components/ui/toast";
import { useToastBottomOffset } from "@/lib/hooks/use-toast-bottom-offset";
import { useWideView } from "@/lib/hooks/use-wide-view";
import { cn } from "@/lib/utils";
import { subscribeToToastBottomControlPress } from "@/stores/toast-bottom-controls";
import { type ToastItem, hasToastAction, useToastStore } from "@/stores/toast-store";
import { Portal, PortalHost } from "@rn-primitives/portal";

import { create } from "zustand";

const isStorybookVite = typeof process !== "undefined" && process.env.STORYBOOK_VITE === "true";
const isWeb = isStorybookVite || process.env.EXPO_OS === "web";
const isIOS = process.env.EXPO_OS === "ios";
const GAP = 8;
const SIDE_SWIPE_DISTANCE = 64;
const DOWN_SWIPE_DISTANCE = 36;
const MOTION_MS = 200;
const TAP_EXPANDED_MS = 4000;
const MOTION = { duration: MOTION_MS, easing: Easing.out(Easing.cubic) };
const ENTER = FadeInDown.duration(MOTION_MS);
const EXIT = FadeOutDown.duration(MOTION_MS);
const ENTER_REDUCED = FadeIn.duration(MOTION_MS).reduceMotion(ReduceMotion.Never);
const EXIT_REDUCED = FadeOut.duration(MOTION_MS).reduceMotion(ReduceMotion.Never);
const TOAST_OVERLAY_HOST = "toast-overlay";

const useToastOverlayHosts = create<{ names: string[] }>(() => ({ names: [] }));

function ToastOverlayHost() {
  const name = React.useId();
  const isActive = useToastOverlayHosts((state) => state.names.at(-1) === name);

  React.useLayoutEffect(() => {
    useToastOverlayHosts.setState(({ names }) => ({ names: [...names, name] }));
    return () => {
      useToastOverlayHosts.setState(({ names }) => ({
        names: names.filter((host) => host !== name),
      }));
    };
  }, [name]);

  return isActive ? <PortalHost name={TOAST_OVERLAY_HOST} /> : null;
}

const webPortal =
  process.env.EXPO_OS === "web" && !isStorybookVite
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("react-dom") as {
        createPortal: (children: React.ReactNode, container: Element) => React.ReactPortal;
      })
    : null;

function useToastDialog() {
  const [dialog, setDialog] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!webPortal) return;

    const selectDialog = () => {
      const openDialogs = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-state="open"]:is([role="dialog"], [role="alertdialog"])',
        ),
      );
      setDialog(
        openDialogs
          .reverse()
          .find((node) => !node.closest("[data-radix-popper-content-wrapper]")) ?? null,
      );
    };
    const observer = new MutationObserver(selectDialog);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-state"],
    });
    selectDialog();
    return () => observer.disconnect();
  }, []);

  return dialog;
}

function useToastReducedMotion() {
  const [reduced, setReduced] = React.useState(
    () =>
      isWeb &&
      typeof window !== "undefined" &&
      !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );

  React.useEffect(() => {
    if (isWeb) {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      const handleChange = () => setReduced(query.matches);
      handleChange();
      query.addEventListener("change", handleChange);
      return () => query.removeEventListener("change", handleChange);
    }

    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

function ToastAnnouncements({ items }: { items: ToastItem[] }) {
  const announced = React.useRef(new Map<string, number>());
  const [messages, setMessages] = React.useState<{ item: ToastItem; text: string }[]>([]);

  React.useEffect(() => {
    for (const id of announced.current.keys()) {
      if (!items.some((item) => item.id === id)) announced.current.delete(id);
    }

    const next = items
      .filter((item) => announced.current.get(item.id) !== item.sequence)
      .sort((first, second) => first.sequence - second.sequence);
    const additions = next.map((item) => {
      announced.current.set(item.id, item.sequence);
      const action = hasToastAction(item) ? `${item.actionLabel} 버튼` : undefined;
      return { item, text: [item.title, item.description, action].filter(Boolean).join(" ") };
    });

    if (isWeb || !isIOS) {
      if (additions.length) {
        setMessages(additions);
      } else {
        setMessages((current) => {
          const present = current.filter(({ item }) =>
            items.some(({ sequence }) => sequence === item.sequence),
          );
          return present.length === current.length ? current : present;
        });
      }
    } else {
      for (const { item, text } of additions) {
        AccessibilityInfo.announceForAccessibilityWithOptions(text, {
          queue: item.variant !== "error",
        });
      }
    }
  }, [items]);

  if (isIOS) return null;

  return (["assertive", "polite"] as const).map((priority) => (
    <View
      key={priority}
      aria-atomic={false}
      aria-live={priority}
      accessibilityLiveRegion={priority}
      className="absolute size-px overflow-hidden web:sr-only"
      pointerEvents="none"
    >
      {messages
        .filter(({ item }) => (item.variant === "error") === (priority === "assertive"))
        .map(({ item, text }) => (
          <Text key={item.sequence}>{text}</Text>
        ))}
    </View>
  ));
}

type ToastStackItemProps = {
  item: ToastItem;
  index: number;
  offset: number;
  behindHeight?: number;
  reducedMotion: boolean;
  swipeEnabled: boolean;
  expandLabel?: string;
  onToggle: () => void;
  onExpand: () => void;
  onLayout: (id: string, height: number) => void;
  onCloseRef: (id: string, node: ToastPressable | null) => void;
  onDismiss: (id: string, moveFocus: boolean) => void;
};

function ToastStackItem({
  item,
  index,
  offset,
  behindHeight,
  reducedMotion,
  swipeEnabled,
  expandLabel,
  onToggle,
  onExpand,
  onLayout,
  onCloseRef,
  onDismiss,
}: ToastStackItemProps) {
  const { id } = item;
  const behind = behindHeight !== undefined;
  const offsetY = useSharedValue(offset);
  const scale = useSharedValue(behind ? 1 - index * 0.05 : 1);
  const swipeX = useSharedValue(0);
  const swipeY = useSharedValue(0);
  const swipeOpacity = useSharedValue(1);
  const swipedAway = useSharedValue(false);
  const swipeAxis = useSharedValue<"x" | "y" | null>(null);
  const touchStart = useSharedValue({ x: 0, y: 0 });
  const lastTouch = React.useRef(0);

  React.useEffect(() => {
    const nextScale = behind ? 1 - index * 0.05 : 1;
    offsetY.set(reducedMotion ? offset : withTiming(offset, MOTION));
    scale.set(reducedMotion ? nextScale : withTiming(nextScale, MOTION));
  }, [behind, index, offset, offsetY, reducedMotion, scale]);

  const handleTouch = React.useCallback(
    (pressed: boolean) => {
      const { interaction, setInteraction } = useToastStore.getState();
      if (pressed) {
        lastTouch.current = Date.now();
        setInteraction({ touchedId: id });
      } else if (interaction.touchedId === id) {
        lastTouch.current = Date.now();
        setInteraction({ touchedId: null });
      }
    },
    [id],
  );

  const handleSwipeDismiss = React.useCallback(() => {
    onDismiss(id, false);
    handleTouch(false);
  }, [handleTouch, id, onDismiss]);

  const gesture = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(!behind && swipeEnabled)
        .minDistance(8)
        .maxPointers(1)
        .onTouchesDown((event, manager) => {
          if (event.pointerType !== PointerType.TOUCH) {
            manager.fail();
            return;
          }
          const touch = event.changedTouches[0];
          if (touch) touchStart.set({ x: touch.absoluteX, y: touch.absoluteY });
          scheduleOnRN(handleTouch, true);
        })
        .onUpdate((event) => {
          if (event.pointerType !== PointerType.TOUCH || swipedAway.get()) return;

          const start = touchStart.get();
          const translationX = event.absoluteX - start.x;
          const translationY = event.absoluteY - start.y;
          if (!swipeAxis.get()) {
            if (Math.abs(translationX) >= Math.abs(translationY)) swipeAxis.set("x");
            else if (translationY > 0) swipeAxis.set("y");
          }
          const x = swipeAxis.get() === "x" ? translationX : 0;
          const y = swipeAxis.get() === "y" ? Math.max(0, translationY) : 0;
          if (!reducedMotion) {
            swipeX.set(x);
            swipeY.set(y);
          }
          swipeOpacity.set(1 - Math.min(0.65, Math.max(Math.abs(x), y) / 200));
        })
        .onEnd((event, success) => {
          if (!success || event.pointerType !== PointerType.TOUCH) return;

          const axis = swipeAxis.get();
          const start = touchStart.get();
          const translationX = event.absoluteX - start.x;
          const translationY = event.absoluteY - start.y;
          const distance = axis === "x" ? Math.abs(translationX) : translationY;
          if (
            axis === null ||
            distance < (axis === "x" ? SIDE_SWIPE_DISTANCE : DOWN_SWIPE_DISTANCE)
          )
            return;

          swipedAway.set(true);
          if (!reducedMotion && axis === "x")
            swipeX.set(withTiming(Math.sign(translationX) * 384, MOTION));
          if (!reducedMotion && axis === "y") swipeY.set(withTiming(translationY + 100, MOTION));
          swipeOpacity.set(
            withTiming(0, { ...MOTION, reduceMotion: ReduceMotion.Never }, (finished) => {
              if (finished) scheduleOnRN(handleSwipeDismiss);
            }),
          );
        })
        .onFinalize(() => {
          if (swipedAway.get()) return;

          swipeAxis.set(null);
          swipeX.set(withTiming(0, MOTION));
          swipeY.set(withTiming(0, MOTION));
          swipeOpacity.set(withTiming(1, { ...MOTION, reduceMotion: ReduceMotion.Never }));
          scheduleOnRN(handleTouch, false);
        }),
    [
      behind,
      handleSwipeDismiss,
      handleTouch,
      reducedMotion,
      swipeEnabled,
      swipeAxis,
      swipeOpacity,
      swipeX,
      swipeY,
      swipedAway,
      touchStart,
    ],
  );

  const position = useAnimatedStyle(() => ({
    transform: [{ translateY: -offsetY.get() }, { scaleX: scale.get() }],
  }));
  const drag = useAnimatedStyle(() => ({
    opacity: swipeOpacity.get(),
    transform: [{ translateX: swipeX.get() }, { translateY: swipeY.get() }],
  }));

  const handleContentLayout = (event: LayoutChangeEvent) =>
    onLayout(id, event.nativeEvent.layout.height + 2);
  const handleCloseRef = React.useCallback(
    (node: ToastPressable | null) => onCloseRef(id, node),
    [id, onCloseRef],
  );
  const handleDismiss = (event: GestureResponderEvent) => {
    const moveFocus = isWeb
      ? (event.nativeEvent as unknown as MouseEvent).detail === 0 || event.type === "keydown"
      : Date.now() - lastTouch.current > 500 && useToastStore.getState().interaction.screenReader;
    onDismiss(id, moveFocus);
  };
  const handleBodyPress = (event: GestureResponderEvent) => {
    if (
      !isWeb ||
      (event.nativeEvent as unknown as PointerEvent).pointerType === "touch" ||
      Date.now() - lastTouch.current < 500
    ) {
      onToggle();
    }
  };
  const handleAction = async () => {
    onDismiss(id, false);
    try {
      await item.onAction?.();
    } catch {
      if (!item.actionError) return;
      useToastStore.getState().showToast({
        ...item.actionError,
        variant: "error",
        sourceKey: item.sourceKey,
      });
    }
  };

  return (
    <Animated.View
      entering={reducedMotion ? ENTER_REDUCED : ENTER}
      exiting={reducedMotion ? EXIT_REDUCED : EXIT}
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 3 - index }}
    >
      <Animated.View
        pointerEvents="box-none"
        style={position}
      >
        <GestureDetector
          gesture={gesture}
          touchAction="none"
          userSelect="none"
        >
          <Animated.View
            pointerEvents="box-none"
            style={drag}
          >
            <Toast
              actionLabel={item.actionLabel}
              behindHeight={behindHeight}
              closeRef={handleCloseRef}
              deadline={item.deadline}
              description={item.description}
              durationMs={item.durationMs}
              expandLabel={expandLabel}
              nativeID={id}
              remainingMs={item.remainingMs}
              testID="toast-card"
              title={item.title}
              variant={item.variant}
              onAction={item.onAction ? handleAction : undefined}
              onBodyPress={handleBodyPress}
              onContentLayout={handleContentLayout}
              onDismiss={handleDismiss}
              onExpand={onExpand}
            />
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}

function ToastViewport() {
  const wideView = useWideView();
  const isWideView = isWeb && wideView;
  const hasOverlayHost = useToastOverlayHosts((state) => state.names.length > 0);
  const items = useToastStore((state) => state.items);
  const interaction = useToastStore((state) => state.interaction);
  const setInteraction = useToastStore((state) => state.setInteraction);
  const dialog = useToastDialog();
  const reducedMotion = useToastReducedMotion();
  const [tapExpanded, setTapExpanded] = React.useState(false);
  const [focusExpanded, setFocusExpanded] = React.useState(false);
  const [hoverExpanded, setHoverExpanded] = React.useState(false);
  const [heights, setHeights] = React.useState<Record<string, number>>({});
  const pile = React.useRef<React.ComponentRef<typeof View>>(null);
  const closeButtons = React.useRef(new Map<string, ToastPressable>());
  const focusAfterDismiss = React.useRef<string | null>(null);
  const frontId = items[0]?.id;
  const expanded = items.length > 1 && (tapExpanded || focusExpanded || hoverExpanded);

  React.useLayoutEffect(() => {
    if (interaction.expanded !== expanded) setInteraction({ expanded });
    if (items.length < 2) setTapExpanded(false);
  }, [expanded, interaction.expanded, items.length, setInteraction]);

  React.useEffect(() => {
    const deadlines = items.flatMap((item) => (item.deadline === null ? [] : [item.deadline]));
    if (!deadlines.length) return;

    const timer = setTimeout(
      () => useToastStore.getState().pruneExpiredToasts(),
      Math.max(0, Math.min(...deadlines) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [items]);

  React.useEffect(() => {
    const resetInteraction = () => {
      setTapExpanded(false);
      setFocusExpanded(false);
      setHoverExpanded(false);
      setInteraction({ expanded: false, focusedId: null, hoveredId: null, touchedId: null });
    };
    if (isWeb) {
      const handleVisibility = () => {
        if (document.hidden) resetInteraction();
        else useToastStore.getState().pruneExpiredToasts();
      };
      document.addEventListener("visibilitychange", handleVisibility);
      return () => document.removeEventListener("visibilitychange", handleVisibility);
    }

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") useToastStore.getState().pruneExpiredToasts();
      else resetInteraction();
    });
    return () => subscription.remove();
  }, [setInteraction]);

  React.useEffect(() => {
    if (!isIOS) return;

    let mounted = true;
    const handleScreenReader = (screenReader: boolean) => {
      if (mounted) setInteraction({ screenReader });
    };
    void AccessibilityInfo.isScreenReaderEnabled().then(handleScreenReader);
    const subscription = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      handleScreenReader,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [setInteraction]);

  React.useEffect(() => {
    if (!tapExpanded || interaction.touchedId || interaction.screenReader) return;

    const timer = setTimeout(() => setTapExpanded(false), TAP_EXPANDED_MS);
    return () => clearTimeout(timer);
  }, [interaction.screenReader, interaction.touchedId, tapExpanded]);

  React.useEffect(() => {
    if (!isWeb) return;

    const element = pile.current as unknown as HTMLElement;
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;

      const inside = element.contains(event.target as Node);
      const target = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-testid="toast-card"]',
      );
      const hoveredId = inside ? (target?.id ?? null) : null;
      if (hoveredId !== useToastStore.getState().interaction.hoveredId)
        setInteraction({ hoveredId });
      setHoverExpanded(isWideView && inside);
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement) || !element.contains(event.target)) return;
      if (!event.target.matches(":focus-visible")) return;

      const toast = event.target.closest<HTMLElement>('[data-testid="toast-card"]');
      setInteraction({ focusedId: toast?.id ?? null });
      if (event.target.dataset.testid !== "toast-expand") setFocusExpanded(true);
    };
    const handleFocusOut = (event: FocusEvent) => {
      if (
        focusAfterDismiss.current ||
        (event.relatedTarget instanceof Node && element.contains(event.relatedTarget))
      )
        return;

      setFocusExpanded(false);
      setInteraction({ focusedId: null });
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (element.contains(event.target as Node)) return;

      setTapExpanded(false);
      setFocusExpanded(false);
      setHoverExpanded(false);
      setInteraction({ focusedId: null, hoveredId: null });
    };
    const handleLeaveWindow = () => {
      setHoverExpanded(false);
      setInteraction({ hoveredId: null });
    };

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerover", handlePointerMove);
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.documentElement.addEventListener("pointerleave", handleLeaveWindow);
    element.addEventListener("focusin", handleFocusIn);
    element.addEventListener("focusout", handleFocusOut);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerover", handlePointerMove);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.documentElement.removeEventListener("pointerleave", handleLeaveWindow);
      element.removeEventListener("focusin", handleFocusIn);
      element.removeEventListener("focusout", handleFocusOut);
    };
  }, [dialog, isWideView, setInteraction]);

  React.useLayoutEffect(() => {
    const id = focusAfterDismiss.current;
    if (!id) return;

    const node = closeButtons.current.get(id);
    if (node && isWeb) node.focus();
    if (node && isIOS) {
      const frame = requestAnimationFrame(() =>
        AccessibilityInfo.sendAccessibilityEvent(node, "focus"),
      );
      focusAfterDismiss.current = null;
      return () => cancelAnimationFrame(frame);
    }
    focusAfterDismiss.current = null;
  }, [expanded, items]);

  const handleDismiss = React.useCallback((id: string, moveFocus: boolean) => {
    const {
      items: current,
      interaction: currentInteraction,
      dismissToast,
    } = useToastStore.getState();
    if (moveFocus && currentInteraction.expanded) {
      const index = current.findIndex((item) => item.id === id);
      focusAfterDismiss.current = (current[index + 1] ?? current[index - 1])?.id ?? null;
    }
    dismissToast(id);
  }, []);

  const handleCloseRef = React.useCallback((id: string, node: ToastPressable | null) => {
    if (node) closeButtons.current.set(id, node);
    else closeButtons.current.delete(id);
  }, []);

  const handleLayout = React.useCallback((id: string, height: number) => {
    setHeights((current) => (current[id] === height ? current : { ...current, [id]: height }));
  }, []);

  React.useEffect(() => {
    setHeights((current) => {
      const entries = Object.entries(current);
      const visible = entries.filter(([id]) => items.some((item) => item.id === id));
      return entries.length === visible.length ? current : Object.fromEntries(visible);
    });
  }, [items]);

  const handleToggle = () => {
    if (items.length < 2) return;
    setTapExpanded(!expanded);
    if (expanded) {
      setFocusExpanded(false);
      setHoverExpanded(false);
    }
  };

  const handleOutsidePress = React.useCallback(() => {
    setTapExpanded(false);
    setFocusExpanded(false);
    setHoverExpanded(false);
    setInteraction({ focusedId: null, hoveredId: null, touchedId: null });
  }, [setInteraction]);
  React.useEffect(
    () => subscribeToToastBottomControlPress(handleOutsidePress),
    [handleOutsidePress],
  );

  const frontHeight = frontId ? (heights[frontId] ?? 46) : 0;
  let stackHeight = 0;
  const cards = items.map((item, index) => {
    const behind = index > 0 && !expanded;
    const offset = expanded ? stackHeight + (index === 0 ? 0 : GAP) : index * GAP;
    stackHeight = offset + (behind ? frontHeight : (heights[item.id] ?? 46));
    return (
      <ToastStackItem
        key={item.id}
        behindHeight={behind ? frontHeight : undefined}
        expandLabel={
          !expanded && index === 0 && items.length > 1
            ? `알림 ${items.length}개 모두 보기`
            : undefined
        }
        index={index}
        item={item}
        offset={offset}
        reducedMotion={reducedMotion}
        swipeEnabled={!isIOS || !interaction.screenReader || !hasToastAction(item)}
        onCloseRef={handleCloseRef}
        onDismiss={handleDismiss}
        onExpand={() => {
          focusAfterDismiss.current = item.id;
          setTapExpanded(true);
        }}
        onLayout={handleLayout}
        onToggle={handleToggle}
      />
    );
  });
  const bottomOffset = useToastBottomOffset({ isWeb, isIOS, wide: isWideView, stackHeight });
  const stackStyle = useAnimatedStyle(() => ({ paddingBottom: bottomOffset.get() }));
  const outsidePressStyle = useAnimatedStyle(() => ({ bottom: bottomOffset.get() }));

  const viewport = (
    <View
      className="absolute inset-0 z-toast items-center justify-end web:fixed"
      pointerEvents="box-none"
      onPointerDown={dialog ? (event) => event.stopPropagation() : undefined}
    >
      {expanded ? (
        <Animated.View
          pointerEvents="box-none"
          style={[{ position: "absolute", left: 0, right: 0, top: 0 }, outsidePressStyle]}
        >
          <Pressable
            accessible={false}
            className="flex-1"
            tabIndex={-1}
            onPress={handleOutsidePress}
          />
        </Animated.View>
      ) : null}
      <View
        className={cn("w-full", isWideView ? "max-w-[360px]" : "px-4")}
        pointerEvents="box-none"
      >
        <Animated.View
          pointerEvents="box-none"
          style={stackStyle}
        >
          <View
            ref={pile}
            className="relative mx-auto w-full max-w-sm"
            pointerEvents={expanded ? "auto" : "box-none"}
            style={{ height: stackHeight }}
          >
            {cards}
          </View>
        </Animated.View>
      </View>
    </View>
  );

  let renderedViewport: React.ReactNode = viewport;
  if (isIOS && hasOverlayHost) {
    renderedViewport = (
      <Portal
        hostName={TOAST_OVERLAY_HOST}
        name="toast-viewport"
      >
        {viewport}
      </Portal>
    );
  } else if (dialog && webPortal) {
    renderedViewport = webPortal.createPortal(viewport, dialog);
  }

  return (
    <>
      <ToastAnnouncements items={items} />
      {renderedViewport}
    </>
  );
}

export { ToastOverlayHost, ToastViewport };
