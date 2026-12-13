import * as React from "react";
import { Pressable, View } from "react-native";

import { cn } from "@/lib/utils";

import { LANDING_FOCUS } from "./landing-chrome";
import type { ShowcaseCrop, ShowcaseMedia } from "./landing-showcase-data";
import { useShowcaseIntersection } from "./landing-showcase-hooks";
import {
  SHOWCASE_DESKTOP_WIDTH,
  getShowcaseCrop,
  getShowcaseDesktopPan,
} from "./landing-showcase-layout";
import ShowcaseVideo from "./landing-showcase-video.web";

import { Image } from "expo-image";

const DESKTOP_FRAME = "overflow-hidden rounded-xl border border-border bg-card";

type ShowcaseFrameProps = {
  media: ShowcaseMedia;
  frame: "phone" | "desktop" | "bleed";
  className?: string;
  desktopPan?: number;
  reducedMotion: boolean;
  documentVisible: boolean;
  onInteract: () => void;
};

function DesktopBar() {
  return (
    <View
      aria-hidden
      testID="showcase-window-bar"
      className="h-[26px] flex-row items-center gap-1.5 border-b border-border-soft bg-muted px-2.5"
    >
      <View className="size-[9px] rounded-full bg-[#FF5F57]" />
      <View className="size-[9px] rounded-full bg-[#FEBC2E]" />
      <View className="size-[9px] rounded-full bg-[#28C840]" />
      <View className="ml-2.5 h-3.5 max-w-[220px] flex-1 rounded-lg bg-card" />
    </View>
  );
}

function ShowcaseStill({ media }: { media: ShowcaseMedia }) {
  const [failed, setFailed] = React.useState(false);

  if (failed) return null;

  return (
    <Image
      source={media.still}
      alt=""
      accessible={false}
      contentFit="fill"
      style={{ width: "100%", height: "100%" }}
      onError={() => setFailed(true)}
    />
  );
}

function ShowcaseScreen({
  crop,
  pan = 0,
  keepCrop = false,
  className,
  children,
}: {
  crop?: ShowcaseCrop;
  pan?: number;
  keepCrop?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const cropAspectRatio = keepCrop && crop ? crop[2] / crop[3] : undefined;
  const screen = (
    <View
      testID={crop ? "showcase-crop" : undefined}
      className="absolute left-0 top-0 h-full w-full"
      style={{
        ...(crop && getShowcaseCrop(crop)),
        transform: [{ translateX: cropAspectRatio ? 0 : -pan }],
      }}
    >
      {children}
    </View>
  );

  return (
    <View
      aria-hidden
      className={cn("relative overflow-hidden bg-muted", className)}
    >
      {cropAspectRatio ? (
        <View
          className="relative h-full self-center overflow-hidden"
          style={{ aspectRatio: cropAspectRatio, transform: [{ translateX: -pan }] }}
        >
          {screen}
        </View>
      ) : (
        screen
      )}
    </View>
  );
}

export function ShowcaseDesktopInset({ media }: { media: ShowcaseMedia }) {
  return (
    <View
      aria-hidden
      testID="showcase-inset"
      className={cn(DESKTOP_FRAME, "w-full max-w-[350px]")}
    >
      <ShowcaseScreen
        crop={media.crop}
        keepCrop={media.keepCrop}
        className="aspect-[4/3]"
      >
        <ShowcaseStill
          key={media.still}
          media={media}
        />
      </ShowcaseScreen>
    </View>
  );
}

export function ShowcaseFrame({
  media,
  frame,
  className,
  desktopPan,
  reducedMotion,
  documentVisible,
  onInteract,
}: ShowcaseFrameProps) {
  const frameRef = React.useRef<View>(null);
  const [visibleWidth, setVisibleWidth] = React.useState(SHOWCASE_DESKTOP_WIDTH);
  const [hasEntered, setHasEntered] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const canPlay = !reducedMotion && !failed;
  const inView = useShowcaseIntersection(frameRef, 0.5, canPlay);
  const isPhone = frame === "phone";
  const isBleeding = frame === "bleed";
  const shouldPan = isBleeding && desktopPan === undefined;

  if (canPlay && inView && !hasEntered) setHasEntered(true);

  React.useEffect(() => {
    if (!shouldPan || !frameRef.current) return;
    const element = frameRef.current as unknown as HTMLElement;
    const observer = new ResizeObserver(([entry]) => setVisibleWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [canPlay, shouldPan]);

  const handleFailure = React.useCallback(() => setFailed(true), []);
  function handlePress() {
    onInteract();
    if (canPlay) setPaused((current) => !current);
  }

  const crop = media.keepCrop ? media.crop : isBleeding ? media.wideCrop : undefined;
  const pan = shouldPan ? getShowcaseDesktopPan(visibleWidth, media.crop, crop) : (desktopPan ?? 0);

  return (
    <Pressable
      ref={frameRef}
      testID={`showcase-frame-${frame}`}
      role={canPlay ? "button" : "img"}
      aria-label={canPlay ? `${media.label}. 눌러서 멈추거나 재생` : media.label}
      aria-pressed={canPlay ? paused : undefined}
      tabIndex={canPlay ? 0 : -1}
      className={cn(
        LANDING_FOCUS,
        canPlay && "cursor-pointer",
        isPhone
          ? "aspect-[1206/2622] h-[480px] rounded-[30px] bg-[#28252D] p-[5px]"
          : isBleeding
            ? "overflow-hidden"
            : "w-full max-w-[350px]",
        className,
      )}
      onPress={handlePress}
    >
      <View
        aria-hidden
        className={cn(
          "web:motion-safe:duration-200 web:motion-safe:animate-in web:motion-safe:fade-in-75",
          isPhone ? "flex-1 overflow-hidden rounded-[25px]" : DESKTOP_FRAME,
        )}
        style={isBleeding ? { width: SHOWCASE_DESKTOP_WIDTH } : undefined}
      >
        {!isPhone && <DesktopBar />}
        <ShowcaseScreen
          crop={crop}
          keepCrop={media.keepCrop}
          pan={pan}
          className={isPhone ? "flex-1" : "aspect-[16/10]"}
        >
          <ShowcaseStill media={media} />
          {canPlay && hasEntered && (
            <ShowcaseVideo
              webm={media.webm}
              mp4={media.mp4}
              playing={inView && documentVisible && !paused}
              onFailure={handleFailure}
            />
          )}
        </ShowcaseScreen>
      </View>
    </Pressable>
  );
}
