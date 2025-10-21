# 🚀 Supabase Setup Guide for PDF Tools

## Step 1: Create Supabase Project

1. **Go to [Supabase Dashboard](https://supabase.com/dashboard)**
2. **Click "New Project"**
3. **Fill in project details:**
   - Project Name: `pdf-tools-app`
   - Database Password: (create a strong password)
   - Region: Choose closest to your location
   - Pricing Plan: Free

## Step 2: Get Your Project Credentials

1. **Go to Project Settings > API**
2. **Copy the following values:**
   - Project URL (looks like: `https://your-project-id.supabase.co`)
   - Anon/Public Key (starts with `eyJ...`)

## Step 3: Update Environment Variables

Edit your `.env` file and replace the placeholder values:

```env
# ConvertAPI Configuration
VITE_CONVERT_API_SECRET=Swami1970@@

# Supabase Configuration
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...your-anon-key-here
```

## Step 4: Set Up Database Schema

1. **Go to SQL Editor in Supabase Dashboard**
2. **Copy and paste this SQL:**

```sql
-- Create user profiles table
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  full_name TEXT,
  email TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create file processing jobs table
CREATE TABLE IF NOT EXISTS file_processing_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  job_type TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  input_files JSONB,
  output_files JSONB,
  parameters JSONB,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create file uploads table
CREATE TABLE IF NOT EXISTS file_uploads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT,
  mime_type TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_uploads ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view own profile" ON user_profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON user_profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can view own jobs" ON file_processing_jobs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own jobs" ON file_processing_jobs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view own uploads" ON file_uploads
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own uploads" ON file_uploads
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Create storage bucket for PDF files
INSERT INTO storage.buckets (id, name, public) 
VALUES ('pdf-files', 'pdf-files', true)
ON CONFLICT (id) DO NOTHING;

-- Create storage policies
CREATE POLICY "Users can upload files" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'pdf-files' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can view own files" ON storage.objects
  FOR SELECT USING (bucket_id = 'pdf-files' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own files" ON storage.objects
  FOR DELETE USING (bucket_id = 'pdf-files' AND auth.uid()::text = (storage.foldername(name))[1]);
```

3. **Click "Run" to execute the SQL**

## Step 5: Configure Authentication

1. **Go to Authentication > Settings**
2. **Configure the following:**
   - Site URL: `http://localhost:8080`
   - Redirect URLs: `http://localhost:8080/**`
   - Enable email confirmations: (optional for development)

## Step 6: Test the Connection

1. **Start your development server:**
   ```bash
   npm run dev
   ```

2. **Open your browser to `http://localhost:8080`**

3. **Test the features:**
   - Try signing up with a new account
   - Upload a file and test conversion
   - Check the Supabase dashboard for data

## 🎉 You're All Set!

Your PDF Tools app is now connected to Supabase with:
- ✅ User authentication
- ✅ File storage
- ✅ Database schema
- ✅ Row Level Security
- ✅ Real-time capabilities

## 🔧 Troubleshooting

- **Authentication errors**: Check your Supabase URL and keys
- **File upload fails**: Verify storage bucket exists
- **Database errors**: Ensure RLS policies are correct
- **CORS issues**: Check your site URL configuration

## 📚 Next Steps

- Add more PDF processing features
- Implement user usage limits
- Add file preview functionality
- Set up monitoring and analytics
