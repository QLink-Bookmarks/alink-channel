const mockMemory = new Map<string, string>();
const mockGetItem = jest.fn();

jest.mock("@/lib/device-storage", () => ({
  DeviceStorage: {
    getItem: (key: string) => mockGetItem(key),
    setItem: (key: string, value: string) => mockMemory.set(key, value),
    removeItem: (key: string) => mockMemory.delete(key),
  },
}));

type StoreModule = typeof import("./entry-screen");

function loadStore() {
  let loaded!: StoreModule;
  jest.isolateModules(() => {
    loaded = jest.requireActual<StoreModule>("./entry-screen");
  });
  return loaded;
}

beforeEach(() => {
  mockMemory.clear();
  mockGetItem.mockReset().mockImplementation((key: string) => mockMemory.get(key) ?? null);
});

it.each([undefined, "invalid"])("has no cached screen for %s", (stored) => {
  if (stored) mockMemory.set("qlink-entry-screen", stored);
  const { useEntryScreenStore: store } = loadStore();
  expect(store.getState()).toMatchObject({ hasHydrated: true, savedEntryScreen: null });
});

it("restores the last saved screen and persists only confirmed changes", () => {
  mockMemory.set("qlink-entry-screen", "LINKS");
  const { useEntryScreenStore: store } = loadStore();
  expect(store.getState().savedEntryScreen).toBe("LINKS");
  store.setState({ pendingEntryScreen: "HOME" });
  expect(mockMemory.get("qlink-entry-screen")).toBe("LINKS");
  store.setState({ savedEntryScreen: "HOME", pendingEntryScreen: null });
  expect(mockMemory.get("qlink-entry-screen")).toBe("HOME");
});

it("keeps the server value when the device read finishes later", async () => {
  let finishRead!: (value: string | null) => void;
  mockGetItem.mockReturnValue(new Promise<string | null>((resolve) => (finishRead = resolve)));
  const { useEntryScreenStore: store } = loadStore();
  expect(store.getState().hasHydrated).toBe(false);
  store.setState({ savedEntryScreen: "HOME" });
  finishRead("LINKS");
  await Promise.resolve();
  await Promise.resolve();
  expect(store.getState()).toMatchObject({ hasHydrated: true, savedEntryScreen: "HOME" });
  expect(mockMemory.get("qlink-entry-screen")).toBe("HOME");
});

it("allows entry if device storage cannot be read", async () => {
  mockGetItem.mockRejectedValue(new Error("Storage unavailable"));
  const { useEntryScreenStore: store } = loadStore();
  await Promise.resolve();
  await Promise.resolve();
  expect(store.getState()).toMatchObject({ hasHydrated: true, savedEntryScreen: null });
});

it("clears the device copy and ignores an earlier read that finishes after sign-out", async () => {
  let finishRead!: (value: string | null) => void;
  mockMemory.set("qlink-entry-screen", "LINKS");
  mockGetItem.mockReturnValue(new Promise<string | null>((resolve) => (finishRead = resolve)));
  const { useEntryScreenStore: store, clearEntryScreen } = loadStore();
  store.setState({ pendingEntryScreen: "HOME" });

  clearEntryScreen();
  finishRead("LINKS");
  await Promise.resolve();
  await Promise.resolve();

  expect(store.getState()).toMatchObject({
    hasHydrated: true,
    pendingEntryScreen: null,
    savedEntryScreen: null,
  });
  expect(mockMemory.has("qlink-entry-screen")).toBe(false);
});
