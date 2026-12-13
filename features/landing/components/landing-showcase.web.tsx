import * as React from "react";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

import { LANDING_FOCUS, LANDING_FRAME, LANDING_GUTTER, SectionBackdrop } from "./landing-chrome";
import { SHOWCASE_SCENES, type ShowcasePlatform } from "./landing-showcase-data";
import {
  useShowcaseAccordionLayout,
  useShowcaseDocumentVisible,
  useShowcaseIntersection,
  useShowcaseReducedMotion,
  useShowcaseRotation,
} from "./landing-showcase-hooks";
import { getShowcaseChoice } from "./landing-showcase-layout";
import { ShowcaseDesktopInset, ShowcaseFrame } from "./landing-showcase-media.web";

import { ChevronDown, Globe, Puzzle, Smartphone } from "lucide-react-native/icons";
import { vars } from "nativewind";

const TITLE = "Archive, Ask, Action";
const PANEL_ID = "landing-showcase-panel";
const CHIP_DESCRIPTION_ID = "landing-showcase-chip-description";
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
  const accordion = useShowcaseAccordionLayout();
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
      <View
        className={cn(
          LANDING_FRAME,
          "gap-5 min-[1101px]:flex-row min-[1101px]:items-start min-[1101px]:gap-10",
        )}
      >
        <View className="z-10 items-center gap-4 min-[1101px]:basis-[30%] min-[1101px]:items-stretch">
          <View
            ref={pickerRef}
            role="tablist"
            aria-label={TITLE}
            className="flex-row justify-center gap-2 min-[1101px]:flex-col min-[1101px]:gap-0 min-[1101px]:overflow-hidden min-[1101px]:rounded-2xl min-[1101px]:border min-[1101px]:border-border min-[1101px]:bg-card/45"
            {...{ "aria-orientation": accordion ? "vertical" : "horizontal" }}
          >
            {SHOWCASE_SCENES.map((item, index) => {
              const active = selected === index;
              const accordionDescriptionId = `${tabId(item.id)}-description`;
              return (
                <Pressable
                  key={item.id}
                  nativeID={tabId(item.id)}
                  role="tab"
                  aria-label={item.title}
                  aria-selected={active}
                  aria-controls={PANEL_ID}
                  aria-describedby={
                    active ? (accordion ? accordionDescriptionId : CHIP_DESCRIPTION_ID) : undefined
                  }
                  tabIndex={active ? 0 : -1}
                  className={cn(
                    "relative min-h-11 cursor-pointer justify-center overflow-hidden rounded-full border border-border bg-card/55 px-[18px] min-[1101px]:rounded-none min-[1101px]:border-0 min-[1101px]:bg-transparent min-[1101px]:px-5 min-[1101px]:py-[18px]",
                    index > 0 && "min-[1101px]:border-t min-[1101px]:border-border",
                    active
                      ? "border-foreground bg-card min-[1101px]:bg-card"
                      : "web:hover:bg-card/60",
                    LANDING_FOCUS,
                    "min-[1101px]:web:focus-visible:outline-offset-[-3px]",
                  )}
                  onPress={() => handleSelect(index)}
                  {...choiceKeyProps(index, SHOWCASE_SCENES.length, handleSelect, accordion)}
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
                        "text-[15px] font-bold min-[1101px]:text-[22px] min-[1101px]:font-extrabold min-[1101px]:tracking-[-0.02em]",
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
                        "hidden web:motion-safe:transition-transform web:motion-safe:duration-200 min-[1101px]:flex",
                        active ? "rotate-180" : "text-muted-foreground",
                      )}
                    />
                  </View>
                  {active && (
                    <View className="hidden h-[58px] pt-2 min-[1101px]:flex">
                      <Text
                        nativeID={accordionDescriptionId}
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
          <View className="min-h-[52px] justify-start min-[1101px]:hidden">
            <Text
              key={scene.id}
              nativeID={CHIP_DESCRIPTION_ID}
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
          className="w-full min-[1101px]:min-w-0 min-[1101px]:flex-1"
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
              desktopPan={!accordion && scene[desktop].keepCrop ? 12 : undefined}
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
