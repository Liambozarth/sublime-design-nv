#!/usr/bin/env node
/**
 * Post-deploy image sanity check.
 *
 * Fetches each target URL's HTML, extracts every <img src=...> and
 * <video poster=...> that points to a Cloudinary asset (or any
 * absolute image URL), HEADs each one, and exits non-zero if any
 * return non-200.
 *
 * Catches the whole family of "Cloudinary endpoint mismatch" bugs that
 * have shipped black hero backgrounds three sprints in a row.
 *
 * Usage:
 *   node scripts/check-public-images.mjs <url> [<url> ...]
 *
 * Sprint 21.29.
 */

const TARGETS = process.argv.slice(2);
if (TARGETS.length === 0) {
  console.error("Usage: check-public-images.mjs <url> [<url> ...]");
  process.exit(2);
}

// Matches src="https://..." and poster="https://..." (single or double quotes).
const IMAGE_ATTR_RE = /(?:src|poster)=["'](https?:\/\/[^"']+)["']/gi;

// CDNs we don't need to probe — they're not image assets.
const SKIP_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

function isImageUrl(url) {
  if (SKIP_HOSTS.some((h) => url.includes(h))) return false;
  if (url.includes("cloudinary.com")) return true;
  if (/\.(png|jpg|jpeg|webp|gif|avif|svg)(\?|$)/i.test(url)) return true;
  return false;
}

async function headOk(url) {
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow" });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, status: 0, error: String(err) };
  }
}

let anyFailed = false;

for (const target of TARGETS) {
  console.log(`\n→ ${target}`);
  let html;
  try {
    const res = await fetch(target, { redirect: "follow" });
    if (!res.ok) {
      console.error(`  PAGE FAILED: HTTP ${res.status}`);
      anyFailed = true;
      continue;
    }
    html = await res.text();
  } catch (err) {
    console.error(`  PAGE FAILED: ${err}`);
    anyFailed = true;
    continue;
  }

  const urls = new Set();
  for (const m of html.matchAll(IMAGE_ATTR_RE)) {
    if (isImageUrl(m[1])) urls.add(m[1]);
  }

  console.log(`  Found ${urls.size} image URL(s)`);

  if (urls.size === 0) continue;

  const results = await Promise.all(
    [...urls].map(async (url) => ({ url, ...(await headOk(url)) })),
  );

  const failures = results.filter((r) => !r.ok);
  if (failures.length > 0) {
    console.error(`  ✖ ${failures.length} FAILED:`);
    for (const f of failures) {
      console.error(`    [${f.status}] ${f.url}`);
    }
    anyFailed = true;
  } else {
    console.log(`  ✓ All ${urls.size} images returned 2xx`);
  }
}

if (anyFailed) {
  console.error("\n✖ Post-deploy image check FAILED");
  process.exit(1);
}
console.log("\n✓ Post-deploy image check passed");
