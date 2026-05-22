import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as http from 'http';
import 'dotenv/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: 'http://localhost:5173',
    credentials: true,
  });

  const server = app.getHttpServer();
  server.setTimeout(600000);        // 10 min request timeout
  server.keepAliveTimeout = 610000; // 10 min 10s keep-alive
  server.headersTimeout = 620000;   // 10 min 20s headers

  app.use((req: any, res: any, next: any) => {
    res.setTimeout(600000);
    next();
  });

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  console.log(`Backend running on http://localhost:${port}`);
}
bootstrap();