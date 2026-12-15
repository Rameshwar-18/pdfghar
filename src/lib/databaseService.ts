import { requireSupabase, type FileProcessingJob, type JobFile } from './supabase'

export interface ConversionJob extends FileProcessingJob {
  processing_time_ms?: number;
  file_size?: number;
}

export interface FileMetadata {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  tool_used?: string;
  conversion_status?: 'pending' | 'completed' | 'failed';
  download_url?: string;
  expires_at?: string;
  created_at: string;
}

export class DatabaseService {
  get supabase() { return requireSupabase() }

  // Create a new file processing job
  async createJob(
    jobType: string,
    inputFiles: Array<{ name: string; path: string; size: number; mimeType: string }>,
    parameters?: Record<string, unknown>
  ): Promise<string> {
    const { data, error } = await this.supabase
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
    outputFiles?: JobFile[],
    errorMessage?: string,
    processingTimeMs?: number
  ): Promise<void> {
    const updateData: Partial<ConversionJob> = { status, updated_at: new Date().toISOString() }
    
    if (outputFiles) updateData.output_files = outputFiles
    if (errorMessage) updateData.error_message = errorMessage
    if (processingTimeMs !== undefined) {
      updateData.processing_time_ms = processingTimeMs
    }

    const { error } = await this.supabase
      .from('file_processing_jobs')
      .update(updateData)
      .eq('id', jobId)

    if (error) {
      throw new Error(`Failed to update job: ${error.message}`)
    }
  }

  // Update job with processing time calculation
  async updateJobWithProcessingTime(
    jobId: string,
    status: string,
    outputFiles?: JobFile[],
    errorMessage?: string
  ): Promise<void> {
    const job = await this.getJobStatus(jobId)
    const elapsed = job ? Math.max(0, Date.now() - Date.parse(job.created_at)) : undefined
    await this.updateJobStatus(jobId, status, outputFiles, errorMessage, elapsed)
  }

  async updateProcessingTimeForJobs(): Promise<number> {
    const { data, error } = await this.supabase.from('file_processing_jobs')
      .select('id, created_at, updated_at')
      .in('status', ['completed', 'failed'])
      .is('processing_time_ms', null)
      .limit(100)
    if (error) throw error
    for (const job of data) {
      const elapsed = Math.max(0, Date.parse(job.updated_at) - Date.parse(job.created_at))
      const { error } = await this.supabase.from('file_processing_jobs')
        .update({ processing_time_ms: Math.min(2147483647, elapsed) })
        .eq('id', job.id).is('processing_time_ms', null)
      if (error) throw error
    }
    return data.length
  }

  // Get job status
  async getJobStatus(jobId: string): Promise<FileProcessingJob | null> {
    const { data, error } = await this.supabase
      .from('file_processing_jobs')
      .select('*')
      .eq('id', jobId)
      .single()

    if (error) return null

    return data
  }

