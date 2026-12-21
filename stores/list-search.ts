import { create } from "zustand";

type ListSearchState = {
  folderQuery: string;
  setFolderQuery: (value: string) => void;
  actionQuery: string;
  setActionQuery: (value: string) => void;
  folderSearchOpen: boolean;
  setFolderSearchOpen: (value: boolean) => void;
  actionSearchOpen: boolean;
  setActionSearchOpen: (value: boolean) => void;
};

const useListSearch = create<ListSearchState>((set) => ({
  folderQuery: "",
  setFolderQuery: (folderQuery) =>
    set((state) => ({
      folderQuery,
      folderSearchOpen: Boolean(folderQuery.trim()) || state.folderSearchOpen,
    })),
  actionQuery: "",
  setActionQuery: (actionQuery) =>
    set((state) => ({
      actionQuery,
      actionSearchOpen: Boolean(actionQuery.trim()) || state.actionSearchOpen,
    })),
  folderSearchOpen: false,
  setFolderSearchOpen: (folderSearchOpen) => set({ folderSearchOpen }),
  actionSearchOpen: false,
  setActionSearchOpen: (actionSearchOpen) => set({ actionSearchOpen }),
}));

export { useListSearch };
