import * as React from "react";
import { ScrollView, View } from "react-native";

import { getNativeThemeVars } from "@/lib/theme-vars";

import { LANDING_COLOR_VARS, LANDING_SCROLL_ID, getSavedLandingPosition } from "./landing-chrome";
import { LandingFeatures } from "./landing-features";
import { LandingFinal, LandingFooter } from "./landing-final";
import { LandingHeader } from "./landing-header";
import { LandingHero } from "./landing-hero";
import { LandingShowcase } from "./landing-showcase.web";

import { vars } from "nativewind";

let poppedHistoryId: string | undefined;

if (typeof window !== "undefined") {
  window.addEventListener(
    "popstate",
    (event) => {
      poppedHistoryId = event.state?.id;
    },
    true,
  );
}

function WebLanding() {
  React.useEffect(() => {
    const viewport = document.getElementById(LANDING_SCROLL_ID);
    const id = window.history.state?.id;
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (!viewport || typeof id !== "string") return;
    if (id !== poppedHistoryId && navigation?.type !== "back_forward") return;
    poppedHistoryId = undefined;
    void getSavedLandingPosition(id).then((scrollTop) => {
      if (scrollTop !== undefined) viewport.scrollTop = scrollTop;
    });
  }, []);

  return (
    <View
      className="flex-1 bg-background"
      style={vars({ ...getNativeThemeVars("light", "gray"), ...LANDING_COLOR_VARS })}
    >
      <LandingHeader />
      <ScrollView
        nativeID={LANDING_SCROLL_ID}
        className="min-h-0 flex-1"
        contentInsetAdjustmentBehavior="automatic"
      >
        <View
          role="main"
          className="w-full"
        >
          <LandingHero />
          <LandingShowcase />
          <LandingFeatures />
          <LandingFinal />
        </View>
        <LandingFooter />
      </ScrollView>
    </View>
  );
}

export { WebLanding };
