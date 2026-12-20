const STORAGE_KEY = "qlink-forgotten-exclusion-confirm-skipped";
const mockStorage = new Map<string, string>();
const mockGetItem = jest.fn();

jest.mock("@/lib/device-storage", () => ({
  DeviceStorage: {
    getItem: (key: string) => mockGetItem(key),
    setItem: (key: string, value: string) => mockStorage.set(key, value),
    removeItem: (key: string) => mockStorage.delete(key),
  },
}));

function loadStore() {
  type StoreModule = typeof import("./forgotten-exclusion-confirm");
  let loaded!: StoreModule;
  jest.isolateModules(() => {
    loaded = jest.requireActual<StoreModule>("./forgotten-exclusion-confirm");
  });
  return loaded;
}

beforeEach(() => {
  mockStorage.clear();
  mockGetItem.mockReset().mockImplementation((key: string) => mockStorage.get(key) ?? null);
});

it.each([
  [null, null],
  ["invalid", null],
  ["false", false],
  ["true", true],
])("restores stored %s as %s", (stored, saved) => {
  if (stored !== null) mockStorage.set(STORAGE_KEY, stored);
  const { useForgottenExclusionConfirmStore: store } = loadStore();
  expect(store.getState()).toMatchObject({ hasHydrated: true, saved });
});

it("persists only the confirmed preference", () => {
  const { useForgottenExclusionConfirmStore: store } = loadStore();
  store.setState({ pending: { value: true, showSaveError: true } });
  expect(mockStorage.has(STORAGE_KEY)).toBe(false);
  store.setState({ saved: true, pending: null });
  expect(mockStorage.get(STORAGE_KEY)).toBe("true");
  store.setState({ saved: false });
  expect(mockStorage.get(STORAGE_KEY)).toBe("false");
});

it.each(["new server value", "sign-out"])("keeps %s over a late device read", async (scenario) => {
  let finishRead!: (value: string | null) => void;
  mockGetItem.mockReturnValue(new Promise<string | null>((resolve) => (finishRead = resolve)));
  const { useForgottenExclusionConfirmStore: store, clearForgottenExclusionConfirm } = loadStore();

  store.setState({ pending: { value: true, showSaveError: false } });
  if (scenario === "new server value") {
    store.setState({ saved: false, pending: null });
  } else {
    clearForgottenExclusionConfirm();
  }
  finishRead("true");
  await Promise.resolve();
  await Promise.resolve();

  const saved = scenario === "new server value" ? false : null;
  expect(store.getState()).toMatchObject({ hasHydrated: true, pending: null, saved });
  expect(mockStorage.get(STORAGE_KEY)).toBe(saved === null ? undefined : "false");
});
