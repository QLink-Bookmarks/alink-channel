import { getWebCrawlFiles } from "./web-crawl-files";

import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const outputDir = process.argv[2] ?? "dist";
const appVariant = process.env.APP_VARIANT ?? "production";
const sitemapPath = join(outputDir, "sitemap.xml");

const { robots, sitemap } = getWebCrawlFiles(appVariant);
await writeFile(join(outputDir, "robots.txt"), robots);

if (sitemap) {
  await writeFile(sitemapPath, sitemap);
} else {
  await rm(sitemapPath, { force: true });
}
