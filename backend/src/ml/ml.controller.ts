import {
  Controller,
  Post,
  Get,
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

  @Post('predict')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('images', 10))
  async predict(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0) {
      throw new HttpException(
        'No images uploaded',
        HttpStatus.BAD_REQUEST,
      );
    }

    console.log(`📥 Received ${files.length} images for prediction`);
    return await this.mlService.predictUIQuality(files);
  }

  @Get('health')
  async health() {
    return await this.mlService.checkHealth();
  }
}
