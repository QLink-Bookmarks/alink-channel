import type { ComponentProps, ComponentType } from "react";
import { View } from "react-native";

import type { PostLinkAnchorProps } from "./post-link-anchor";

const Anchor = View as unknown as ComponentType<
  ComponentProps<typeof View> & {
    href: string;
    hrefAttrs: { target: string; rel: string };
  }
>;

function PostLinkAnchor({ url, label, children }: PostLinkAnchorProps) {
  return (
    <Anchor
      accessibilityLabel={label}
      className="-my-2 min-h-11 max-w-full flex-row items-center gap-2 self-start no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      href={url}
      hrefAttrs={{ target: "_blank", rel: "noopener noreferrer" }}
    >
      {children}
    </Anchor>
  );
}

export { PostLinkAnchor };
