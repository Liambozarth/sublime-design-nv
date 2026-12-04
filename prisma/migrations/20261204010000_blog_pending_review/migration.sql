-- Sprint 21.38: AI-generated blog posts enter PENDING_REVIEW instead of
-- DRAFT so Tyler/Brandon can approve them before they go live.
ALTER TYPE "BlogPostStatus" ADD VALUE IF NOT EXISTS 'PENDING_REVIEW';
