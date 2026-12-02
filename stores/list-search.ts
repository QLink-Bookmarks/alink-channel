import { create } from "zustand";

type ListSearchState = {
  folderQuery: string;
  setFolderQuery: (value: string) => void;
  todoQuery: string;
  setTodoQuery: (value: string) => void;
  folderSearchOpen: boolean;
  setFolderSearchOpen: (value: boolean) => void;
  todoSearchOpen: boolean;
  setTodoSearchOpen: (value: boolean) => void;
};

const useListSearch = create<ListSearchState>((set) => ({
  folderQuery: "",
  setFolderQuery: (folderQuery) =>
    set((state) => ({
      folderQuery,
      folderSearchOpen: Boolean(folderQuery.trim()) || state.folderSearchOpen,
    })),
  todoQuery: "",
  setTodoQuery: (todoQuery) =>
    set((state) => ({
      todoQuery,
      todoSearchOpen: Boolean(todoQuery.trim()) || state.todoSearchOpen,
    })),
  folderSearchOpen: false,
  setFolderSearchOpen: (folderSearchOpen) => set({ folderSearchOpen }),
  todoSearchOpen: false,
  setTodoSearchOpen: (todoSearchOpen) => set({ todoSearchOpen }),
}));

export { useListSearch };
