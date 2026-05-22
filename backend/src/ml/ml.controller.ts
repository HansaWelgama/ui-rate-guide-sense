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

//  Metadata shape matching all PredictPage form fields
export interface AppMetadata {
  name?:          string;
  category?:      string;
  type?:          'Free' | 'Paid';
  price?:         string;
  contentRating?: string;
  shortDesc?:     string;
  sizeMb?:        string;
  installs?:      string;
}

//  Full request body type for /predict-s3
export interface PredictS3Body {
  s3_keys:  string[];
  metadata?: AppMetadata;
}

@Controller('ml')
export class MlController {
  constructor(private readonly mlService: MlService) {}

  // ── File upload predict ───────────────────────────────────────────────────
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

  // ── S3 key predict ────────────────────────────────────────────────────────
  @Post('predict-s3')
  @UseGuards(JwtAuthGuard)
  async predictS3(@Body() body: PredictS3Body) {
    if (!body.s3_keys || body.s3_keys.length === 0) {
      throw new HttpException('No S3 keys provided', HttpStatus.BAD_REQUEST);
    }
    if (!Array.isArray(body.s3_keys)) {
      throw new HttpException('s3_keys must be an array', HttpStatus.BAD_REQUEST);
    }

    console.log(`📥 Received ${body.s3_keys.length} S3 key(s) for prediction`);

    //  Log metadata fields if provided (useful for debugging)
    if (body.metadata) {
      console.log(
        `   Metadata: category=${body.metadata.category} ` +
        `type=${body.metadata.type} ` +
        `contentRating=${body.metadata.contentRating}`
      );
    }

    return await this.mlService.predictFromS3(body.s3_keys, body.metadata);
  }

  // ── Health check ──────────────────────────────────────────────────────────
  @Get('health')
  async health() {
    return await this.mlService.checkHealth();
  }
}
