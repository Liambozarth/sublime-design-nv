-- Sprint 20: AI-generated blog posts

-- CreateEnum
CREATE TYPE "BlogPostStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "BlogPost" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT,
  "bodyMarkdown" TEXT NOT NULL,
  "status" "BlogPostStatus" NOT NULL DEFAULT 'DRAFT',
  "publishedAt" TIMESTAMP(3),
  "serviceSlug" TEXT,
  "areaSlug" TEXT,
  "featuredAssetId" TEXT,
  "seoTitle" TEXT,
  "seoDescription" TEXT,
  "aiModel" TEXT,
  "aiPromptKey" TEXT,
  "aiTokensIn" INTEGER,
  "aiTokensOut" INTEGER,
  "aiGeneratedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "BlogPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlogPostAsset" (
  "blogPostId" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "caption" TEXT,

  CONSTRAINT "BlogPostAsset_pkey" PRIMARY KEY ("blogPostId","assetId")
);

-- CreateIndex
CREATE UNIQUE INDEX "BlogPost_slug_key" ON "BlogPost"("slug");
CREATE INDEX "BlogPost_status_publishedAt_idx" ON "BlogPost"("status", "publishedAt" DESC);
CREATE INDEX "BlogPost_serviceSlug_status_idx" ON "BlogPost"("serviceSlug", "status");
CREATE INDEX "BlogPost_areaSlug_status_idx" ON "BlogPost"("areaSlug", "status");
CREATE UNIQUE INDEX "BlogPostAsset_blogPostId_position_key" ON "BlogPostAsset"("blogPostId", "position");
CREATE INDEX "BlogPostAsset_assetId_idx" ON "BlogPostAsset"("assetId");

-- AddForeignKey
ALTER TABLE "BlogPost" ADD CONSTRAINT "BlogPost_featuredAssetId_fkey" FOREIGN KEY ("featuredAssetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BlogPostAsset" ADD CONSTRAINT "BlogPostAsset_blogPostId_fkey" FOREIGN KEY ("blogPostId") REFERENCES "BlogPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BlogPostAsset" ADD CONSTRAINT "BlogPostAsset_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
