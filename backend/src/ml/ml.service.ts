import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import axios from 'axios';
import FormData from 'form-data';

@Injectable()
export class MlService {
  private readonly ML_SERVICE_URL = 'http://localhost:5000';

  // ── Existing: predict from uploaded files ─────────────────────────────────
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
          timeout: 120000,
        },
      );

      console.log('✅ ML prediction successful');
      return response.data;

    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        throw new HttpException(
          'ML service is not running. Please start Flask server on port 5000.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      console.error('❌ ML prediction error:', error.message);
      throw new HttpException(
        error.response?.data?.error || 'ML prediction failed',
        error.response?.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // ── NEW: predict from S3 keys ─────────────────────────────────────────────
  async predictFromS3(s3Keys: string[]) {
    try {
      console.log(`🔄 Forwarding ${s3Keys.length} S3 key(s) to ML service...`);
      console.log('   Keys:', s3Keys);

      const response = await axios.post(
        `${this.ML_SERVICE_URL}/predict-s3`,
        { s3_keys: s3Keys },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 120000,
        },
      );

      console.log('✅ S3 ML prediction successful');
      return response.data;

    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        throw new HttpException(
          'ML service is not running. Please start Flask server on port 5000.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      console.error('❌ S3 ML prediction error:', error.message);
      throw new HttpException(
        error.response?.data?.error || 'S3 ML prediction failed',
        error.response?.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // ── Existing: health check ────────────────────────────────────────────────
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
}
