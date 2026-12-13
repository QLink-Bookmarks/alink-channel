import * as React from "react";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import { LANDING_FOCUS, LANDING_FRAME, LANDING_GUTTER, SectionBackdrop } from "./landing-chrome";
import { SHOWCASE_SCENES, type ShowcasePlatform } from "./landing-showcase-data";
import {
  useShowcaseDocumentVisible,
  useShowcaseIntersection,
  useShowcaseReducedMotion,
  useShowcaseRotation,
  useShowcaseWideLayout,
} from "./landing-showcase-hooks";
import { getShowcaseChoice } from "./landing-showcase-layout";
import { ShowcaseDesktopInset, ShowcaseFrame } from "./landing-showcase-media.web";

import { ChevronDown, Globe, Puzzle, Smartphone } from "lucide-react-native/icons";
import { vars } from "nativewind";

const TITLE = "Archive, Ask, Action";
const PANEL_ID = "landing-showcase-panel";
const PLATFORMS = {
  phone: { name: "모바일", icon: Smartphone },
  web: { name: "웹", icon: Globe },
  extension: { name: "익스텐션", icon: Puzzle },
} satisfies Record<ShowcasePlatform, { name: string; icon: typeof Smartphone }>;

const WIDE_PLATFORMS = ["extension", "web"] as const;
const MOBILE_PLATFORMS = ["phone", "web", "extension"] as const;

const DESCRIPTION_MOTION =
  "web:motion-safe:animate-in web:motion-safe:fade-in-0 web:motion-safe:slide-in-from-top-1 web:motion-safe:duration-200";

function tabId(sceneId: string) {
  return `landing-showcase-tab-${sceneId}`;
}

function choiceKeyProps(
  index: number,
  count: number,
  onSelect: (index: number) => void,
  vertical = false,
) {
  return {
    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      if (event.key === " ") {
        event.preventDefault();
        if (!event.repeat) onSelect(index);
        return;
      }
      const next = getShowcaseChoice(event.key, index, count, vertical);
      if (next === undefined) return;
      event.preventDefault();
      onSelect(next);
      const target = event.currentTarget.parentElement?.children.item(next);
      if (target instanceof HTMLElement) target.focus();
    },
  };
}

