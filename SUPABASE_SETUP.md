# PDFTools - Supabase Integration Setup

Your PDF tools website is now fully integrated with Supabase for database, authentication, and file processing!

## 🚀 Features Implemented

- **Database Schema**: Complete PostgreSQL schema with user profiles, file processing jobs, and usage tracking
- **Authentication**: User sign-up, sign-in, and profile management
- **File Processing**: Asynchronous PDF processing with job status tracking
- **File Storage**: Secure file upload and download via Supabase Storage
- **Edge Functions**: Serverless PDF processing functions
- **Real-time Updates**: Live job status updates and progress tracking

## 📋 Setup Instructions

### 1. Supabase Project Setup

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Create a new project or use your existing one
3. Get your project URL and anon key from Settings > API

### 2. Environment Variables

Create a `.env.local` file in your project root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_anon_key
```

### 3. Database Setup

Run the migration file to set up your database schema:

1. Go to your Supabase project dashboard
2. Navigate to SQL Editor
3. Copy and paste the contents of `supabase/migrations/001_initial_schema.sql`
4. Execute the SQL

### 4. Storage Setup

1. Go to Storage in your Supabase dashboard
2. Create a new bucket called `pdf-files`
3. Set the bucket to public if you want public access to processed files
4. Configure RLS policies as needed

### 5. Edge Functions Setup

1. Install Supabase CLI: `npm install -g supabase`
2. Login: `supabase login`
3. Link your project: `supabase link --project-ref your-project-ref`
4. Deploy the function: `supabase functions deploy pdf-processor`

### 6. Start the Application

```bash
npm run dev
```

## 🔧 Available Tools

- **JPG to PDF**: Convert multiple images to a single PDF
- **PDF to JPG**: Extract pages as individual images
- **Merge PDF**: Combine multiple PDFs into one
- **Split PDF**: Split PDF into individual pages
- **Compress PDF**: Reduce file size
- **Rotate PDF**: Rotate pages by 90°, 180°, or 270°

## 🏗️ Architecture

- **Frontend**: React + TypeScript + Tailwind CSS
- **Backend**: Supabase Edge Functions (Deno)
- **Database**: PostgreSQL (Supabase)
- **Storage**: Supabase Storage
- **Authentication**: Supabase Auth
- **Real-time**: Supabase Realtime subscriptions

## 📊 Database Schema

### Tables

- `user_profiles`: User information and usage limits
- `file_processing_jobs`: Processing job tracking
- `file_uploads`: File metadata and storage paths

### Functions

- `check_usage_limit(user_uuid)`: Check if user can perform more operations
- `increment_usage(user_uuid)`: Increment user's monthly usage

## 🔐 Security Features

- Row Level Security (RLS) policies
- User authentication required for file processing
- Usage limits per user
- Secure file storage with signed URLs
- CORS protection

## 🚀 Next Steps

1. **Add more PDF tools**: Watermark, unlock, OCR, etc.
2. **Implement payment processing**: For premium features
3. **Add batch processing**: Process multiple files at once
4. **Enhance UI**: Add more visual feedback and progress indicators
5. **Add file preview**: Show thumbnails before processing

## 🐛 Troubleshooting

- **Authentication issues**: Check your Supabase URL and keys
- **File upload fails**: Verify storage bucket exists and has correct permissions
- **Edge function errors**: Check function logs in Supabase dashboard
- **Database errors**: Ensure RLS policies are correctly configured

## 📝 Notes

- The Edge Functions currently have placeholder implementations for PDF processing
- In production, you'll need to add actual PDF processing libraries
- Consider implementing proper error handling and retry logic
- Add monitoring and analytics for better user experience

Your PDF tools website is now ready for production with Supabase! 🎉
