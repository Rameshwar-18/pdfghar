const API_BASE_URL = 'http://localhost:3001/api';

export interface ConversionResponse {
  success: boolean;
  message: string;
  downloadUrl?: string;
  filename?: string;
  downloadUrls?: string[];
  pageCount?: number;
  error?: string;
}

export interface ApiError {
  error: string;
  message: string;
}

class ApiService {
  private async makeRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });

      if (!response.ok) {
        const errorData: ApiError = await response.json();
        throw new Error(errorData.message || errorData.error || 'Request failed');
      }

      return await response.json();
    } catch (error) {
      console.error('API request failed:', error);
      throw error;
    }
  }

  private async uploadFile(
    endpoint: string,
    file: File,
    additionalData?: Record<string, any>
  ): Promise<ConversionResponse> {
    const formData = new FormData();
    formData.append('file', file);

    if (additionalData) {
      Object.entries(additionalData).forEach(([key, value]) => {
        formData.append(key, value);
      });
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData: ApiError = await response.json();
      throw new Error(errorData.message || errorData.error || 'Upload failed');
    }

    return await response.json();
  }

  private async uploadFiles(
    endpoint: string,
    files: File[],
    additionalData?: Record<string, any>
  ): Promise<ConversionResponse> {
    const formData = new FormData();
    
    files.forEach(file => {
      formData.append('files', file);
    });

    if (additionalData) {
      Object.entries(additionalData).forEach(([key, value]) => {
        formData.append(key, value);
      });
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData: ApiError = await response.json();
      throw new Error(errorData.message || errorData.error || 'Upload failed');
    }

    return await response.json();
  }

  // Conversion endpoints
  async convertJpgToPdf(files: File[]): Promise<ConversionResponse> {
    return this.uploadFiles('/conversion/jpg-to-pdf', files);
  }

  async convertPdfToJpg(file: File): Promise<ConversionResponse> {
    return this.uploadFile('/conversion/pdf-to-jpg', file);
  }

  async convertWordToPdf(file: File): Promise<ConversionResponse> {
    return this.uploadFile('/conversion/word-to-pdf', file);
  }

  async convertExcelToPdf(file: File): Promise<ConversionResponse> {
    return this.uploadFile('/conversion/excel-to-pdf', file);
  }

  async convertHtmlToPdf(file: File): Promise<ConversionResponse> {
    return this.uploadFile('/conversion/html-to-pdf', file);
  }

  // PDF editing endpoints
  async mergePdfs(files: File[]): Promise<ConversionResponse> {
    return this.uploadFiles('/pdf/merge', files);
  }

  async splitPdf(file: File): Promise<ConversionResponse> {
    return this.uploadFile('/pdf/split', file);
  }

  async compressPdf(file: File): Promise<ConversionResponse> {
    return this.uploadFile('/pdf/compress', file);
  }

  async rotatePdf(file: File, angle: number): Promise<ConversionResponse> {
    return this.uploadFile('/pdf/rotate', file, { angle: angle.toString() });
  }

  async watermarkPdf(file: File, watermarkFile?: File, text?: string, options?: {
    opacity?: number;
    position?: string;
  }): Promise<ConversionResponse> {
    const formData = new FormData();
    formData.append('file', file);
    
    if (watermarkFile) {
      formData.append('watermark', watermarkFile);
    }
    
    if (text) {
      formData.append('text', text);
    }
    
    if (options) {
      if (options.opacity) formData.append('opacity', options.opacity.toString());
      if (options.position) formData.append('position', options.position);
    }

    const response = await fetch(`${API_BASE_URL}/pdf/watermark`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData: ApiError = await response.json();
      throw new Error(errorData.message || errorData.error || 'Watermark failed');
    }

    return await response.json();
  }

  async unlockPdf(file: File, password: string): Promise<ConversionResponse> {
    return this.uploadFile('/pdf/unlock', file, { password });
  }

  // Health check
  async healthCheck(): Promise<{ status: string; timestamp: string; uptime: number }> {
    return this.makeRequest('/health');
  }
}

export const apiService = new ApiService();
