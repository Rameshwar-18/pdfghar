-- Test doubles for the Supabase objects used by setup.sql. Disposable CI database only.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
  $$ SELECT coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb $$;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean,
                              file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (id uuid DEFAULT gen_random_uuid(), bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA auth, storage TO anon, authenticated;
GRANT ALL ON storage.objects TO anon, authenticated;

\i /tmp/setup.sql
-- Check both a fresh install and an upgrade from an anonymous policy.
CREATE POLICY "Allow anonymous read from pdf-files" ON storage.objects
    FOR SELECT TO anon USING (bucket_id = 'pdf-files');
\i /tmp/setup.sql

SET ROLE service_role;
INSERT INTO public.file_processing_jobs(job_type) VALUES ('ci');
RESET ROLE;
INSERT INTO storage.objects(bucket_id, name) VALUES ('pdf-files', 'private.pdf');
SET ROLE anon;
INSERT INTO public.reported_issues(message, image_path, status)
  VALUES ('CI report', 'reports/sample.png', 'open');
INSERT INTO storage.objects(bucket_id, name) VALUES ('issue-images', 'reports/sample.png');
DO $$
BEGIN
  ASSERT NOT has_table_privilege('public.reported_issues', 'SELECT');
  ASSERT NOT has_table_privilege('public.file_processing_jobs', 'DELETE');
  ASSERT NOT EXISTS (SELECT FROM storage.objects);
END $$;
RESET ROLE;
SET ROLE authenticated;
SET request.jwt.claims = '{"user_metadata":{"role":"admin"}}';
DO $$
BEGIN
  ASSERT NOT EXISTS (SELECT FROM public.reported_issues);
  ASSERT NOT EXISTS (SELECT FROM public.file_processing_jobs);
  ASSERT NOT EXISTS (SELECT FROM storage.objects);
END $$;
SET request.jwt.claims = '{"app_metadata":{"role":"admin"}}';
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.reported_issues) = 1;
  ASSERT (SELECT count(*) FROM public.file_processing_jobs) = 1;
  ASSERT (SELECT count(*) FROM storage.objects) = 2;
END $$;
