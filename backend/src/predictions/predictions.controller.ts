import { Controller, Post, Get, Delete, Patch, Body, Param, UseGuards, Request,Query, Res } from '@nestjs/common';
import type { Response } from 'express';  
import { PredictionsService } from './predictions.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('predictions')
export class PredictionsController {
  constructor(private service: PredictionsService) {}

  // ── Frontend calls this to save metadata + s3Keys ─────────────────────
@Post('metadata')
@UseGuards(JwtAuthGuard)
async saveMetadata(@Request() req: any, @Body() body: any) {
  const record = await this.service.saveMetadata(req.user.userId, body);
  return {
    success: true,
    metadataId: record.id,  //  record.id becomes metadataId for frontend
  };
}

  // ── ML service calls this (no JWT needed) to fetch metadata ───────────
  @Get('metadata/:id')
  async getMetadata(@Param('id') id: string) {
    const record = await this.service.getMetadataById(id);
    if (!record) return { error: 'Not found' };
    return {
      ...record,
      s3Keys: JSON.parse(record.s3Keys || '[]'),
    };
  }


  // predictions.controller.ts
  @Patch('metadata/:id/result')
  @UseGuards(JwtAuthGuard)
  async saveResult(@Param('id') id: string, @Body() body: any) {
    await this.service.saveResult(id, body);
    return { success: true };
}

  @Get('history')
  @UseGuards(JwtAuthGuard)
  async getHistory(@Request() req: any) {
    return this.service.getHistory(req.user.userId);
  }

  @Delete('metadata/:id')
  @UseGuards(JwtAuthGuard)
  async deleteRun(@Param('id') id: string, @Request() req: any) {
    await this.service.deleteRun(id, req.user.userId);
    return { success: true };
  }

  @Delete('history')
  @UseGuards(JwtAuthGuard)
  async clearHistory(@Request() req: any) {
    await this.service.clearHistory(req.user.userId);
    return { success: true };
  }

  // predictions.controller.ts
  @Post('presigned-urls')
  @UseGuards(JwtAuthGuard)
  async getPresignedUrls(@Body() body: { s3Keys: string[] }) {
    const urls = await this.service.getPresignedUrls(body.s3Keys);
    return urls; // { annotatedUrls: string[], gradcamUrls: string[], shapUrls: string[] }
  }
  @Get('proxy-image')
  async proxyImage(@Query('url') url: string, @Res() res: Response) {
    try {
      const response    = await fetch(url);
      const buffer      = await response.arrayBuffer();
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      res.set('Content-Type', contentType);
      res.set('Access-Control-Allow-Origin', '*');
      res.send(Buffer.from(buffer));
    } catch (err) {
      res.status(500).json({ error: 'Image proxy failed' });
    }
  }
@Post('xai-insights')
@UseGuards(JwtAuthGuard)
async getXaiInsights(
  @Body()
  body: {
    shapTopFactors?: {
      feature: string;
      shap_value: number;
      direction: string;
    }[][];
    appMetadata?: Record<string, any>;
    qualityLabel?: string;
    predictedRating?: number;
  },
) {
  return this.service.getXaiInsights(body);
}

}
