import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

export const CONVERSION_QUEUE = 'conversions';

@Injectable()
export class JobsService {
  constructor(@InjectQueue(CONVERSION_QUEUE) private readonly queue: Queue) {}

  async enqueueConversion(conversionJobId: string) {
    await this.queue.add(
      'process-conversion',
      { conversionJobId },
      {
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );
  }
}
