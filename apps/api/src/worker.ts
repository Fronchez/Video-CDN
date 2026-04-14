import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ProcessingService } from './processing.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const processingService = app.get(ProcessingService);

  let active = true;
  const shutdown = async () => {
    active = false;
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  while (active) {
    try {
      await processingService.processNextBatch();
    } catch {
      // Keep the worker alive and retry on the next polling interval.
    }

    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

bootstrap();
