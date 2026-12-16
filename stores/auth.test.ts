const mockStorage = new Map<string, string>();

jest.mock("@/lib/session-storage", () => ({
  SessionStorage: {
    getItem: (key: string) => Promise.resolve(mockStorage.get(key) ?? null),
    setItem: (key: string, value: string) => mockStorage.set(key, value),
    removeItem: (key: string) => mockStorage.delete(key),
  },
}));

const deviceSettings = {
  "qlink-entry-screen": "LINKS",
  "qlink-forgotten-exclusion-confirm-skipped": "true",
  "qlink-link-card-size": "small",
  "qlink-folder-navigation": JSON.stringify({ isSidebarCollapsed: true }),
  "qlink-settings": JSON.stringify({ display: { theme: "dark", accent: "blue" } }),
};

const pendingItems = {
  "qlink-pending-share": JSON.stringify({ url: "https://example.com/share" }),
  "qlink-pending-invite": JSON.stringify({ token: "pending-invite" }),
};

function verifySettingsReset(scenario: string) {
  return jest.isolateModulesAsync(async () => {
    const { useAuthStore } = jest.requireActual<typeof import("./auth")>("./auth");
    const { useDisplaySettings } =
      jest.requireActual<typeof import("./display-settings")>("./display-settings");
    const { useEntryScreenStore } =
      jest.requireActual<typeof import("./entry-screen")>("./entry-screen");
    const { useFolderNavigation } =
      jest.requireActual<typeof import("./folder-navigation")>("./folder-navigation");
    const { useForgottenExclusionConfirmStore } = jest.requireActual<
      typeof import("./forgotten-exclusion-confirm")
    >("./forgotten-exclusion-confirm");
    const { useLinkCardSizeStore } =
      jest.requireActual<typeof import("./link-card-size")>("./link-card-size");

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(useAuthStore.getState().hasHydrated).toBe(true);

    if (scenario === "sign-out") {
      expect(useAuthStore.getState().accessToken).toBe("active-token");
      expect(useEntryScreenStore.getState().savedEntryScreen).toBe("LINKS");
      expect(useForgottenExclusionConfirmStore.getState().saved).toBe(true);
      expect(useLinkCardSizeStore.getState().linkCardSize).toBe("small");
      expect(useFolderNavigation.getState().isSidebarCollapsed).toBe(true);
      expect(useDisplaySettings.getState().display).toEqual({ theme: "dark", accent: "blue" });
      useAuthStore.getState().authenticate({ accessToken: "refreshed-token" });
      expect(useEntryScreenStore.getState().savedEntryScreen).toBe("LINKS");
      expect(useForgottenExclusionConfirmStore.getState().saved).toBe(true);
      useAuthStore.getState().signOut();
      expect(mockStorage.has("qlink-auth")).toBe(false);
    }

    expect(useEntryScreenStore.getState().savedEntryScreen).toBeNull();
    expect(useForgottenExclusionConfirmStore.getState().saved).toBeNull();
    expect(useLinkCardSizeStore.getState().linkCardSize).toBeNull();
    expect(useFolderNavigation.getState().isSidebarCollapsed).toBe(false);
    expect(useDisplaySettings.getState().display).toEqual({ theme: "light", accent: "gray" });
    expect(Object.fromEntries(mockStorage)).toEqual(pendingItems);
  });
}

it.each(["sign-out", "unauthenticated startup"])("clears settings on %s", async (scenario) => {
  mockStorage.clear();
  for (const [key, value] of Object.entries({ ...deviceSettings, ...pendingItems })) {
    mockStorage.set(key, value);
  }
  if (scenario === "sign-out") {
    mockStorage.set("qlink-auth", JSON.stringify({ accessToken: "active-token" }));
  }
  await verifySettingsReset(scenario);
});
