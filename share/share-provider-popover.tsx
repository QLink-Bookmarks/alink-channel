import * as React from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import type { ShareModelOption } from "./share-options";
import { ShareProviderLogo } from "./share-provider-logo";

import { Check } from "lucide-react-native/icons";

const POPOVER_WIDTH = 264;
const POPOVER_EDGE_INSET = 16;
const POPOVER_TRIGGER_GAP = 14;

type ProviderAnchor = {
  left: number;
  bottom: number;
};

type ShareProviderPopoverProps = {
  isOpen: boolean;
  models: ShareModelOption[];
  selectedKey: string | null;
  triggerRef: React.RefObject<View | null>;
  onSelect: (model: ShareModelOption) => void;
  onClose: () => void;
};

function getProviderAnchor(
  layer: { x: number; y: number; width: number; height: number },
  trigger: { x: number; y: number },
): ProviderAnchor {
  const maxLeft = layer.width - POPOVER_EDGE_INSET - POPOVER_WIDTH;
  return {
    left: Math.max(POPOVER_EDGE_INSET, Math.min(trigger.x - layer.x, maxLeft)),
    bottom: layer.height - (trigger.y - layer.y) + POPOVER_TRIGGER_GAP,
  };
}

function ShareProviderPopover({
  isOpen,
  models,
  selectedKey,
  triggerRef,
  onSelect,
  onClose,
}: ShareProviderPopoverProps) {
  const layerRef = React.useRef<View>(null);
  const [anchor, setAnchor] = React.useState<ProviderAnchor | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setAnchor(null);
      return;
    }
    let active = true;
    layerRef.current?.measureInWindow((x, y, width, height) => {
      triggerRef.current?.measureInWindow((triggerX, triggerY) => {
        if (active) {
          setAnchor(getProviderAnchor({ x, y, width, height }, { x: triggerX, y: triggerY }));
        }
      });
    });
    return () => {
      active = false;
    };
  }, [isOpen, triggerRef]);

  return (
    <View
      ref={layerRef}
      accessibilityViewIsModal={isOpen}
      className="absolute inset-0 z-20"
      collapsable={false}
      pointerEvents="box-none"
    >
      {isOpen ? (
        <>
          <Pressable
            accessible={false}
            className="absolute inset-0"
            testID="share-provider-popover-dismiss"
            onPress={onClose}
          />
          <Animated.View
            aria-label="AI 제공자"
            className="absolute rounded-2xl border border-border bg-card p-2"
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(100)}
            role="radiogroup"
            style={[{ width: POPOVER_WIDTH }, anchor ?? { left: POPOVER_EDGE_INSET, opacity: 0 }]}
            testID="share-provider-popover"
            onAccessibilityEscape={onClose}
          >
            {models.map((model) => {
              const isSelected = model.key === selectedKey;
              return (
                <Pressable
                  key={model.key}
                  accessibilityLabel={model.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  className={cn(
                    "h-11 flex-row items-center gap-2.5 rounded-[10px] px-2.5",
                    isSelected ? "bg-accent" : "active:bg-muted",
                  )}
                  onPress={() => onSelect(model)}
                >
                  <ShareProviderLogo
                    size={18}
                    type={model.providerType}
                  />
                  <Text
                    className={cn(
                      "min-w-0 flex-1 text-sm text-foreground",
                      isSelected && "font-semibold",
                    )}
                    numberOfLines={1}
                  >
                    {model.label}
                  </Text>
                  {isSelected ? (
                    <Icon
                      as={Check}
                      className="shrink-0 text-primary"
                      size={16}
                      testID="share-provider-selected-mark"
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

export { POPOVER_WIDTH, ShareProviderPopover, getProviderAnchor };