function PlatformPicker<T extends ShowcasePlatform>({
  label,
  options,
  selected,
  className,
  onSelect,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  className?: string;
  onSelect: (value: T) => void;
}) {
  return (
    <View
      role="radiogroup"
      aria-label={label}
      className={cn(
        "flex-row gap-0.5 self-center rounded-full border border-border-soft bg-secondary p-1",
        className,
      )}
    >
      {options.map((value, index) => {
        const { name, icon } = PLATFORMS[value];
        return (
          <Pressable
            key={value}
            role="radio"
            aria-label={name}
            aria-checked={value === selected}
            tabIndex={value === selected ? 0 : -1}
            className={cn(
              "group relative h-11 w-12 cursor-pointer items-center justify-center rounded-full border border-transparent md:h-10 md:w-11",
              value === selected && "border-border bg-card",
              LANDING_FOCUS,
            )}
            onPress={() => onSelect(value)}
            {...choiceKeyProps(index, options.length, (next) => onSelect(options[next]))}
          >
            <Icon
              as={icon}
              size={20}
              aria-hidden
              className={value === selected ? "text-foreground" : "text-muted-foreground"}
            />
            <Text
              aria-hidden
              className="pointer-events-none absolute -top-9 hidden shrink-0 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background md:group-hover:flex"
            >
              {name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function LandingShowcase() {
  const sectionRef = React.useRef<View>(null);
  const pickerRef = React.useRef<View>(null);
  const [selected, setSelected] = React.useState(0);
  const [desktop, setDesktop] = React.useState<(typeof WIDE_PLATFORMS)[number]>("extension");
  const [mobile, setMobile] = React.useState<ShowcasePlatform>("phone");
  const [stopped, setStopped] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const sectionVisible = useShowcaseIntersection(sectionRef, 0.3);
  const pickerVisible = useShowcaseIntersection(pickerRef, 0);
  const reducedMotion = useShowcaseReducedMotion();
  const documentVisible = useShowcaseDocumentVisible();
  const wide = useShowcaseWideLayout();
  const scene = SHOWCASE_SCENES[selected];
  const fillEnabled = !stopped && !reducedMotion;

  const handleAdvance = React.useCallback(() => {
    setSelected((index) => (index + 1) % SHOWCASE_SCENES.length);
  }, []);
  const fillRef = useShowcaseRotation(
    fillEnabled && !hovered && sectionVisible && pickerVisible && documentVisible,
    handleAdvance,
  );

  function handleStop() {
    setStopped(true);
  }

  function handleSelect(index: number) {
    handleStop();
    setSelected(index);
  }

  const playback = { reducedMotion, documentVisible, onInteract: handleStop };

  return (
    <View
      ref={sectionRef}
      nativeID="landing-showcase"
      role="region"
      aria-labelledby="landing-showcase-title"
      className={cn(
        "relative w-full overflow-hidden py-16 web:motion-safe:transition-colors web:motion-safe:duration-300 md:pb-24 md:pt-[72px]",
        LANDING_GUTTER,
      )}
      style={[
        vars({ "--landing-showcase-circle": scene.circle }),
        { backgroundColor: scene.background },
      ]}
      {...{
        onPointerEnter: (event: { nativeEvent: { pointerType: string } }) => {
          if (event.nativeEvent.pointerType === "mouse") setHovered(true);
        },
        onPointerLeave: (event: { nativeEvent: { pointerType: string } }) => {
          if (event.nativeEvent.pointerType === "mouse") setHovered(false);
        },
        onFocus: (event: { target: unknown }) => {
          if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
            handleStop();
          }
        },
      }}
    >
      <View
        aria-hidden
        pointerEvents="none"
        className="absolute inset-0 max-md:[&>div>div:first-child]:top-[360px] web:motion-safe:[&>div>div]:transition-colors web:motion-safe:[&>div>div]:duration-300"
      >
        <SectionBackdrop color="var(--landing-showcase-circle)" />
      </View>
      <Text
        nativeID="landing-showcase-title"
        variant="h2"
        className="sr-only"
      >
        {TITLE}
      </Text>
      <View className={cn(LANDING_FRAME, "gap-5 md:flex-row md:items-start md:gap-10")}>
        <View className="z-10 items-center gap-4 md:basis-[30%] md:items-stretch">
          <View
            ref={pickerRef}
            role="tablist"
            aria-label={TITLE}
            className="flex-row justify-center gap-2 md:flex-col md:gap-0 md:overflow-hidden md:rounded-2xl md:border md:border-border md:bg-card/45"
            {...{ "aria-orientation": wide ? "vertical" : "horizontal" }}
          >
            {SHOWCASE_SCENES.map((item, index) => {
              const active = selected === index;
              return (
                <Pressable
                  key={item.id}
                  nativeID={tabId(item.id)}
                  role="tab"
                  aria-label={item.title}
                  aria-selected={active}
                  aria-controls={PANEL_ID}
                  aria-describedby={active ? `${tabId(item.id)}-description` : undefined}
                  tabIndex={active ? 0 : -1}
                  className={cn(
                    "relative min-h-11 cursor-pointer justify-center overflow-hidden rounded-full border border-border bg-card/55 px-[18px] md:rounded-none md:border-0 md:bg-transparent md:px-5 md:py-[18px]",
                    index > 0 && "md:border-t md:border-border",
                    active ? "border-foreground bg-card md:bg-card" : "web:hover:bg-card/60",
                    LANDING_FOCUS,
                    "md:web:focus-visible:outline-offset-[-3px]",
                  )}
                  onPress={() => handleSelect(index)}
                  {...choiceKeyProps(index, SHOWCASE_SCENES.length, handleSelect, wide)}
                >
                  {active && fillEnabled && (
                    <View
                      ref={fillRef}
                      testID="showcase-progress"
                      aria-hidden
                      pointerEvents="none"
                      className="absolute inset-0 origin-left scale-x-0 bg-foreground/10"
                    />
                  )}
                  <View className="flex-row items-center justify-between gap-3">
                    <Text
                      className={cn(
                        "text-[15px] font-bold md:text-[22px] md:font-extrabold md:tracking-[-0.02em]",
                        !active && "text-muted-foreground",
                      )}
                    >
                      {item.title}
                    </Text>
                    <Icon
                      as={ChevronDown}
                      size={20}
                      aria-hidden
                      className={cn(
                        "hidden web:motion-safe:transition-transform web:motion-safe:duration-200 md:flex",
                        active ? "rotate-180" : "text-muted-foreground",
                      )}
                    />
                  </View>
                  {active && (
                    <View className="hidden pt-2 md:flex md:h-[84px] min-[1000px]:h-[58px]">
                      <Text
                        nativeID={`${tabId(item.id)}-description`}
                        aria-hidden
                        className={cn(
                          "text-base font-medium leading-[1.55] text-muted-foreground",
                          DESCRIPTION_MOTION,
                        )}
                      >
                        {item.description}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
          <View className="min-h-[52px] justify-start md:hidden">
            <Text
              key={scene.id}
              aria-hidden
              className={cn(
                "text-center text-base leading-[1.6] text-muted-foreground",
                DESCRIPTION_MOTION,
              )}
            >
              {scene.description}
            </Text>
          </View>
        </View>
        <View
          nativeID={PANEL_ID}
          role="tabpanel"
          aria-labelledby={tabId(scene.id)}
          className="w-full md:min-w-0 md:flex-1"
        >
          <View className="relative hidden h-[636px] md:flex">
            <PlatformPicker
              label="데스크톱 화면"
              options={WIDE_PLATFORMS}
              selected={desktop}
              className="absolute left-0 top-0 z-10"
              onSelect={(value) => {
                handleStop();
                setDesktop(value);
              }}
            />
            <ShowcaseFrame
              key={`${scene.id}-${desktop}`}
              media={scene[desktop]}
              frame="bleed"
              className="absolute left-28 right-[min(-24px,calc(616px-50vw))] top-0 max-w-[980px]"
              {...playback}
            />
            <ShowcaseFrame
              key={scene.id}
              media={scene.phone}
              frame="phone"
              className="absolute bottom-0 left-0 z-[2] h-[520px]"
              {...playback}
            />
          </View>
          <View className="items-center gap-4 md:hidden">
            <PlatformPicker
              label="화면"
              options={MOBILE_PLATFORMS}
              selected={mobile}
              onSelect={(value) => {
                handleStop();
                setMobile(value);
              }}
            />
            <View className="h-[530px] w-full items-center justify-center gap-3">
              <ShowcaseFrame
                key={`${scene.id}-${mobile}`}
                media={scene[mobile]}
                frame={mobile === "phone" ? "phone" : "desktop"}
                {...playback}
              />
              {mobile !== "phone" && <ShowcaseDesktopInset media={scene[mobile]} />}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export { LandingShowcase };
