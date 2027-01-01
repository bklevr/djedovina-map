// Copies the two browser libraries from node_modules into vendor/ and refuses to build if either
// file differs from the version pinned in index.html (the same SHA-384 the browser checks).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const files = [
  ["node_modules/maplibre-gl/dist/maplibre-gl.js", "vendor/maplibre-gl-4.7.1.js", "SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj"],
  ["node_modules/maplibre-gl/dist/maplibre-gl.css", "vendor/maplibre-gl-4.7.1.css", "MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V"],
  ["node_modules/@supabase/supabase-js/dist/umd/supabase.js", "vendor/supabase-js-2.112.3.js", "qafw21c/iciq0VXsi9FzkfoQv5I/V0iqE4lSNcKXPnW9/UTJLnv5CcN4FHxVLnKg"],
  ["node_modules/maplibre-gl/LICENSE.txt", "vendor/LICENSE-maplibre-gl.txt", null],
  ["node_modules/@supabase/supabase-js/LICENSE", "vendor/LICENSE-supabase-js.txt", null],
];
const html = readFileSync("index.html", "utf8");
mkdirSync("vendor", { recursive: true });
for (const [src, dst, want] of files) {
  const buf = readFileSync(src);
  if (want) {
    const got = createHash("sha384").update(buf).digest("base64");
    if (got !== want) throw new Error(`${src}: sha384-${got} does not match the pinned sha384-${want}`);
    if (!html.includes(`sha384-${want}`)) throw new Error(`index.html does not pin sha384-${want}`);
  }
  writeFileSync(dst, buf);
  console.log(`${dst} ${buf.length} bytes${want ? " sha384 ok" : ""}`);
}

// Every own script and style gets its content's fingerprint as ?v=, so the browser can keep it for a year
// and still fetch a changed file at once. Nobody has to raise a number by hand.
writeFileSync("index.html", html.replace(/((?:src|href)=")((?:app-[\w-]+|theme)\.(?:js|css))\?v=[\w]+"/g, (m, a, f) =>
  `${a}${f}?v=${createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 10)}"`));
