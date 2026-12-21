import * as React from "react";
import { View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

import { PostLinkAnchor } from "./post-link-anchor";

import { Image } from "expo-image";
import { Link } from "lucide-react-native/icons";

type PostLinkRowProps = {
  label: string;
  url: string;
};

function getFaviconUrl(url: string) {
  const authority = /^https?:\/\/([^/?#\\]+)/i.exec(url)?.[1];
  const host = authority?.slice(authority.lastIndexOf("@") + 1);
  return host ? `https://${host}/favicon.ico` : undefined;
}

function PostLinkIcon({ faviconUrl }: { faviconUrl?: string }) {
  const [loaded, setLoaded] = React.useState(false);

  return (
    <View
      className="size-4 shrink-0"
      testID={loaded ? undefined : "post-link-fallback"}
      aria-hidden
    >
      {faviconUrl ? (
        <Image
          testID="post-link-favicon"
          source={{ uri: faviconUrl }}
          contentFit="contain"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 16,
            height: 16,
            opacity: loaded ? 1 : 0,
          }}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
        />
      ) : null}
      {loaded ? null : (
        <Icon
          as={Link}
          className="text-foreground"
          size={16}
        />
      )}
    </View>
  );
}

function PostLinkRow({ label, url }: PostLinkRowProps) {
  const faviconUrl = getFaviconUrl(url);

  return (
    <PostLinkAnchor
      label={label}
      url={url}
    >
      <PostLinkIcon
        key={faviconUrl}
        faviconUrl={faviconUrl}
      />
      <Text
        className="min-w-0 shrink text-base font-bold text-foreground underline web:underline-offset-4"
        numberOfLines={1}
      >
        {label}
      </Text>
    </PostLinkAnchor>
  );
}

export { PostLinkRow };
