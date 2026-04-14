import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  health() {
    return this.appService.health();
  }

  @Get('health/ready')
  readiness() {
    return this.appService.health();
  }

  @Get('health/metrics')
  metrics() {
    return this.appService.metrics();
  }
}
