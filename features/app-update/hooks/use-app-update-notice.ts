import * as React from "react";
import { AppState } from "react-native";

import { DeviceStorage } from "@/lib/device-storage";
import { useQueryClient } from "@tanstack/react-query";

import type { AppUpdatePlatform, AppVersion } from "../api";
import { appVersionQueryKey, useAppVersionQuery } from "../queries";
import { compareDottedVersions, isDottedVersion } from "../version";

type AppUpdateNotice = AppVersion & { required: boolean };

function useAppUpdateNotice(platform: AppUpdatePlatform, appVersion: string | undefined) {
  const [notice, setNotice] = React.useState<AppUpdateNotice | null>(null);
  const queryClient = useQueryClient();
  const { refetch } = useAppVersionQuery(platform);

  React.useEffect(() => {
    if (!appVersion || !isDottedVersion(appVersion)) return;

    const installedVersion = appVersion;
    const storageKey = `qlink-app-update-${platform}`;
    const queryKey = appVersionQueryKey(platform);
    let lastOffered = DeviceStorage.getItem(storageKey);
    let checkId = 0;
    let appState = AppState.currentState;

    async function checkVersion() {
      const id = ++checkId;
      await queryClient.cancelQueries({ queryKey });
      if (id !== checkId) return;

      const result = await refetch();
      if (id !== checkId) return;
      if (!result.isSuccess) {
        setNotice((current) => (current?.required ? current : null));
        return;
      }

      const data = result.data;
      const { latestVersion, minimumVersion } = data;
      if (compareDottedVersions(installedVersion, latestVersion) >= 0) {
        setNotice(null);
        return;
      }

      if (minimumVersion !== null && compareDottedVersions(installedVersion, minimumVersion) < 0) {
        setNotice({ ...data, required: true });
        return;
      }

      const offeredVersion = await lastOffered;
      if (id !== checkId) return;

      if (
        offeredVersion &&
        isDottedVersion(offeredVersion) &&
        compareDottedVersions(latestVersion, offeredVersion) <= 0
      ) {
        setNotice((current) =>
          current &&
          !current.required &&
          compareDottedVersions(current.latestVersion, latestVersion) === 0
            ? { ...data, required: false }
            : null,
        );
        return;
      }

      lastOffered = Promise.resolve(DeviceStorage.setItem(storageKey, latestVersion)).then(
        () => latestVersion,
      );
      setNotice({ ...data, required: false });
    }

    void checkVersion();
    const subscription = AppState.addEventListener("change", (nextState) => {
      const previousState = appState;
      appState = nextState;
      if (nextState === "active" && previousState !== "active") void checkVersion();
    });

    return () => {
      checkId++;
      subscription.remove();
      void queryClient.cancelQueries({ queryKey });
    };
  }, [appVersion, platform, queryClient, refetch]);

  function dismissNotice() {
    setNotice((current) => (current?.required ? current : null));
  }

  return { notice, dismissNotice };
}

export { useAppUpdateNotice };
