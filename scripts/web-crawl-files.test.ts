import { getWebCrawlFiles } from "./web-crawl-files";

it("allows the share detail routes and lists only the landing page for production", () => {
  const { robots, sitemap } = getWebCrawlFiles("production");
  const rules = robots.split("\n");

  expect(rules).toEqual(
    expect.arrayContaining([
      "User-agent: *",
      "Allow: /folders/",
      "Allow: /links/",
      "Disallow: /folders",
      "Disallow: /links",
      "Disallow: /home",
      "Disallow: /login",
      "Sitemap: https://archivelink.app/sitemap.xml",
    ]),
  );
  expect(rules).not.toContain("Disallow: /");
  expect(rules).not.toContain("Disallow: /invite");
  expect(rules).not.toContain("Disallow: /privacy");
  expect(sitemap?.match(/<loc>[^<]+<\/loc>/g)).toEqual(["<loc>https://archivelink.app/</loc>"]);
});

it.each(["preview", "development"])("blocks all paths and omits the sitemap in %s", (variant) => {
  expect(getWebCrawlFiles(variant)).toEqual({
    robots: "User-agent: *\nDisallow: /\n",
    sitemap: null,
  });
});
