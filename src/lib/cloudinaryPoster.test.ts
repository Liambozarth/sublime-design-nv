import { describe, it, expect } from "vitest";
import { videoPosterUrl } from "./cloudinaryPoster";

/**
 * Regression tests for the Cloudinary poster URL rewrite. This bug has
 * now bitten three sprints in a row — once it's out of the way it stays
 * out. Each case here was a real URL from prod at some point.
 */
describe("videoPosterUrl", () => {
  it("rewrites the hero fallback URL to the video endpoint with a frame grabber", () => {
    const input =
      "https://res.cloudinary.com/dueaqxh8s/video/upload/f_mp4,q_auto,vc_h264/D57CF9BD-00BC-4DDD-B5FD-E89FE30C4ABF_nhonyp.mp4";
    const out = videoPosterUrl(input);
    // Must stay on /video/upload/ — /image/upload/ 404s for video-derived posters.
    expect(out).toContain("/video/upload/");
    expect(out).not.toContain("/image/upload/");
    // Must have a seek offset so Cloudinary picks a frame.
    expect(out).toMatch(/so_(auto|0)/);
    // Extension must be .jpg so Cloudinary serves as image.
    expect(out.endsWith(".jpg")).toBe(true);
    // The leftover video-only transforms must be gone.
    expect(out).not.toContain("f_mp4");
    expect(out).not.toContain("vc_h264");
  });

  it("handles a bare video URL with no transform segment", () => {
    const out = videoPosterUrl(
      "https://res.cloudinary.com/dueaqxh8s/video/upload/abc123.mp4",
    );
    expect(out).toBe(
      "https://res.cloudinary.com/dueaqxh8s/video/upload/so_auto,f_jpg,q_auto/abc123.jpg",
    );
  });

  it("passes an image URL through unchanged", () => {
    const img =
      "https://res.cloudinary.com/dueaqxh8s/image/upload/f_auto,q_auto/abc123.jpg";
    expect(videoPosterUrl(img)).toBe(img);
  });

  it("handles .mov, .m4v, .mkv, .hevc, .avi, .3gp extensions", () => {
    const base = "https://res.cloudinary.com/dueaqxh8s/video/upload/abc.";
    for (const ext of ["mov", "m4v", "mkv", "hevc", "avi", "3gp"]) {
      const out = videoPosterUrl(base + ext);
      expect(out.endsWith(".jpg")).toBe(true);
    }
  });

  it("applies custom transforms when passed (lightbox strip thumbnails)", () => {
    const out = videoPosterUrl(
      "https://res.cloudinary.com/dueaqxh8s/video/upload/f_mp4/foo.mp4",
      "c_fill,g_auto,w_120,h_80,q_auto,f_auto",
    );
    expect(out).toContain("c_fill,g_auto,w_120,h_80,q_auto,f_auto");
    expect(out.endsWith(".jpg")).toBe(true);
    expect(out).not.toContain("f_mp4");
  });

  it("returns empty string for empty input", () => {
    expect(videoPosterUrl("")).toBe("");
  });
});
