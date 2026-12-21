import type { ReactNode } from "react";
import { Linking, Pressable } from "react-native";

type PostLinkAnchorProps = {
  url: string;
  label: string;
  children: ReactNode;
};

function PostLinkAnchor({ url, label, children }: PostLinkAnchorProps) {
  function handlePress() {
    void Linking.openURL(url);
  }

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="link"
      className="min-h-7 max-w-full flex-row items-center gap-2 self-start active:opacity-70"
      hitSlop={{ top: 8, bottom: 8 }}
      onPress={handlePress}
    >
      {children}
    </Pressable>
  );
}

export { PostLinkAnchor };
export type { PostLinkAnchorProps };
