import { getWebPageMetadata } from "./web-page-metadata";

it("keeps the landing copy on privacy and only marks the landing indexable", () => {
  const landing = getWebPageMetadata("/", []);

  expect(landing).toMatchObject({ ogPathname: "/", indexable: true });
  expect(getWebPageMetadata("/privacy", ["privacy"])).toEqual({
    ...landing,
    ogPathname: "/privacy",
    indexable: false,
  });
  expect(getWebPageMetadata("/", ["(storybook)"])).toEqual({
    ...landing,
    ogPathname: "/(storybook)/",
    indexable: false,
  });
});

it.each([
  ["/invite", "/invite", "아카링키 폴더 초대"],
  ["/folders/[id]", null, "아카링키에서 공유한 폴더"],
  ["/links/[id]", null, "아카링키에서 공유한 링크"],
  ["/folders/27", "/folders/27", "아카링키에서 공유한 폴더"],
  ["/links/27", "/links/27", "아카링키에서 공유한 링크"],
])("uses share metadata for %s", (path, sharePath, title) => {
  expect(getWebPageMetadata(path, [])).toMatchObject({
    ogPathname: sharePath,
    title,
    indexable: false,
  });
});

it.each([
  ["/login", "/login"],
  ["/folders", "/folders"],
  ["/links", "/links"],
  ["/home", "/home"],
  ["/settings/imports/[id]", "/settings/imports/"],
])("uses the default copy and noindex for %s", (path, ogPathname) => {
  expect(getWebPageMetadata(path, [])).toMatchObject({
    title: getWebPageMetadata("/", []).title,
    ogPathname,
    indexable: false,
  });
});
