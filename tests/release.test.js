import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const html = readFileSync(join(import.meta.dirname, "..", "release", "SSBuildPro.html"), "utf8");

function pageShell(source) {
  return source
    .replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, "<script$1></script>")
    .replace(/<style\b([^>]*)>[\s\S]*?<\/style>/gi, "<style$1></style>");
}

test("release file is one classic script with the app inlined", () => {
  const shell = pageShell(html);
  assert.match(html, /SSBuildPro/);
  assert.match(html, /0\.5\.0/);
  assert.doesNotMatch(html, /SSBP_PASSCODE|__unlock/);
  assert.match(html, /Main column pipe/);
  assert.match(html, /\(\(\)\s*=>\s*\{|\(function\s*\(\)\s*\{/);
  assert.equal((shell.match(/<script\b/gi) || []).length, 1, "expected a single inline script");
  assert.doesNotMatch(shell, /type\s*=\s*["']module["']/i);
  assert.doesNotMatch(shell, /importmap/i);
  assert.doesNotMatch(html, /sourceMappingURL/);
  assert.doesNotMatch(shell, /<script\b[^>]*\bsrc\s*=/i);
  assert.doesNotMatch(shell, /<link\b/i);
  assert.doesNotMatch(shell, /\.\/main\.js|\.\/styles\.css|\.\/vendor\//);
});

test("built file contains no external src or href URLs", () => {
  const shell = pageShell(html);

  const urls = [];
  const tagRe = /<[^>]+>/g;
  let tag;
  while ((tag = tagRe.exec(shell))) {
    const attrRe = /\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let attr;
    while ((attr = attrRe.exec(tag[0]))) {
      urls.push(attr[1] ?? attr[2]);
    }
  }
  assert.deepEqual(urls, [], `markup src/href: ${urls.join(", ")}`);

  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]);
  assert.ok(styles.length >= 1, "expected inlined CSS");
  for (const css of styles) {
    assert.equal(/url\s*\(/i.test(css), false, "stylesheet url() would load another file");
    assert.equal(/@import/i.test(css), false);
  }

  assert.equal(/https?:\/\//i.test(shell), false, "page shell still points at a network URL");
  assert.doesNotMatch(shell, /manifest\.webmanifest|serviceWorker|ssbuildpro-host/);
});

test("hosted manifest and Netlify publish folder", () => {
  const root = join(import.meta.dirname, "..");
  const manifest = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.name, "SSBuildPro");
  assert.equal(manifest.short_name, "SSBuildPro");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.length >= 2);
  const blob = JSON.stringify(manifest).toLowerCase();
  assert.equal(blob.includes("portagrace"), false);
  assert.equal(blob.includes("exsel"), false);
  for (const icon of manifest.icons) {
    assert.equal(/^https?:/i.test(icon.src), false, icon.src);
    assert.ok(readFileSync(join(root, icon.src)).length > 32);
  }
  const netlify = readFileSync(join(root, "netlify.toml"), "utf8");
  assert.match(netlify, /publish\s*=\s*"site"/);
  assert.doesNotMatch(netlify, /publish\s*=\s*"(dist|build|out)"/);
  const site = readFileSync(join(root, "site", "index.html"), "utf8");
  assert.match(site, /rel="manifest"/);
  assert.match(site, /name="ssbuildpro-host" content="site"/);
  assert.match(site, /0\.5\.0/);
  assert.match(site, /name="roof-profile"/);
  assert.match(site, /name="door-list"/);
  assert.match(netlify, /functions\s*=\s*"netlify\/functions"/);
  assert.match(site, /name="send-to-skylar"/);
  assert.match(site, /data-netlify="true"/);
  const sw = readFileSync(join(root, "sw.js"), "utf8");
  assert.match(sw, /ssbuildpro-0\.5\.0/);
  assert.match(sw, /mode === "navigate"/);
  assert.doesNotMatch(sw, /index\.html/);
  assert.equal(readFileSync(join(root, "site", "sw.js"), "utf8"), sw);
  assert.ok(readFileSync(join(root, "site", "manifest.webmanifest")).includes("SSBuildPro"));
});
