-- Database Setup Script for PDF Tools Admin Dashboard
-- Run this in your Supabase SQL Editor

-- 1. Create file_processing_jobs table
CREATE TABLE IF NOT EXISTS file_processing_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  input_files JSONB,
  output_files JSONB,
  parameters JSONB,
  error_message TEXT,
  processing_time_ms INTEGER,
  file_size BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Create file_uploads table
CREATE TABLE IF NOT EXISTS file_uploads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  mime_type TEXT NOT NULL,
  tool_used TEXT NOT NULL,
  conversion_status TEXT NOT NULL DEFAULT 'pending',
  download_url TEXT,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_status ON file_processing_jobs(status);
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_created_at ON file_processing_jobs(created_at);
CREATE INDEX IF NOT EXISTS idx_file_processing_jobs_job_type ON file_processing_jobs(job_type);
CREATE INDEX IF NOT EXISTS idx_file_uploads_created_at ON file_uploads(created_at);
CREATE INDEX IF NOT EXISTS idx_file_uploads_tool_used ON file_uploads(tool_used);
CREATE INDEX IF NOT EXISTS idx_file_uploads_status ON file_uploads(conversion_status);

-- 4. Enable Row Level Security
ALTER TABLE file_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_uploads ENABLE ROW LEVEL SECURITY;

-- 5. Create policies for public access (no authentication required)
CREATE POLICY "Allow all operations on file_processing_jobs" ON file_processing_jobs
  FOR ALL USING (true);

CREATE POLICY "Allow all operations on file_uploads" ON file_uploads
  FOR ALL USING (true);

-- 6. Create storage bucket for files
INSERT INTO storage.buckets (id, name, public) 
VALUES ('pdf-files', 'pdf-files', false)
ON CONFLICT (id) DO NOTHING;

-- 7. Storage policies
CREATE POLICY "Allow public uploads" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'pdf-files');

CREATE POLICY "Allow public downloads" ON storage.objects
  FOR SELECT USING (bucket_id = 'pdf-files');

CREATE POLICY "Allow public updates" ON storage.objects
  FOR UPDATE USING (bucket_id = 'pdf-files');

CREATE POLICY "Allow public deletes" ON storage.objects
  FOR DELETE USING (bucket_id = 'pdf-files');

-- 8. Insert a test job to verify everything works
INSERT INTO file_processing_jobs (job_type, status, input_files, output_files, processing_time_ms)
VALUES (
  'test_setup',
  'completed',
  '[{"name": "setup-test.pdf", "path": "test/input", "size": 1024, "mimeType": "application/pdf"}]',
  '[{"name": "setup-output.pdf", "path": "test/output", "size": 2048}]',
  1500
);

-- 9. Insert a test file upload
INSERT INTO file_uploads (file_name, file_path, file_size, mime_type, tool_used, conversion_status)
VALUES (
  'setup-test.pdf',
  'test/setup-test.pdf',
  1024,
  'application/pdf',
  'test_setup',
  'completed'
);

-- Success message
SELECT 'Database setup completed successfully! Tables created and test data inserted.' as message;
