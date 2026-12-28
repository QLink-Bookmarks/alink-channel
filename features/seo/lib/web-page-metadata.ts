const defaultCopy = {
  title: "아카링키 ArcaLinki — AI가 도와주는 북마크 아카이브",
  description: "저장은 간편하게, 정리는 스마트하게 🧐 AI가 도와주는 북마크 아카이브",
};

const inviteCopy = {
  title: "아카링키 폴더 초대",
  description: "아카링키 폴더에 초대받았어요. 함께 링크를 모아 보세요.",
};

const folderCopy = {
  title: "아카링키에서 공유한 폴더",
  description: "아카링키에 모아 둔 링크 폴더를 확인해 보세요.",
};

const linkCopy = {
  title: "아카링키에서 공유한 링크",
  description: "아카링키에 저장한 링크를 확인해 보세요.",
};

function getWebPageMetadata(pathname: string, segments: readonly string[]) {
  const path = pathname.replace(/\/$/, "") || "/";
  const shareMatch = /^\/(folders|links)\/([^/]+)$/.exec(path);
  const isStorybook = segments[0] === "(storybook)";

  if (shareMatch) {
    const [, resource, id] = shareMatch;
    return {
      ...(resource === "folders" ? folderCopy : linkCopy),
      pathname: id === "[id]" ? `/${resource}/` : path,
      indexable: false,
    };
  }

  return {
    ...(path === "/invite" ? inviteCopy : defaultCopy),
    pathname: isStorybook ? "/(storybook)/" : path.replace(/\[id\]$/, ""),
    indexable: path === "/" && !isStorybook,
  };
}

export { getWebPageMetadata };
