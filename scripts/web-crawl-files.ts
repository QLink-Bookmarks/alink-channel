const siteUrl = "https://archivelink.app/";
const disallowedPaths = [
  "/home",
  "/settings",
  "/notifications",
  "/actions",
  "/feedbacks",
  "/announcements",
  "/share",
  "/login",
  "/agreements",
  "/auth/",
  "/qr-scan",
  "/folders",
  "/links",
  "/(",
  "/%28",
  "/_sitemap",
  "/+not-found",
];

function getWebCrawlFiles(appVariant: string): { robots: string; sitemap: string | null } {
  if (appVariant !== "production") {
    return { robots: "User-agent: *\nDisallow: /\n", sitemap: null };
  }

  const robots = [
    "User-agent: *",
    "Allow: /folders/",
    "Allow: /links/",
    ...disallowedPaths.map((path) => `Disallow: ${path}`),
    `Sitemap: ${siteUrl}sitemap.xml`,
    "",
  ].join("\n");
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteUrl}</loc>
  </url>
</urlset>
`;

  return { robots, sitemap };
}

export { getWebCrawlFiles };
