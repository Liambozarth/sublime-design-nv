/**
 * Convert a Cloudinary video URL into a poster-frame image URL.
 *
 * The naive `.replace("/video/upload/", "/image/upload/f_auto,q_auto/")`
 * leaves any video-only transform segment (e.g. `f_mp4,vc_h264/`) in the
 * path. On the image endpoint Cloudinary refuses that transform chain,
 * the returned <img> is broken, and the hero / gallery / lightbox show
 * pure black. That has burned us three sprints in a row.
 *
 * This helper replaces /video/upload/ AND any single transform segment
 * that follows it in one atomic swap, then normalizes the extension so
 * Cloudinary extracts a still frame.
 *
 * Sprint 21.27 — single source of truth, used by every poster rewrite.
 */
export function videoPosterUrl(
  videoUrl: string,
  transforms = "f_auto,q_auto",
): string {
  if (!videoUrl) return "";
  return videoUrl
    .replace(/\/video\/upload\/(?:[^/]+\/)?/, `/image/upload/${transforms}/`)
    .replace(/\.(mp4|mov|webm|m4v|mkv|hevc|avi|3gp)$/i, ".jpg");
}
