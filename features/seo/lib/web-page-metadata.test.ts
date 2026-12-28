import { getWebPageMetadata } from "./web-page-metadata";

it("keeps the landing copy on privacy and only marks the landing indexable", () => {
  const landing = getWebPageMetadata("/", []);

  expect(landing).toMatchObject({ pathname: "/", indexable: true });
  expect(getWebPageMetadata("/privacy", ["privacy"])).toEqual({
    ...landing,
    pathname: "/privacy",
    indexable: false,
  });
  expect(getWebPageMetadata("/", ["(storybook)"])).toEqual({
    ...landing,
    pathname: "/(storybook)/",
    indexable: false,
  });
});

it.each([
  ["/invite", "/invite", "아카링키 폴더 초대"],
  ["/folders/[id]", "/folders/", "아카링키에서 공유한 폴더"],
  ["/links/[id]", "/links/", "아카링키에서 공유한 링크"],
  ["/links/27", "/links/27", "아카링키에서 공유한 링크"],
])("uses share metadata for %s", (path, sharePath, title) => {
  expect(getWebPageMetadata(path, [])).toMatchObject({
    pathname: sharePath,
    title,
    indexable: false,
  });
});

it.each(["/login", "/folders", "/links", "/home", "/settings/imports/[id]"])(
  "uses the default copy and noindex for %s",
  (path) => {
    expect(getWebPageMetadata(path, [])).toMatchObject({
      title: getWebPageMetadata("/", []).title,
      indexable: false,
    });
  },
);
