import http from "node:http";
import { open, stat } from "node:fs/promises";
import path from "node:path";
import { securityHeaders } from "../next.config.mjs";
const root = path.resolve("out");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "application/javascript",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".vtt": "text/vtt",
  ".mp3": "audio/mpeg",
  ".webmanifest": "application/manifest+json",
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    let name = decodeURIComponent(url.pathname);
    if (/^\/recipe\/[\w-]+\/?$/.test(name)) name = "/recipe/view/";
    if (/^\/r\/[\w-]+\/?$/.test(name)) name = "/r/view/";
    if (/^\/app\/r\/[\w-]+\/timeline\/?$/.test(name))
      name = "/app/r/view/timeline/";
    if (/^\/pucho\/[\w-]+\/?$/.test(name)) name = "/pucho/view/";
    if (/^\/app\/family\/[\w-]+\/book\/?$/.test(name))
      name = "/app/family/view/book/";
    if (/^\/app\/family\/[\w-]+\/dictionary\/?$/.test(name))
      name = "/app/family/view/dictionary/";
    let file = path.resolve(root, "." + name);
    if (file !== root && !file.startsWith(root + path.sep)) throw Error();
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    const handle = await open(file);
    for (const h of securityHeaders) res.setHeader(h.key, h.value);
    res.setHeader(
      "Content-Type",
      mime[path.extname(file)] ?? "application/octet-stream",
    );
    // Byte ranges, so video can seek as it does behind CloudFront.
    const size = (await handle.stat()).size;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    let start = 0,
      end = size - 1;
    res.setHeader("Accept-Ranges", "bytes");
    if (range && (range[1] || range[2])) {
      start = range[1]
        ? Number(range[1])
        : Math.max(0, size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : end;
      if (start > end || start >= size) {
        await handle.close();
        res.writeHead(416, { "Content-Range": "bytes */" + size });
        res.end();
        return;
      }
      res.writeHead(206, {
        "Content-Range": "bytes " + start + "-" + end + "/" + size,
        "Content-Length": end - start + 1,
      });
    } else res.setHeader("Content-Length", size);
    handle
      .createReadStream({ start, end })
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    res.writeHead(404);
    res.end("Page unavailable");
  }
});
server.listen(Number(process.env.PORT ?? 3000), "127.0.0.1");
