-- Sprint 21.34: invite-only client review submission system.
-- Brandon/Tyler generate a per-recipient invite link, text/email it,
-- client opens and submits name + city + rating + body + up to 6 photos.

CREATE TABLE "ReviewInvite" (
  "id"             TEXT        NOT NULL,
  "token"          TEXT        NOT NULL,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt"      TIMESTAMP(3) NOT NULL,
  "usedAt"         TIMESTAMP(3),
  "createdByEmail" TEXT,
  "recipientLabel" TEXT,
  "recipientPhone" TEXT,
  "recipientEmail" TEXT,
  "serviceSlug"    TEXT,
  "projectSlug"    TEXT,
  CONSTRAINT "ReviewInvite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReviewInvite_token_key" ON "ReviewInvite"("token");
CREATE INDEX "ReviewInvite_createdAt_idx" ON "ReviewInvite"("createdAt");

CREATE TABLE "ClientReview" (
  "id"              TEXT        NOT NULL,
  "inviteId"        TEXT,
  "name"            TEXT        NOT NULL,
  "location"        TEXT        NOT NULL,
  "email"           TEXT,
  "rating"          INTEGER     NOT NULL,
  "body"            TEXT        NOT NULL,
  "serviceSlug"     TEXT,
  "projectSlug"     TEXT,
  "status"          "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "rejectionNote"   TEXT,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  "approvedAt"      TIMESTAMP(3),
  "approvedByEmail" TEXT,
  "submitterIp"     TEXT,
  "featured"        BOOLEAN     NOT NULL DEFAULT false,
  "sortOrder"       INTEGER     NOT NULL DEFAULT 0,
  CONSTRAINT "ClientReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClientReview_inviteId_key" ON "ClientReview"("inviteId");
CREATE INDEX "ClientReview_status_createdAt_idx" ON "ClientReview"("status", "createdAt");
CREATE INDEX "ClientReview_serviceSlug_idx" ON "ClientReview"("serviceSlug");

ALTER TABLE "ClientReview"
  ADD CONSTRAINT "ClientReview_inviteId_fkey"
  FOREIGN KEY ("inviteId") REFERENCES "ReviewInvite"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ClientReviewPhoto" (
  "id"        TEXT        NOT NULL,
  "reviewId"  TEXT        NOT NULL,
  "publicId"  TEXT        NOT NULL,
  "secureUrl" TEXT        NOT NULL,
  "width"     INTEGER,
  "height"    INTEGER,
  "format"    TEXT,
  "bytes"     INTEGER,
  "position"  INTEGER     NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientReviewPhoto_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClientReviewPhoto_publicId_key" ON "ClientReviewPhoto"("publicId");
CREATE INDEX "ClientReviewPhoto_reviewId_position_idx" ON "ClientReviewPhoto"("reviewId", "position");

ALTER TABLE "ClientReviewPhoto"
  ADD CONSTRAINT "ClientReviewPhoto_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "ClientReview"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
