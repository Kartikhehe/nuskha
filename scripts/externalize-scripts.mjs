import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
const dest = "out/_next/static/notebook";
await mkdir(dest, { recursive: true });
async function visit(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await visit(path);
      continue;
    }
    if (!path.endsWith(".html")) continue;
    const html = await readFile(path, "utf8");
    const files = new Map();
    const result = html.replace(
      /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
      (tag, attrs, body) => {
        if (
          /\bsrc\s*=/.test(attrs) ||
          !body.trim() ||
          /type\s*=\s*["']application\//i.test(attrs)
        )
          return tag;
        const file = createHash("sha256").update(body).digest("hex") + ".js";
        files.set(file, body);
        return (
          "<script" +
          attrs +
          ' src="/_next/static/notebook/' +
          file +
          '"></script>'
        );
      },
    );
    for (const [file, body] of files) await writeFile(join(dest, file), body);
    await writeFile(path, result);
  }
}
await visit("out");
