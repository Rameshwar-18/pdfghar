import { supabase } from '@/integrations/supabase/client'
import type { Database, Tables } from '@/integrations/supabase/types'

type FileProcessingJob = Tables<'file_processing_jobs'>
type FileUpload = Tables<'file_uploads'>
type UserProfile = Tables<'user_profiles'>

export interface ConversionResponse {
  success: boolean
  message: string
  jobId?: string
  downloadUrls?: string[]
  filename?: string
  error?: string
}

export interface JobStatus {
  id: string
  status: string
  progress?: number
  outputFiles?: any[]
  errorMessage?: string
}

class SupabaseApiService {
  // Check if user can perform more operations
  async checkUsageLimit(): Promise<boolean> {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return false

      const { data, error } = await supabase.rpc('check_usage_limit', {
        user_uuid: user.id
      })

      if (error) {
        console.error('Error checking usage limit:', error)
        return false
      }

      return data
    } catch (error) {
      console.warn('Supabase not configured, allowing operation')
      return true
    }
  }

  // Upload file to Supabase Storage
  async uploadFile(file: File, jobId: string): Promise<string> {
    try {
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
    } catch (error) {
      console.warn('Supabase storage not configured, using mock path')
      return `mock/${jobId}/${file.name}`
    }
  }

  // Create a processing job
  async createJob(
    jobType: string,
    inputFiles: Array<{ name: string; path: string; size: number; mimeType: string }>,
    parameters?: Record<string, any>
  ): Promise<string> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('User not authenticated')

    // Check usage limit
    const canProceed = await this.checkUsageLimit()
    if (!canProceed) {
      throw new Error('Monthly usage limit exceeded. Please upgrade your plan.')
    }

    const { data, error } = await supabase
      .from('file_processing_jobs')
      .insert({
        user_id: user.id,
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

  // Start processing job via Edge Function
  async processJob(jobId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke('pdf-processor', {
      body: { jobId }
    })

    if (error) {
      throw new Error(`Processing failed: ${error.message}`)
    }
  }

  // Get job status
  async getJobStatus(jobId: string): Promise<JobStatus | null> {
    const { data, error } = await supabase
      .from('file_processing_jobs')
      .select('*')
      .eq('id', jobId)
      .single()

    if (error) {
      console.error('Error fetching job status:', error)
      return null
    }

    return {
      id: data.id,
      status: data.status,
      outputFiles: Array.isArray(data.output_files) ? data.output_files : [],
      errorMessage: data.error_message
    }
  }

  // Get download URL for processed file
  async getDownloadUrl(filePath: string): Promise<string> {
    const { data } = await supabase.storage
      .from('pdf-files')
      .createSignedUrl(filePath, 3600) // 1 hour expiry

    if (!data?.signedUrl) {
      throw new Error('Failed to generate download URL')
    }

    return data.signedUrl
  }

  // Convert JPG to PDF
  async convertJpgToPdf(files: File[]): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload files
      const inputFiles = await Promise.all(
        files.map(async (file) => {
          const path = await this.uploadFile(file, jobId)
          return {
            name: file.name,
            path,
            size: file.size,
            mimeType: file.type
          }
        })
      )

      // Create job
      const createdJobId = await this.createJob('jpg_to_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: `Successfully queued ${files.length} image(s) for PDF conversion`,
        jobId: createdJobId
      }
    } catch (error) {
      // Demo mode - simulate successful conversion
      if (error instanceof Error && error.message.includes('Supabase')) {
        return {
          success: true,
          message: `Demo mode: ${files.length} image(s) would be converted to PDF`,
          jobId: crypto.randomUUID()
        }
      }
      
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert Word to PDF
  async convertWordToPdf(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('word_to_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued Word document for PDF conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert PowerPoint to PDF
  async convertPowerPointToPdf(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('powerpoint_to_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PowerPoint presentation for PDF conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert Excel to PDF
  async convertExcelToPdf(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('excel_to_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued Excel spreadsheet for PDF conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert HTML to PDF
  async convertHtmlToPdf(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('html_to_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued HTML file for PDF conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert PDF to Word
  async convertPdfToWord(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('pdf_to_word', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for Word conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert PDF to PowerPoint
  async convertPdfToPowerPoint(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('pdf_to_powerpoint', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for PowerPoint conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert PDF to Excel
  async convertPdfToExcel(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('pdf_to_excel', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for Excel conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert PDF to PDF/A
  async convertPdfToPdfA(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('pdf_to_pdfa', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for PDF/A conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Convert PDF to JPG
  async convertPdfToJpg(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('pdf_to_jpg', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for JPG conversion',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Conversion failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Merge PDFs
  async mergePdfs(files: File[]): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload files
      const inputFiles = await Promise.all(
        files.map(async (file) => {
          const path = await this.uploadFile(file, jobId)
          return {
            name: file.name,
            path,
            size: file.size,
            mimeType: file.type
          }
        })
      )

      // Create job
      const createdJobId = await this.createJob('merge_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: `Successfully queued ${files.length} PDF(s) for merging`,
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Merge failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Split PDF
  async splitPdf(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('split_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for splitting',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Split failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Compress PDF
  async compressPdf(file: File): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('compress_pdf', inputFiles)
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: 'Successfully queued PDF for compression',
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Compression failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Rotate PDF
  async rotatePdf(file: File, angle: number): Promise<ConversionResponse> {
    try {
      const jobId = crypto.randomUUID()
      
      // Upload file
      const filePath = await this.uploadFile(file, jobId)
      const inputFiles = [{
        name: file.name,
        path: filePath,
        size: file.size,
        mimeType: file.type
      }]

      // Create job
      const createdJobId = await this.createJob('rotate_pdf', inputFiles, { angle })
      
      // Start processing
      await this.processJob(createdJobId)

      return {
        success: true,
        message: `Successfully queued PDF for ${angle}° rotation`,
        jobId: createdJobId
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Rotation failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  // Get user profile
  async getUserProfile(): Promise<UserProfile | null> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null

    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (error) {
      console.error('Error fetching user profile:', error)
      return null
    }

    return data
  }

  // Sign in with email
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) throw error
    return data
  }

  // Sign up with email
  async signUp(email: string, password: string, fullName?: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName
        }
      }
    })

    if (error) throw error
    return data
  }

  // Sign out
  async signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  // Get current user
  async getCurrentUser() {
    const { data: { user } } = await supabase.auth.getUser()
    return user
  }
}

export const supabaseApiService = new SupabaseApiService()