  // Legacy files are read or deleted only. New conversions never use this bucket.
  // Get download URL for file
  async getDownloadUrl(filePath: string): Promise<string> {
    // Validate filePath
    if (!filePath || typeof filePath !== 'string') {
      throw new Error('Invalid file path provided')
    }

    // Clean the file path - remove any leading slashes or invalid characters
    const cleanPath = filePath.replace(/^\/+/, '').replace(/\\/g, '/')
    
    const { data, error } = await this.supabase.storage
      .from('pdf-files')
      .createSignedUrl(cleanPath, 3600) // 1 hour expiry

    if (error) {
      throw new Error(`Failed to generate download URL: ${error.message}`)
    }

    if (!data?.signedUrl) {
      throw new Error('Failed to generate download URL - no signed URL returned')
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
    const { data, error } = await this.supabase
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

  // Get all jobs with pagination
  async getJobs(limit: number = 50, offset: number = 0): Promise<ConversionJob[]> {
    const { data, error } = await this.supabase
      .from('file_processing_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new Error(`Failed to fetch jobs: ${error.message}`);
    }

    return data || [];
  }

  async jobPage(page: number, since: string | null, search: string, status: string) {
    let query = this.supabase.from('file_processing_jobs').select('*', { count: 'exact' })
      .order('created_at', { ascending: false }).order('id', { ascending: false });
    if (since) query = query.gte('created_at', since);
    if (search) query = query.ilike('job_type', '%' + search.replace(/[\\%_]/g, '\\$&') + '%');
    if (status === 'pending') query = query.in('status', ['pending', 'processing']);
    else if (status !== 'all') query = query.eq('status', status);
    const { data, count, error } = await query.range(page * 20, page * 20 + 19);
    if (error) throw error;
    return { rows: (data ?? []) as ConversionJob[], count: count ?? 0 };
  }

  // Get job statistics
  async getJobStats(): Promise<{
    total: number;
    pending: number;
    completed: number;
    failed: number;
  }> {
    const countJobs = async (statuses?: string[]) => {
      const query = this.supabase.from('file_processing_jobs').select('id', { count: 'exact', head: true });
      const { count, error } = await (statuses ? query.in('status', statuses) : query);
      if (error) throw error;
      return count ?? 0;
    };
    const [total, pending, completed, failed] = await Promise.all([
      countJobs(), countJobs(['pending', 'processing']), countJobs(['completed']), countJobs(['failed']),
    ]);
    return { total, pending, completed, failed };
  }

  // Get file metadata
  async getFileMetadata(fileId: string): Promise<FileMetadata | null> {
    try {
      const { data, error } = await this.supabase
        .from('file_uploads')
        .select('*')
        .eq('id', fileId)
        .single();

      if (error) return null;

      return data;
    } catch {
      return null;
    }
  }

  // Get recent files
  async getRecentFiles(limit: number = 20): Promise<FileMetadata[]> {
    const { data, error } = await this.supabase
      .from('file_uploads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to fetch recent files: ${error.message}`);
    }

    return data || [];
  }

  // Update file metadata
  async updateFileMetadata(
    fileId: string,
    updates: Partial<FileMetadata>
  ): Promise<void> {
    const { error } = await this.supabase
      .from('file_uploads')
      .update(updates)
      .eq('id', fileId);

    if (error) {
      throw new Error(`Failed to update file metadata: ${error.message}`);
    }
  }

  // Delete file and its metadata
  async deleteFile(fileId: string): Promise<void> {
    // Get file metadata first
    const fileData = await this.getFileMetadata(fileId);
    if (!fileData) {
      throw new Error('File not found');
    }

    // Delete from storage
    const { error: storageError } = await this.supabase.storage
      .from('pdf-files')
      .remove([fileData.file_path]);

    if (storageError) throw new Error(`Failed to delete file: ${storageError.message}`);

    // Delete from database
    const { error: dbError } = await this.supabase
      .from('file_uploads')
      .delete()
      .eq('id', fileId);

    if (dbError) {
      throw new Error(`Failed to delete file metadata: ${dbError.message}`);
    }
  }


  // Delete metadata only for the selected batch, after Storage succeeds.
  async cleanupBefore(cutoff: Date, ids?: string[]): Promise<number> {
    if (ids && !ids.length) return 0
    const query = this.supabase.from('file_uploads')
      .select('id, file_path')
      .lt('created_at', cutoff.toISOString())
      .order('created_at')
      .limit(100)
    const { data, error } = await (ids ? query.in('id', ids) : query)
    if (error) throw error
    if (!data.length) return 0
    const { error: storageError } = await this.supabase.storage.from('pdf-files')
      .remove(data.map(file => file.file_path))
    if (storageError) throw storageError
    const { error: deleteError } = await this.supabase.from('file_uploads')
      .delete().in('id', data.map(file => file.id))
    if (deleteError) throw deleteError
    return data.length
  }

  cleanupOldFiles(daysOld = 1): Promise<number> {
    return this.cleanupBefore(new Date(Date.now() - daysOld * 86400000))
  }

  aggressiveCleanup(): Promise<number> {
    return this.cleanupBefore(new Date(Date.now() - 3600000))
  }

  // Check storage usage and cleanup if needed
  async checkStorageAndCleanup(): Promise<{
    shouldCleanup: boolean;
    currentUsage: number;
    filesDeleted: number;
  }> {
    try {
      const stats = await this.getStorageStats();
      const maxStorage = 1 * 1024 * 1024 * 1024; // 1GB limit for free plan
      const usagePercentage = (stats.totalSize / maxStorage) * 100;
      
      let filesDeleted = 0;
      
      // If usage is over 80%, do aggressive cleanup
      if (usagePercentage > 80) {
        filesDeleted = await this.aggressiveCleanup();
      }
      // If usage is over 60%, do regular cleanup
      else if (usagePercentage > 60) {
        filesDeleted = await this.cleanupOldFiles(1); // 1 day
      }

      return {
        shouldCleanup: usagePercentage > 60,
        currentUsage: usagePercentage,
        filesDeleted
      };
    } catch {
      return {
        shouldCleanup: false,
        currentUsage: 0,
        filesDeleted: 0
      };
    }
  }

  // Get storage usage statistics
  async getStorageStats(): Promise<{
    totalFiles: number;
    totalSize: number;
    averageFileSize: number;
  }> {
    const { data, error } = await this.supabase
      .from('file_uploads')
      .select('file_size');

    if (error) {
      throw new Error(`Failed to fetch storage stats: ${error.message}`);
    }

    const totalFiles = data.length;
    const totalSize = data.reduce((sum, file) => sum + (file.file_size || 0), 0);
    const averageFileSize = totalFiles > 0 ? totalSize / totalFiles : 0;

    return {
      totalFiles,
      totalSize,
      averageFileSize: Math.round(averageFileSize)
    };
  }
}

export const databaseService = new DatabaseService()
