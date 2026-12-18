import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
const forbidden = [
  /(?:AKIA|ASIA)[A-Z0-9]{16}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /X-Amz-Signature=[0-9a-f]{64}/i,
];
async function scan(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) {
      await scan(path);
      continue;
    }
    if (!/\.(?:html|js|json|txt|css|vtt|map)$/i.test(path)) continue;
    const content = await readFile(path, "utf8");
    if (forbidden.some((p) => p.test(content)))
      throw Error("Potential private credential in " + path);
    if (
      path.endsWith(".html") &&
      /<script\b(?![^>]*\bsrc=)(?![^>]*application\/)[^>]*>\s*[^<\s]/i.test(
        content,
      )
    )
      throw Error("Executable inline script in " + path);
  }
}
await scan("out");
console.info("Public build passed credential and inline-script checks.");
