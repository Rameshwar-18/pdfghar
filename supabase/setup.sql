BEGIN;

-- Pdf Ghar Supabase Database Setup
-- Run this SQL in Supabase Dashboard > SQL Editor

-- Create file_processing_jobs table
CREATE TABLE IF NOT EXISTS public.file_processing_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  input_files JSONB,
  output_files JSONB,
  parameters JSONB,
  error_message TEXT,
  processing_time_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.file_processing_jobs ADD COLUMN IF NOT EXISTS processing_time_ms INTEGER;

-- Create file_uploads table
CREATE TABLE IF NOT EXISTS public.file_uploads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  tool_used TEXT,
  conversion_status TEXT DEFAULT 'pending',
  download_url TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.file_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_uploads ENABLE ROW LEVEL SECURITY;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_status ON public.file_processing_jobs (status);
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_created_at ON public.file_processing_jobs (created_at);
CREATE INDEX IF NOT EXISTS idx_file_uploads_created_at ON public.file_uploads (created_at);

-- Create storage bucket for PDF files
INSERT INTO storage.buckets (id, name, public)
VALUES ('pdf-files', 'pdf-files', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Create reported_issues table
CREATE TABLE IF NOT EXISTS public.reported_issues (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  message TEXT NOT NULL,
  email TEXT,
  page_path TEXT,
  image_path TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.reported_issues ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_reported_issues_created_at ON public.reported_issues (created_at);
CREATE INDEX IF NOT EXISTS idx_reported_issues_status ON public.reported_issues (status);

-- Create storage bucket for issue screenshots
INSERT INTO storage.buckets (id, name, public)
VALUES ('issue-images', 'issue-images', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Replace only PDF Ghar's old anonymous policies and this script's own policies.
DROP POLICY IF EXISTS "Allow anonymous insert on file_processing_jobs" ON public.file_processing_jobs;
DROP POLICY IF EXISTS "Allow anonymous select on file_processing_jobs" ON public.file_processing_jobs;
DROP POLICY IF EXISTS "Allow anonymous update on file_processing_jobs" ON public.file_processing_jobs;
DROP POLICY IF EXISTS "Allow anonymous delete on file_processing_jobs" ON public.file_processing_jobs;
DROP POLICY IF EXISTS "Allow anonymous insert on file_uploads" ON public.file_uploads;
DROP POLICY IF EXISTS "Allow anonymous select on file_uploads" ON public.file_uploads;
DROP POLICY IF EXISTS "Allow anonymous update on file_uploads" ON public.file_uploads;
DROP POLICY IF EXISTS "Allow anonymous delete on file_uploads" ON public.file_uploads;
DROP POLICY IF EXISTS "Allow anonymous upload to pdf-files" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous read from pdf-files" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous delete from pdf-files" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous insert on reported_issues" ON public.reported_issues;
DROP POLICY IF EXISTS "Allow anonymous select on reported_issues" ON public.reported_issues;
DROP POLICY IF EXISTS "Allow anonymous update on reported_issues" ON public.reported_issues;
DROP POLICY IF EXISTS "Allow anonymous delete on reported_issues" ON public.reported_issues;
DROP POLICY IF EXISTS "Allow anonymous upload to issue-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous read from issue-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anonymous delete from issue-images" ON storage.objects;

-- Dashboard access requires a trusted Supabase Auth app_metadata role.
-- The conversion server writes metadata using its server-only service role.
REVOKE ALL ON public.file_processing_jobs FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.file_processing_jobs TO authenticated, service_role;
DROP POLICY IF EXISTS "PDF Ghar admin" ON public.file_processing_jobs;
CREATE POLICY "PDF Ghar admin" ON public.file_processing_jobs
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin')
  WITH CHECK ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

REVOKE ALL ON public.file_uploads FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.file_uploads TO authenticated, service_role;
DROP POLICY IF EXISTS "PDF Ghar admin" ON public.file_uploads;
CREATE POLICY "PDF Ghar admin" ON public.file_uploads
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin')
  WITH CHECK ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

REVOKE ALL ON public.reported_issues FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reported_issues TO authenticated, service_role;
DROP POLICY IF EXISTS "PDF Ghar admin" ON public.reported_issues;
CREATE POLICY "PDF Ghar admin" ON public.reported_issues
  FOR ALL TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin')
  WITH CHECK ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

DROP POLICY IF EXISTS "PDF Ghar admin files" ON storage.objects;
CREATE POLICY "PDF Ghar admin files" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id IN ('pdf-files', 'issue-images') AND (SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin')
  WITH CHECK (bucket_id IN ('pdf-files', 'issue-images') AND (SELECT auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

-- Visitors can submit an issue and an optional image without reading other reports.
GRANT INSERT (message, email, page_path, image_path, status) ON public.reported_issues TO anon;
DROP POLICY IF EXISTS "Submit issue" ON public.reported_issues;
CREATE POLICY "Submit issue" ON public.reported_issues
  FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'open' AND length(trim(message)) BETWEEN 1 AND 10000
    AND (image_path IS NULL OR image_path ~ '^reports/[a-zA-Z0-9_-]+[.](png|jpe?g|webp)$'));

UPDATE storage.buckets
SET file_size_limit = 5242880, allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp']
WHERE id = 'issue-images';
DROP POLICY IF EXISTS "Submit issue screenshot" ON storage.objects;
CREATE POLICY "Submit issue screenshot" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'issue-images'
    AND name ~ '^reports/[a-zA-Z0-9_-]+[.](png|jpe?g|webp)$');

COMMIT;
