import * as React from "react";
import { Keyboard, type KeyboardEvent, type View } from "react-native";

import { getKeyboardOverlap } from "./share-sheet-height";

function useShareKeyboard() {
  const rootRef = React.useRef<View>(null);
  const [rootFrame, setRootFrame] = React.useState({ top: 0, height: 0 });
  const [keyboardTop, setKeyboardTop] = React.useState<number | null>(null);

  const handleRootLayout = React.useCallback(() => {
    rootRef.current?.measureInWindow((_x, top, _width, height) => {
      setRootFrame({ top, height });
    });
  }, []);

  React.useEffect(() => {
    function handleShow(event: KeyboardEvent) {
      Keyboard.scheduleLayoutAnimation(event);
      handleRootLayout();
      setKeyboardTop(event.endCoordinates.screenY);
    }

    function handleHide(event: KeyboardEvent) {
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardTop(null);
    }

    const subscriptions = [
      Keyboard.addListener("keyboardWillShow", handleShow),
      Keyboard.addListener("keyboardDidShow", handleShow),
      Keyboard.addListener("keyboardWillHide", handleHide),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [handleRootLayout]);

  const overlap =
    keyboardTop === null ? 0 : getKeyboardOverlap(rootFrame.top, rootFrame.height, keyboardTop);
  return { rootRef, handleRootLayout, overlap };
}

export { useShareKeyboard };
