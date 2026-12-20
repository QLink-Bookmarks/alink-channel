import { type LinkCardSize, normalizeLinkCardSize } from "@/features/links/lib/link-card-size";
import { DeviceStorage } from "@/lib/device-storage";

import { create } from "zustand";

type LinkCardSizeState = {
  /** The size picked on this device; null until one is picked. */
  linkCardSize: LinkCardSize | null;
  hasHydrated: boolean;
  setLinkCardSize: (linkCardSize: LinkCardSize) => void;
};

const LINK_CARD_SIZE_STORAGE_KEY = "qlink-link-card-size";

const useLinkCardSizeStore = create<LinkCardSizeState>()((set) => ({
  linkCardSize: null,
  hasHydrated: false,
  setLinkCardSize: (linkCardSize) => set({ linkCardSize }),
}));

function writeLinkCardSize(linkCardSize: LinkCardSize | null) {
  if (linkCardSize) {
    void DeviceStorage.setItem(LINK_CARD_SIZE_STORAGE_KEY, linkCardSize);
  }
}

function applyPersistedLinkCardSize(raw: string | null) {
  const { hasHydrated, linkCardSize } = useLinkCardSizeStore.getState();
  if (hasHydrated) return;
  useLinkCardSizeStore.setState({
    linkCardSize: linkCardSize ?? normalizeLinkCardSize(raw),
    hasHydrated: true,
  });
  writeLinkCardSize(linkCardSize);
}

function hydrateLinkCardSize() {
  const stored = DeviceStorage.getItem(LINK_CARD_SIZE_STORAGE_KEY);
  if (stored instanceof Promise) {
    void stored.catch(() => null).then(applyPersistedLinkCardSize);
    return;
  }
  applyPersistedLinkCardSize(stored);
}

useLinkCardSizeStore.subscribe((state, previous) => {
  if (previous.hasHydrated && state.linkCardSize !== previous.linkCardSize) {
    writeLinkCardSize(state.linkCardSize);
  }
});

hydrateLinkCardSize();

function clearLinkCardSize() {
  useLinkCardSizeStore.setState({ linkCardSize: null, hasHydrated: true });
  void DeviceStorage.removeItem(LINK_CARD_SIZE_STORAGE_KEY);
}

export { LINK_CARD_SIZE_STORAGE_KEY, clearLinkCardSize, useLinkCardSizeStore };
