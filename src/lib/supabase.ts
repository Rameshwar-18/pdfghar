import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Only the dashboard and issue reports depend on Supabase.
export function configureDatabase(autoRefreshToken = true) {
  if (!supabaseUrl || !supabaseAnonKey) return null
  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken }
    })
  } catch {
    console.warn('Supabase configuration is invalid. Reporting and admin tools are unavailable.')
    return null
  }
}

export const supabase = configureDatabase()

// Keep the public tools usable without database settings. Admin-only services
// resolve this client when called, after the sign-in gate.
export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export interface JobFile {
  name?: string
  size?: number
  mimeType?: string
  path?: string
  fileName?: string
  FileName?: string
  Url?: string
}

export interface FileProcessingJob {
  id: string
  job_type: string
  status: string
  input_files: JobFile[] | null
  output_files: JobFile[] | null
  parameters: Record<string, unknown> | null
  error_message?: string
  created_at: string
  updated_at: string
}

export interface FileUpload {
  id: string
  file_name: string
  file_path: string
  file_size: number
  mime_type: string
  created_at: string
}
