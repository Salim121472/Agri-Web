import { Controller, Get, Header, Param, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';

import { Public, RequirePermissions } from '../common/decorators';
import { FilesService, MAX_FILE_BYTES, type UploadedFileData } from './files.service';

/** One file per request, in the form field "file". */
const oneFile = () => FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

/**
 * File uploads. All routes start with /api/files.
 * Uploading only saves the file and answers { url }. The record (product, purchase, expense)
 * is saved with that url by its own route.
 *
 * Product pictures are public, because the website shows them. Supplier invoices and receipts
 * need the same permission as the Purchases and Expenses pages.
 */
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  // ─── Product pictures (Module 5) ─────────────────────────────────────────

  @RequirePermissions('products.manage')
  @Post('products')
  @UseInterceptors(oneFile())
  uploadProduct(@UploadedFile() file: UploadedFileData | undefined) {
    return this.files.save('products', file);
  }

  /** No rate limit: one shop page loads many pictures. A picture never changes, so browsers keep it. */
  @Public()
  @SkipThrottle()
  @Get('products/:name')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async openProduct(@Param('name') name: string, @Res({ passthrough: true }) response: Response) {
    const file = await this.files.open('products', name);
    // Set only when the file was found, so browsers never keep a "not found".
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return file;
  }

  // ─── Supplier invoices (Module 9) ────────────────────────────────────────

  @RequirePermissions('purchases.view')
  @Post('purchases')
  @UseInterceptors(oneFile())
  uploadPurchase(@UploadedFile() file: UploadedFileData | undefined) {
    return this.files.save('purchases', file);
  }

  @RequirePermissions('purchases.view')
  @Get('purchases/:name')
  @Header('Cache-Control', 'private, no-store')
  openPurchase(@Param('name') name: string) {
    return this.files.open('purchases', name);
  }

  // ─── Expense receipts (Module 15) ────────────────────────────────────────

  @RequirePermissions('expenses.view')
  @Post('expenses')
  @UseInterceptors(oneFile())
  uploadExpense(@UploadedFile() file: UploadedFileData | undefined) {
    return this.files.save('expenses', file);
  }

  @RequirePermissions('expenses.view')
  @Get('expenses/:name')
  @Header('Cache-Control', 'private, no-store')
  openExpense(@Param('name') name: string) {
    return this.files.open('expenses', name);
  }
}