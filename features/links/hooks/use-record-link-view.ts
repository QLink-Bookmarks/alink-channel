import * as React from "react";

import { getAccessTokenFromStore } from "@/stores/auth";

import { useRecordLinkViewMutation } from "../mutations";

function useRecordLinkView() {
  const { mutate } = useRecordLinkViewMutation();

  return React.useCallback(
    (linkId: number) => {
      const authToken = getAccessTokenFromStore();
      if (authToken) mutate({ linkId, authToken });
    },
    [mutate],
  );
}

export { useRecordLinkView };
