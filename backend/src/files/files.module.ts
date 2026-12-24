import { Module } from '@nestjs/common';

import { FilesController } from './files.controller';
import { FilesService } from './files.service';

/** File storage for product images (5), supplier invoices (9) and expense receipts (15). */
@Module({
  controllers: [FilesController],
  providers: [FilesService],
})
export class FilesModule {}