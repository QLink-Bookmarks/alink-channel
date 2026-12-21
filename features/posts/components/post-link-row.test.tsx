import { Linking } from "react-native";

import { fireEvent, render, screen } from "@testing-library/react-native";

import { parsePostContent } from "../lib/parse-post-content";
import { PostLinkRow } from "./post-link-row";

describe("PostLinkRow", () => {
  const url = "http://example.com:8080/a(b)?q=[x%5D%7Cy%7C#부분";
  const label = "예시 ］｜ 제목";

  it("keeps the browser destination and accessibility name from the two-field tag", () => {
    expect(parsePostContent(`앞 문단 [link:${label}|${url}] 뒤 문단`)).toEqual([
      { kind: "text", value: "앞 문단 " },
      { kind: "link", label, url },
      { kind: "text", value: " 뒤 문단" },
    ]);

    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    try {
      render(
        <PostLinkRow
          label={label}
          url={url}
        />,
      );
      const link = screen.getByRole("link", { name: label });
      expect(link.props.hitSlop).toEqual({ top: 8, bottom: 8 });
      fireEvent.press(link);
      expect(openUrl).toHaveBeenCalledTimes(1);
      expect(openUrl).toHaveBeenCalledWith(url);
    } finally {
      openUrl.mockRestore();
    }
  });

  it("keeps a link icon until the HTTPS favicon loads and restores it on failure", () => {
    render(
      <PostLinkRow
        label={label}
        url={url}
      />,
    );

    const favicon = screen.getByTestId("post-link-favicon", { includeHiddenElements: true });
    expect(favicon.props.source).toEqual([
      expect.objectContaining({ uri: "https://example.com:8080/favicon.ico" }),
    ]);
    expect(screen.getByTestId("post-link-fallback", { includeHiddenElements: true })).toBeTruthy();

    fireEvent(favicon, "load", { nativeEvent: {} });
    expect(screen.queryByTestId("post-link-fallback", { includeHiddenElements: true })).toBeNull();

    fireEvent(favicon, "error", { nativeEvent: { error: "Image unavailable" } });
    expect(screen.getByTestId("post-link-fallback", { includeHiddenElements: true })).toBeTruthy();
  });

  it.each([
    ["https://www.youtube.com/@channel", "https://www.youtube.com/favicon.ico"],
    ["https://example.com/article:12/", "https://example.com/favicon.ico"],
    ["https://reader:pass@[2001:db8::1]:8443/@channel", "https://[2001:db8::1]:8443/favicon.ico"],
  ])("uses the hostname for %s", (destination, faviconUrl) => {
    render(
      <PostLinkRow
        label={label}
        url={destination}
      />,
    );
    const favicon = screen.getByTestId("post-link-favicon", { includeHiddenElements: true });
    expect(favicon.props.source).toEqual([expect.objectContaining({ uri: faviconUrl })]);
  });
});
