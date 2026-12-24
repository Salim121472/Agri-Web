import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { BadRequestException, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Every kind of file has its own folder: product pictures, expense receipts, supplier invoices. */
export type FileArea = 'products' | 'expenses' | 'purchases';

/** The part of the uploaded file this service reads (multer keeps it in memory). */
export type UploadedFileData = { buffer: Buffer };

/** 5 MB per file. Same limit as MAX_FILE_MB in the frontend (data/files/files.ts). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const CONTENT_TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
} as const;
type Extension = keyof typeof CONTENT_TYPES;

/** Names are given by this service, so any other name (e.g. "../.env") is refused. */
const FILE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

/**
 * File storage for product images (Module 5), supplier invoices (9) and expense receipts (15).
 *
 * - Files are saved on the server's disk, in UPLOAD_DIR (default: the "uploads" folder).
 *   The database keeps only the path, e.g. "/files/expenses/<id>.pdf".
 * - The type is read from the content of the file, never from its name, so a program or web page
 *   renamed to "receipt.pdf" is refused.
 * - Every file gets a new random name, so nothing is overwritten.
 */
@Injectable()
export class FilesService {
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = resolve(config.get<string>('UPLOAD_DIR') || 'uploads');
  }

  /** Saves the file and returns the path to store in the record. */
  async save(area: FileArea, file: UploadedFileData | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload.');

    const extension = this.extensionOf(file.buffer);
    if (!extension || (area === 'products' && extension === 'pdf')) {
      throw new BadRequestException(
        area === 'products' ? 'Upload a JPG, PNG or WEBP picture.' : 'Upload a JPG, PNG or WEBP picture, or a PDF.',
      );
    }

    const name = `${randomUUID()}.${extension}`;
    const folder = join(this.root, area);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, name), file.buffer);

    return { url: `/files/${area}/${name}` };
  }

  /** Opens a saved file for the browser. */
  async open(area: FileArea, name: string) {
    const extension = FILE_NAME.exec(name)?.[1] as Extension | undefined;
    const path = join(this.root, area, name);
    const info = extension ? await stat(path).catch(() => null) : null;
    if (!extension || !info?.isFile()) throw new NotFoundException('File not found.');

    return new StreamableFile(createReadStream(path), {
      type: CONTENT_TYPES[extension],
      length: info.size,
      disposition: 'inline',
    });
  }

  /** The first bytes show what a file really is. */
  private extensionOf(content: Buffer): Extension | null {
    if (content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
    if (content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (content.toString('latin1', 0, 4) === 'RIFF' && content.toString('latin1', 8, 12) === 'WEBP') return 'webp';
    if (content.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
    return null;
  }
}