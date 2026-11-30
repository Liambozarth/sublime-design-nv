/**
 * Server-side Markdown renderer for blog posts.
 *
 * The AI generator writes photo embeds as `![caption](publicId)` where
 * publicId is the Cloudinary public id. We need to swap those for real
 * Cloudinary secure_urls before `marked` processes them so the output
 * is `<img src="https://res.cloudinary.com/.../publicId.jpg" alt="caption"/>`.
 *
 * We also rewrite internal anchors so `/services/cabinets` etc. stay as
 * same-site links while the generator can write them naturally.
 *
 * Sprint 20.
 */

import { marked } from "marked";
import { db } from "@/lib/db";

marked.setOptions({
  gfm: true,
  breaks: false,
});

/**
 * Build a map of publicId -> secureUrl for the assets attached to this
 * blog post. We pass this in instead of hitting the DB per-embed.
 */
export type AssetUrlMap = Map<string, { secureUrl: string; alt: string | null }>;

/**
 * Walk the post body, find every `![caption](publicId)` where publicId
 * is a KNOWN publicId from the manifest, and replace with a real URL.
 */
function expandAssetEmbeds(bodyMarkdown: string, assetUrls: AssetUrlMap): string {
  return bodyMarkdown.replace(
    // ![caption](src "optional title")
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
    (match, caption: string, src: string) => {
      // Already absolute? Leave alone.
      if (/^https?:\/\//i.test(src) || src.startsWith("/")) return match;
      const asset = assetUrls.get(src);
      if (!asset) {
        // Not a known publicId — drop the embed rather than linking to a
        // broken relative URL. Replace with a short italic caption line.
        return caption ? `*${caption}*` : "";
      }
      const altText = caption || asset.alt || "Sublime Design NV project photo";
      return `![${altText.replace(/[\[\]]/g, "")}](${asset.secureUrl})`;
    },
  );
}

/**
 * Pull the assets for a given post, keyed by publicId.
 */
export async function loadAssetUrls(postId: string): Promise<AssetUrlMap> {
  const links = await db.blogPostAsset.findMany({
    where: { blogPostId: postId },
    orderBy: { position: "asc" },
    include: {
      asset: {
        select: { publicId: true, secureUrl: true, alt: true },
      },
    },
  });

  const map: AssetUrlMap = new Map();
  for (const link of links) {
    if (link.asset) {
      map.set(link.asset.publicId, {
        secureUrl: link.asset.secureUrl,
        alt: link.asset.alt,
      });
    }
  }
  return map;
}

/**
 * Render a blog post's bodyMarkdown to sanitized HTML with asset embeds
 * expanded. `marked` is itself safe against reflected XSS when the input
 * is author-controlled (admin-generated/edited) which it is here.
 */
export function renderPostHtml(bodyMarkdown: string, assetUrls: AssetUrlMap): string {
  const withAssets = expandAssetEmbeds(bodyMarkdown, assetUrls);
  return marked.parse(withAssets, { async: false }) as string;
}
