/**
 * Convert a Cloudinary video URL into a poster-frame image URL.
 *
 * Why this exists:
 * Cloudinary refuses to serve a video asset's frame from /image/upload/.
 * Previous attempts rewrote /video/upload/ → /image/upload/ and got a 404
 * poster (the broken-image "?" glyph on iOS), which is also what shipped
 * the famous "black screen behind the hero" bug for three sprints running.
 *
 * The correct Cloudinary pattern for a video poster is the VIDEO endpoint
 * with:
 *   - so_ (seek offset) picks a frame (so_auto picks a "good" frame,
 *     so_0 picks the very first frame — we use so_auto by default)
 *   - f_jpg forces jpg output
 *   - q_auto for sane bytes
 *   - a .jpg extension so Cloudinary knows to serve it as an image
 *
 * This helper swallows any existing single transform segment after
 * /video/upload/ (e.g. the `f_mp4,q_auto,vc_h264/` chain the DB stores
 * for playback) so it doesn't collide with the poster transforms.
 *
 * Sprint 21.27 → 21.28 — single source of truth for poster URLs.
 */
export function videoPosterUrl(
  videoUrl: string,
  transforms = "so_auto,f_jpg,q_auto",
): string {
  if (!videoUrl) return "";
  // Only rewrite /video/upload/ URLs. If the URL is already an image
  // (or something else), leave it alone.
  if (!videoUrl.includes("/video/upload/")) return videoUrl;
  return videoUrl
    .replace(/\/video\/upload\/(?:[^/]+\/)?/, `/video/upload/${transforms}/`)
    .replace(/\.(mp4|mov|webm|m4v|mkv|hevc|avi|3gp)$/i, ".jpg");
}
