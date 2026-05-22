import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import axios from 'axios';
import FormData from 'form-data';
import { AppMetadata } from './ml.controller';

@Injectable()
export class MlService {
  private readonly ML_SERVICE_URL =
    process.env.ML_SERVICE_URL || 'http://localhost:5000';

  // ── File upload predict ───────────────────────────────────────────────────
  async predictUIQuality(files: Express.Multer.File[]) {
    try {
      console.log(`🔄 Forwarding ${files.length} files to ML service...`);

      const formData = new FormData();
      files.forEach((file) => {
        formData.append('images', file.buffer, {
          filename: file.originalname,
          contentType: file.mimetype,
        });
      });

      const response = await axios.post(
        `${this.ML_SERVICE_URL}/predict`,
        formData,
        {
          headers: formData.getHeaders(),
          timeout: 300000,   //  5 min
        },
      );

      console.log('✅ File ML prediction successful');
      return response.data;

    } catch (error) {
      this.handleMlError(error, 'File prediction');
    }
  }

  // ── S3 key predict ────────────────────────────────────────────────────────
  async predictFromS3(s3Keys: string[], metadata?: AppMetadata) {
  const startTime = Date.now();
  console.log(`🔄 S3 predict START: ${s3Keys.length} keys at ${new Date().toISOString()}`);
  
  try {
    const response = await axios.post(
      `${this.ML_SERVICE_URL}/predict-s3`,
      {
        s3_keys:  s3Keys,
        metadata: metadata ?? {},
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 600000,  //  10 min
      },
    );
    
    const duration = Date.now() - startTime;
    console.log(`✅ S3 predict END: ${duration}ms (${duration/1000}s)`);
    console.log('✅ Response size:', JSON.stringify(response.data).length, 'chars');
    return response.data;
  } catch (error: any) {
  const duration = Date.now() - startTime;
  console.error(`❌ S3 predict FAILED after ${duration}ms:`, error.message);
  throw error;
  }
}

  // ── Health check ──────────────────────────────────────────────────────────
  async checkHealth() {
    try {
      const response = await axios.get(`${this.ML_SERVICE_URL}/health`, {
        timeout: 5000,
      });
      return { ...response.data, status: 'ML service is healthy' };
    } catch (error) {
      throw new HttpException(
        'ML service is not available on port 5000',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  // ── Shared error handler ──────────────────────────────────────────────────
  private handleMlError(error: any, context: string): never {
    if (error.code === 'ECONNREFUSED') {
      throw new HttpException(
        `ML service is not running. Please start Flask server on ${this.ML_SERVICE_URL}`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      throw new HttpException(
        `${context} timed out. The image(s) may be too large or ML service is overloaded.`,
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }
    console.error(`❌ ${context} error:`, error.message);
    throw new HttpException(
      error.response?.data?.error || `${context} failed`,
      error.response?.status || HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }
}
