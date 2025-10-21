import { supabase, FileProcessingJob, FileUpload } from './supabase'

export class DatabaseService {
  // Create a new file processing job
  async createJob(
    jobType: string,
    inputFiles: Array<{ name: string; path: string; size: number; mimeType: string }>,
    parameters?: Record<string, any>
  ): Promise<string> {
    const { data, error } = await supabase
      .from('file_processing_jobs')
      .insert({
        job_type: jobType,
        input_files: inputFiles,
        parameters: parameters || {},
        status: 'pending'
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create job: ${error.message}`)
    }

    return data.id
  }

  // Update job status
  async updateJobStatus(
    jobId: string,
    status: string,
    outputFiles?: any,
    errorMessage?: string
  ): Promise<void> {
    const updateData: any = { status, updated_at: new Date().toISOString() }
    
    if (outputFiles) updateData.output_files = outputFiles
    if (errorMessage) updateData.error_message = errorMessage

    const { error } = await supabase
      .from('file_processing_jobs')
      .update(updateData)
      .eq('id', jobId)

    if (error) {
      throw new Error(`Failed to update job: ${error.message}`)
    }
  }

  // Get job status
  async getJobStatus(jobId: string): Promise<FileProcessingJob | null> {
    const { data, error } = await supabase
      .from('file_processing_jobs')
      .select('*')
      .eq('id', jobId)
      .single()

    if (error) {
      console.error('Error fetching job status:', error)
      return null
    }

    return data
  }

  // Upload file to Supabase Storage
  async uploadFile(file: File, jobId: string): Promise<string> {
    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}.${fileExt}`
    const filePath = `uploads/${jobId}/${fileName}`

    const { error } = await supabase.storage
      .from('pdf-files')
      .upload(filePath, file)

    if (error) {
      throw new Error(`Upload failed: ${error.message}`)
    }

    return filePath
  }

  // Get download URL for file
  async getDownloadUrl(filePath: string): Promise<string> {
    const { data } = await supabase.storage
      .from('pdf-files')
      .createSignedUrl(filePath, 3600) // 1 hour expiry

    if (!data?.signedUrl) {
      throw new Error('Failed to generate download URL')
    }

    return data.signedUrl
  }

  // Record file upload in database
  async recordFileUpload(
    fileName: string,
    filePath: string,
    fileSize: number,
    mimeType: string
  ): Promise<string> {
    const { data, error } = await supabase
      .from('file_uploads')
      .insert({
        file_name: fileName,
        file_path: filePath,
        file_size: fileSize,
        mime_type: mimeType
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to record upload: ${error.message}`)
    }

    return data.id
  }
}

export const databaseService = new DatabaseService()
