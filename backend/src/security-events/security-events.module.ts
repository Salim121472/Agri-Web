import { Global, Module } from '@nestjs/common';

import { SecurityEventsController } from './security-events.controller';
import { SecurityEventsService } from './security-events.service';

@Global()
@Module({
  controllers: [SecurityEventsController],
  providers: [SecurityEventsService],
  exports: [SecurityEventsService],
})
export class SecurityEventsModule {}