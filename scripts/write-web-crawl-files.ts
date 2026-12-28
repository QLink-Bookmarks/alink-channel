import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const outputDir = process.argv[2] ?? "dist";
const appVariant = process.env.APP_VARIANT ?? "production";
const siteUrl = "https://archivelink.app/";
const sitemapPath = join(outputDir, "sitemap.xml");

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

if (appVariant === "production") {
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

  await writeFile(join(outputDir, "robots.txt"), robots);
  await writeFile(sitemapPath, sitemap);
} else {
  await writeFile(join(outputDir, "robots.txt"), "User-agent: *\nDisallow: /\n");
  await rm(sitemapPath, { force: true });
}
