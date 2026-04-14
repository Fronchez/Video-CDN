import { Injectable } from '@nestjs/common';
import { MetricsService } from './metrics.service';

@Injectable()
export class AppService {
  constructor(private readonly metricsService: MetricsService) {}

  health() {
    return {
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
    };
  }

  async metrics() {
    return this.metricsService.render();
  }
}
