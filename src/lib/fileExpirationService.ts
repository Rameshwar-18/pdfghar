import { databaseService } from './databaseService';

export interface ExpirationJob {
  id: string;
  filePath: string;
  expiresAt: string;
  createdAt: string;
}

export class FileExpirationService {
  private static instance: FileExpirationService;
  private expirationInterval: NodeJS.Timeout | null = null;
  private isRunning = false;
  private intervalSeconds = 60;
  private readonly EXPIRATION_TIME_MS = 60 * 1000; // 1 minute in milliseconds

  private constructor() {}

  static getInstance(): FileExpirationService {
    if (!FileExpirationService.instance) {
      FileExpirationService.instance = new FileExpirationService();
    }
    return FileExpirationService.instance;
  }

  /**
   * Schedule a file for automatic deletion after 1 minute
   */
  async scheduleFileDeletion(
    jobId: string,
    filePath: string,
    fileName: string,
    fileSize: number,
    mimeType: string
  ): Promise<void> {
    try {
      // Record the file with basic information
      const fileId = await databaseService.recordFileUpload(
        fileName,
        filePath,
        fileSize,
        mimeType
      );

    } catch (error) {
      console.error('Error scheduling file deletion:', error);
      throw error;
    }
  }

  /**
   * Start the automatic cleanup service
   */
  startExpirationCleanup(intervalSeconds: number = 60): void {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    this.intervalSeconds = intervalSeconds;

    // Don't run immediately — wait for the first interval to avoid startup errors
    this.expirationInterval = setInterval(() => {
      this.manualExpirationCleanup().catch(error => console.error("Expiration cleanup failed", error));
    }, intervalSeconds * 1000);
  }

  /**
   * Stop the automatic cleanup service
   */
  stopExpirationCleanup(): void {
    if (this.expirationInterval) {
      clearInterval(this.expirationInterval);
      this.expirationInterval = null;
    }
    this.isRunning = false;
  }

  manualExpirationCleanup(ids?: string[]): Promise<number> {
    return databaseService.cleanupBefore(new Date(Date.now() - this.EXPIRATION_TIME_MS), ids);
  }

  /**
   * Get files that are about to expire (within next 30 seconds)
   */
  async getFilesAboutToExpire(): Promise<ExpirationJob[]> {
    try {
      const now = new Date();
      const warningTime = new Date(now.getTime() - this.EXPIRATION_TIME_MS + 30 * 1000); // 30 seconds from now
      const cutoffTime = new Date(Date.now() - this.EXPIRATION_TIME_MS);
      
      const { data: files, error } = await databaseService.supabase
        .from('file_uploads')
        .select('id, file_path, file_name, created_at')
        .lt('created_at', warningTime.toISOString())
        .gt('created_at', cutoffTime.toISOString());

      if (error) {
        console.error('Error fetching files about to expire:', error);
        return [];
      }

      return (files || []).map(file => ({
        id: file.id,
        filePath: file.file_path,
        createdAt: file.created_at,
        expiresAt: new Date(Date.parse(file.created_at) + this.EXPIRATION_TIME_MS).toISOString(),
      }));
    } catch (error) {
      console.error('Error getting files about to expire:', error);
      return [];
    }
  }

  /**
   * Get expiration service status
   */
  getStatus(): {
    isRunning: boolean;
    intervalSeconds?: number;
    expirationTimeMs: number;
  } {
    return {
      isRunning: this.isRunning,
      intervalSeconds: this.expirationInterval ? this.intervalSeconds : undefined,
      expirationTimeMs: this.EXPIRATION_TIME_MS
    };
  }

  /**
   * Get storage statistics including expired files
   */
  async getExpirationStats(): Promise<{
    totalFiles: number;
    expiredFiles: number;
    filesAboutToExpire: number;
    totalStorageUsed: number;
  }> {
    try {
      const cutoffTime = new Date(Date.now() - this.EXPIRATION_TIME_MS);
      const warningTime = new Date(Date.now() - (this.EXPIRATION_TIME_MS - 30 * 1000));

      // Get all files
      const { data: allFiles, error: allError } = await databaseService.supabase
        .from('file_uploads')
        .select('id, file_size, created_at');

      if (allError) {
        throw new Error(`Failed to fetch all files: ${allError.message}`);
      }

      const totalFiles = allFiles.length;
      const totalStorageUsed = allFiles.reduce((sum, file) => sum + (file.file_size || 0), 0);
      
      const expiredFiles = allFiles.filter(file => 
        new Date(file.created_at) < cutoffTime
      ).length;

      const filesAboutToExpire = allFiles.filter(file => {
        const createdAt = new Date(file.created_at);
        return createdAt < warningTime && createdAt > cutoffTime;
      }).length;

      return {
        totalFiles,
        expiredFiles,
        filesAboutToExpire,
        totalStorageUsed
      };
    } catch (error) {
      console.error('Error getting expiration stats:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const fileExpirationService = FileExpirationService.getInstance();
