import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { AppMetadata } from './app-metadata.entity';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class PredictionsService {
  constructor(
    @InjectRepository(AppMetadata)
    private repo: Repository<AppMetadata>,
  ) {}

  async saveMetadata(userId: string, data: any): Promise<AppMetadata> {
    const record = this.repo.create({
      userId,
      appName: data.appName,
      category: data.category,
      type: data.type,
      price: data.price,
      contentRating: data.contentRating,
      shortDesc: data.shortDesc,
      sizeMb: data.sizeMb,
      installs: data.installs,
      s3Keys: JSON.stringify(data.s3Keys ?? []),
    });

    return await this.repo.save(record);
  }

  async getMetadataById(id: string): Promise<AppMetadata | null> {
    return await this.repo.findOneBy({ id });
  }

  async saveResult(id: string, data: any): Promise<void> {
    await this.repo.update(id, {
      rating: data.rating,
      label: data.label,
      confidence: data.confidence,
      screenshotCount: data.screenshotCount,
      mlResult: data.mlResult,
      fileNames: data.fileNames,
    });
  }

  async getHistory(userId: string): Promise<AppMetadata[]> {
    return this.repo.find({
      where: { userId, label: Not(IsNull()) },
      order: { createdAt: 'DESC' },
      take: 20,
    });
  }

  async deleteRun(id: string, userId: string): Promise<void> {
    await this.repo.delete({ id, userId });
  }

  async clearHistory(userId: string): Promise<void> {
    await this.repo.delete({ userId });
  }

  async getPresignedUrls(s3Keys: string[]) {
    const s3Client = new S3Client({
      region: process.env.AWS_REGION || 'eu-north-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });

    const BUCKET_NAME =
      process.env.AWS_S3_BUCKET ||
      process.env.S3_BUCKET ||
      'ui-rate-screenshots-himan';

    const annotatedUrls: string[] = [];
    const gradcamUrls: string[] = [];
    const shapUrls: string[] = [];

    for (let i = 0; i < s3Keys.length; i++) {
      const originalKey = s3Keys[i];

      // FIXED: preserve original screenshot index like _0, _1, _2
      const filename = originalKey
        .replace(/^uploads\//, '')
        .replace(/^\//, '')
        .replace(/\.(jpg|jpeg|png)$/i, '');

      // Example:
      // originalKey = 1775247717875_0.jpg
      // filename    = 1775247717875_0
      // annotated   = annotated/1775247717875_0.jpg
      const annotatedKey = `annotated/${filename}.jpg`;
      const gradcamKey = `xai/gradcam/${filename}.jpg`;
      const shapKey = `xai/shap/${filename}.png`;

      console.log(`🔍 ${i}: "${originalKey}" → "${filename}"`);
      console.log(`   Annotated Key: ${annotatedKey}`);
      console.log(`   GradCAM Key:   ${gradcamKey}`);
      console.log(`   SHAP Key:      ${shapKey}`);

      try {
        const url = await getSignedUrl(
          s3Client,
          new GetObjectCommand({ Bucket: BUCKET_NAME, Key: annotatedKey }),
          { expiresIn: 604800 },
        );
        annotatedUrls.push(url);
        console.log(`✅ Annotated: ${annotatedKey}`);
      } catch (e: any) {
        console.error(`❌ Annotated failed ${annotatedKey}:`, e.message);
        annotatedUrls.push('');
      }

      try {
        const url = await getSignedUrl(
          s3Client,
          new GetObjectCommand({ Bucket: BUCKET_NAME, Key: gradcamKey }),
          { expiresIn: 604800 },
        );
        gradcamUrls.push(url);
        console.log(`✅ GradCAM: ${gradcamKey}`);
      } catch (e: any) {
        console.error(`❌ GradCAM failed ${gradcamKey}:`, e.message);
        gradcamUrls.push('');
      }

      try {
        const url = await getSignedUrl(
          s3Client,
          new GetObjectCommand({ Bucket: BUCKET_NAME, Key: shapKey }),
          { expiresIn: 604800 },
        );
        shapUrls.push(url);
        console.log(`✅ SHAP: ${shapKey}`);
      } catch (e: any) {
        console.error(`❌ SHAP failed ${shapKey}:`, e.message);
        shapUrls.push('');
      }
    }

    return { annotatedUrls, gradcamUrls, shapUrls };
  }

  async getXaiInsights(body: {
    shapTopFactors?: {
      feature: string;
      shap_value: number;
      direction: string;
    }[][];
    appMetadata?: Record<string, any>;
    qualityLabel?: string;
    predictedRating?: number;
  }): Promise<{
    summary: string;
    recommendations: string[];
    metadataInsights: string[];
  }> {
    const shapTopFactors = Array.isArray(body?.shapTopFactors) ? body.shapTopFactors : [];
    const appMetadata = body?.appMetadata ?? {};
    const qualityLabel = body?.qualityLabel ?? 'Unknown';
    const predictedRating = typeof body?.predictedRating === 'number' ? body.predictedRating : 0;

    const flatShapFactors = shapTopFactors.flat();
    const negativeFactors = flatShapFactors.filter((f) => f.direction === 'negative');
    const positiveFactors = flatShapFactors.filter((f) => f.direction === 'positive');

    const prompt = `
You are a senior mobile UI/UX expert. Analyze this SHAP + metadata result.

App: "${appMetadata.name || 'Unknown'}"
Category: ${appMetadata.category || 'General'}
Type: ${appMetadata.type || 'Free'}
Rating: ${qualityLabel} (${predictedRating.toFixed(1)}/5)

Negative SHAP (hurting score):
${negativeFactors.map(f => `• ${f.feature}: ${f.shap_value.toFixed(3)}`).join('\n') || 'None'}

Positive SHAP (helping score):
${positiveFactors.map(f => `• ${f.feature}: ${f.shap_value.toFixed(3)}`).join('\n') || 'None'}

Return ONLY valid JSON:
{
  "summary": "2-sentence expert summary mentioning app name/category",
  "recommendations": ["Actionable fix for #1 issue", "Fix for #2", "Fix for #3"],
  "metadataInsights": ["Category insight", "Pricing insight", "General tip"]
}
    `.trim();

    try {
      console.log('🚀 Calling Groq Llama 3.3...');

      const response = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.1,
            max_tokens: 800,
          }),
        },
      );

      console.log('📡 Groq status:', response.status);

      if (response.status === 429) {
        return {
          summary: 'AI insights temporarily unavailable (daily Groq quota reached). Try again after reset.',
          recommendations: [
            'Focus on layout improvements for better UI scores.',
            'Ensure buttons and icons are clearly visible in screenshots.',
            'Test with diverse app screenshots for robust analysis.',
          ],
          metadataInsights: [
            `${appMetadata.category || 'Your category'} apps need strong visual hierarchy.`,
            'Free apps should prioritize clean, simple design.',
            'Consistent typography and spacing boost perceived quality.',
          ],
        };
      }

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Groq error:', errorText);
        throw new Error(errorText);
      }

      const data = await response.json();
      const raw = data.choices?.[0]?.message?.content ?? '';

      let cleaned = raw
        .replace(/^```(?:json)?\s*/gi, '')
        .replace(/```\s*$/gi, '')
        .trim();

      const parsed = JSON.parse(cleaned);
      console.log('✅ JSON parsed successfully');
      return parsed;
    } catch (err: any) {
      console.error('💥 Groq error:', err.message);

      return {
        summary: `UI analysis for "${appMetadata.name || 'your app'}" (${qualityLabel}, ${predictedRating.toFixed(1)}/5): Focus on layout improvements.`,
        recommendations: negativeFactors.slice(0, 3).map((f, i) =>
          `Fix ${f.feature.toLowerCase()} (#${i + 1}) - hurting score by ${Math.abs(f.shap_value).toFixed(3)}`
        ),
        metadataInsights: [
          `${appMetadata.category || 'Your category'} apps excel with clean grids and professional typography.`,
          'Reduce visual clutter - fewer elements = higher perceived quality.',
          'Consistent 16px spacing creates premium enterprise feel.',
        ],
      };
    }
  }
}