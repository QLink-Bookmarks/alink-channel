import * as React from "react";

type ListSearchState = {
  folderQuery: string;
  setFolderQuery: (value: string) => void;
  todoQuery: string;
  setTodoQuery: (value: string) => void;
};

const ListSearchContext = React.createContext<ListSearchState>({
  folderQuery: "",
  setFolderQuery: () => {},
  todoQuery: "",
  setTodoQuery: () => {},
});

function useListSearch() {
  return React.use(ListSearchContext);
}

export { ListSearchContext, useListSearch };
