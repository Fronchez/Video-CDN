import { Injectable } from '@nestjs/common';
import { Counter, Registry, collectDefaultMetrics } from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry = new Registry();
  private readonly videoPlayCounter: Counter<string>;

  constructor() {
    collectDefaultMetrics({ register: this.registry });
    this.videoPlayCounter = new Counter({
      name: 'videocdn_video_plays_total',
      help: 'Total playback requests',
      labelNames: ['video_id'],
      registers: [this.registry],
    });
  }

  incrementPlayback(videoId: string) {
    this.videoPlayCounter.inc({ video_id: videoId });
  }

  render() {
    return this.registry.metrics();
  }
}
