#!/usr/bin/env node
/**
 * Post-deploy image sanity check — headless-browser edition.
 *
 * For each target URL:
 *   1. Loads the page in headless Chromium and waits for networkidle +
 *      a short settle so React hydration + lazy loaders all run.
 *   2. Collects every image the browser actually knows about:
 *        - <img src> (currentSrc, so srcset winners are counted)
 *        - <video> src and poster
 *        - <source srcset>
 *        - CSS background-image url(...) from every computed style
 *   3. HEADs each absolute URL and reports failures with HTTP status.
 *
 * Catches the whole family of Cloudinary endpoint mismatch bugs that
 * have shipped black hero backgrounds three sprints in a row, AND any
 * client-hydrated image a plain HTML regex would miss.
 *
 * Usage:
 *   node scripts/check-public-images.mjs <url> [<url> ...]
 *
 * Sprint 21.29 → 21.30 (headless).
 */

import { chromium } from "playwright";

const TARGETS = process.argv.slice(2);
if (TARGETS.length === 0) {
  console.error("Usage: check-public-images.mjs <url> [<url> ...]");
  process.exit(2);
}

// CDNs we don't need to probe — they're not image assets.
const SKIP_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

function isImageUrl(url) {
  if (!/^https?:\/\//i.test(url)) return false;
  if (SKIP_HOSTS.some((h) => url.includes(h))) return false;
  if (url.includes("cloudinary.com")) return true;
  if (/\.(png|jpg|jpeg|webp|gif|avif|svg)(\?|$)/i.test(url)) return true;
  // Next/Image uses /_next/image?url=... — probe those too.
  if (url.includes("/_next/image")) return true;
  return false;
}

async function headOk(url) {
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow" });
    // Some CDNs 405 on HEAD — fall back to a small GET.
    if (res.status === 405) {
      const g = await fetch(url, {
        method: "GET",
        redirect: "follow",
        headers: { Range: "bytes=0-0" },
      });
      return { ok: g.ok || g.status === 206, status: g.status };
    }
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, status: 0, error: String(err) };
  }
}

/**
 * Collect every image URL the browser can see on `page`, after it's
 * done hydrating. Runs inside the page context.
 */
async function collectImageUrls(page) {
  return page.evaluate(() => {
    const out = new Set();

    const push = (v) => {
      if (!v) return;
      try {
        // Resolve relative → absolute against the page.
        const abs = new URL(v, document.baseURI).href;
        out.add(abs);
      } catch {
        /* bad URL, skip */
      }
    };

    // <img> — currentSrc wins when srcset has picked a winner.
    for (const img of document.querySelectorAll("img")) {
      push(img.currentSrc || img.src);
    }

    // <source srcset> inside <picture>.
    for (const s of document.querySelectorAll("source")) {
      const srcset = s.getAttribute("srcset");
      if (!srcset) continue;
      for (const part of srcset.split(",")) {
        const url = part.trim().split(/\s+/)[0];
        push(url);
      }
    }

    // <video src> and <video poster>.
    for (const v of document.querySelectorAll("video")) {
      push(v.getAttribute("src"));
      push(v.getAttribute("poster"));
    }

    // CSS background-image on every element. Expensive but thorough.
    for (const el of document.querySelectorAll("*")) {
      const bg = getComputedStyle(el).backgroundImage;
      if (!bg || bg === "none") continue;
      // bg can be: url("..."), linear-gradient(...), or several comma-separated.
      for (const match of bg.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) {
        push(match[2]);
      }
    }

    return [...out];
  });
}

let anyFailed = false;

const browser = await chromium.launch();
try {
  for (const target of TARGETS) {
    console.log(`\n→ ${target}`);
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      // iPhone-ish UA so we also get mobile srcset winners.
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
    });
    const page = await context.newPage();

    try {
      const resp = await page.goto(target, {
        waitUntil: "networkidle",
        timeout: 45_000,
      });
      if (!resp || !resp.ok()) {
        console.error(`  PAGE FAILED: HTTP ${resp ? resp.status() : "no-resp"}`);
        anyFailed = true;
        await context.close();
        continue;
      }

      // Give hydration + lazy loaders a beat to finish.
      await page.waitForTimeout(1_500);

      const urls = (await collectImageUrls(page)).filter(isImageUrl);
      console.log(`  Found ${urls.length} image URL(s) after hydration`);

      if (urls.length === 0) {
        await context.close();
        continue;
      }

      const results = await Promise.all(
        urls.map(async (url) => ({ url, ...(await headOk(url)) })),
      );

      const failures = results.filter((r) => !r.ok);
      if (failures.length > 0) {
        console.error(`  ✖ ${failures.length} FAILED:`);
        for (const f of failures) {
          console.error(`    [${f.status}] ${f.url}`);
        }
        anyFailed = true;
      } else {
        console.log(`  ✓ All ${urls.length} images returned 2xx`);
      }
    } catch (err) {
      console.error(`  PAGE FAILED: ${err}`);
      anyFailed = true;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

if (anyFailed) {
  console.error("\n✖ Post-deploy image check FAILED");
  process.exit(1);
}
console.log("\n✓ Post-deploy image check passed");
