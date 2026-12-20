import { join } from "node:path";

const port = Number(process.env.PLAYWRIGHT_STATIC_PORT);

Bun.serve({
  hostname: "localhost",
  port,
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const dynamic = path.replace(
      /\/(links|folders|announcements|feedbacks|settings\/imports)\/[^/]+$/,
      "/$1/[id]",
    );
    for (const candidate of [
      path,
      `${path}.html`,
      join(path, "index.html"),
      `${dynamic}.html`,
      "/index.html",
    ]) {
      const file = Bun.file(join("dist", candidate));
      if (await file.exists()) return new Response(file);
    }
    return new Response("Not found", { status: 404 });
  },
});
