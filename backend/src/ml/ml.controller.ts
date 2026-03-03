import {
  Controller,
  Post,
  Get,
  Body,
  UseInterceptors,
  UploadedFiles,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { MlService } from './ml.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('ml')
export class MlController {
  constructor(private readonly mlService: MlService) {}

  // ── Existing: file upload predict ─────────────────────────────────────────
  @Post('predict')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('images', 10))
  async predict(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0) {
      throw new HttpException('No images uploaded', HttpStatus.BAD_REQUEST);
    }
    console.log(`📥 Received ${files.length} images for prediction`);
    return await this.mlService.predictUIQuality(files);
  }

  // ── NEW: S3 key predict ───────────────────────────────────────────────────
  @Post('predict-s3')
  @UseGuards(JwtAuthGuard)
  async predictS3(@Body() body: { s3_keys: string[] }) {
    if (!body.s3_keys || body.s3_keys.length === 0) {
      throw new HttpException('No S3 keys provided', HttpStatus.BAD_REQUEST);
    }
    console.log(`📥 Received ${body.s3_keys.length} S3 key(s) for prediction`);
    return await this.mlService.predictFromS3(body.s3_keys);
  }

  // ── Existing: health check ────────────────────────────────────────────────
  @Get('health')
  async health() {
    return await this.mlService.checkHealth();
  }
}
