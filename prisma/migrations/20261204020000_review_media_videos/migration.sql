-- Sprint 21.40: Client reviews now accept video testimonials too.
-- kind defaults to IMAGE for backward compatibility with existing rows.
ALTER TABLE "ClientReviewPhoto" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'IMAGE';
ALTER TABLE "ClientReviewPhoto" ADD COLUMN "duration" DOUBLE PRECISION;
