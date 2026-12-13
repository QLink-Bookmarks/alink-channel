"use dom";

import * as React from "react";

import { Asset } from "expo-asset";

type ShowcaseVideoProps = {
  webm: number;
  mp4: number;
  playing: boolean;
  onFailure: () => void;
};

export default function ShowcaseVideo({ webm, mp4, playing, onFailure }: ShowcaseVideoProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!playing) {
      video.pause();
      return;
    }

    let active = true;
    void video.play().catch((error: unknown) => {
      if (active && !(error instanceof DOMException && error.name === "AbortError")) {
        onFailure();
      }
    });
    return () => {
      active = false;
      video.pause();
    };
  }, [onFailure, playing]);

  return (
    <video
      ref={videoRef}
      aria-hidden
      muted
      loop
      playsInline
      preload="none"
      className="pointer-events-none absolute inset-0 h-full w-full object-fill"
      style={{ opacity: ready ? 1 : 0 }}
      onPlaying={() => setReady(true)}
      onWaiting={() => setReady(false)}
      onError={(event) => {
        if (event.target === event.currentTarget) onFailure();
      }}
    >
      <source
        src={Asset.fromModule(webm).uri}
        type="video/webm"
      />
      <source
        src={Asset.fromModule(mp4).uri}
        type="video/mp4"
        onError={onFailure}
      />
    </video>
  );
}
