import { create } from "zustand";

type ListSearchState = {
  folderQuery: string;
  setFolderQuery: (value: string) => void;
  todoQuery: string;
  setTodoQuery: (value: string) => void;
  searchOpen: boolean;
  setSearchOpen: (value: boolean) => void;
};

const useListSearch = create<ListSearchState>((set) => ({
  folderQuery: "",
  setFolderQuery: (folderQuery) => set({ folderQuery }),
  todoQuery: "",
  setTodoQuery: (todoQuery) => set({ todoQuery }),
  searchOpen: false,
  setSearchOpen: (searchOpen) => set({ searchOpen }),
}));

export { useListSearch };
