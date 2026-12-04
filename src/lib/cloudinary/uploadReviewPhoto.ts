import { getCloudinary } from "@/lib/cloudinary";

export type ReviewPhotoUploadResult = {
  publicId: string;
  secureUrl: string;
  kind: "IMAGE" | "VIDEO";
  width?: number;
  height?: number;
  duration?: number;
  format?: string;
  bytes?: number;
};

type CloudinaryUploadApiResult = {
  public_id: string;
  secure_url: string;
  width?: number;
  height?: number;
  duration?: number;
  format?: string;
  bytes?: number;
};

/**
 * Upload a client-review photo to Cloudinary, server-side (signed).
 * Lives in its own folder tree so review photos stay separate from
 * the project asset library.
 *
 * Folder: Sublime/ClientReviews/<reviewId>/
 *
 * Sprint 21.34.
 */
export async function uploadReviewPhotoToCloudinary(
  fileBuffer: Buffer,
  reviewId: string,
  resourceType: "image" | "video" = "image",
): Promise<ReviewPhotoUploadResult> {
  const cloudinary = getCloudinary();
  const folder = `Sublime/ClientReviews/${reviewId}`;

  const result = await new Promise<CloudinaryUploadApiResult>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        tags: [`client-review:${reviewId}`],
      },
      (error, result) => {
        if (error || !result) {
          console.error(
            "[uploadReviewPhoto] Cloudinary upload failed:",
            error instanceof Error ? error.message : error,
          );
          return reject(error ?? new Error("Upload failed — no result returned"));
        }
        resolve(result as CloudinaryUploadApiResult);
      },
    );
    uploadStream.end(fileBuffer);
  });

  return {
    publicId: result.public_id,
    secureUrl: result.secure_url,
    kind: resourceType === "video" ? "VIDEO" : "IMAGE",
    width: result.width,
    height: result.height,
    duration: result.duration,
    format: result.format,
    bytes: result.bytes,
  };
}
