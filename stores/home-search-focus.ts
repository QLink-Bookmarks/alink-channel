import { create } from "zustand";

type LinksSearchFocusState = {
  isFocusRequested: boolean;
  requestFocus: () => void;
  clearFocusRequest: () => void;
};

const useLinksSearchFocus = create<LinksSearchFocusState>((set) => ({
  isFocusRequested: false,
  requestFocus: () => set({ isFocusRequested: true }),
  clearFocusRequest: () => set({ isFocusRequested: false }),
}));

export { useLinksSearchFocus };
