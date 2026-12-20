// libraries
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { QueryRunner } from 'typeorm';

// repositories
import { FileRepository } from './repositories/file.repository';

// entities
import { FileEntity } from './entities/file.entity';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// storage
import { FileStorage } from '../../common/storage/file-storage.interface';
import { detectMime } from '../../common/storage/file-signatures';
import { buildStorageKey } from '../../common/storage/storage-key';
import { resolveAllowedMime, resolveFileMaxBytes } from '../../common/storage/upload-config';

// constants
import { FILE_NAME_MAX_LENGTH, FILE_STORAGE, STORAGE_DRIVER_S3 } from '../../common/constants/global/storage.constants';
import * as CONSTANTS_FILE_ERROR from './constants/file.errors.json';
import { FilePurpose, isFilePurpose } from '../../common/constants/global/file-purposes.constants';

export interface StoreFileInput {
  ownerId: number;
  buffer: Buffer;
  originalName: string;
  // What the file is for. Always chosen by the code that calls `store`, never taken from the client.
  purpose: FilePurpose;
}

// A route may ask for stricter rules than the global ones (a profile photo), never looser.
export interface StoreFileRules {
  maxBytes?: number;
  allowedMime?: readonly string[];
}

@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name);
  private readonly maxBytes = resolveFileMaxBytes();
  private readonly allowedMime = resolveAllowedMime();

  constructor(
    private readonly fileRepository: FileRepository,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage
  ) {}

  // Checks the bytes (never the declared type or the name), stores the object under a generated key and records it.
  // If recording fails the object is removed, so a failed upload leaves nothing behind.
  async store(input: StoreFileInput, rules: StoreFileRules = {}): Promise<FileEntity> {
    // A programming error, not a client one: checked before anything is written.
    if (!isFilePurpose(input.purpose)) throw new Error(`Unknown file purpose: ${String(input.purpose)}`);
    const maxBytes = Math.min(rules.maxBytes ?? this.maxBytes, this.maxBytes);
    if (input.buffer.length === 0) throw new AppException(CONSTANTS_FILE_ERROR.missingFile, HttpStatus.BAD_REQUEST);
    if (input.buffer.length > maxBytes)
      throw new AppException(CONSTANTS_FILE_ERROR.tooLarge, HttpStatus.PAYLOAD_TOO_LARGE);

    const allowed = rules.allowedMime
      ? this.allowedMime.filter((mime) => rules.allowedMime?.includes(mime))
      : this.allowedMime;
    const mime = detectMime(input.buffer);
    if (!mime || !allowed.includes(mime)) {
      throw new AppException(CONSTANTS_FILE_ERROR.typeNotAllowed, HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }

    const storageKey = buildStorageKey(mime, input.purpose);
    await this.storage.put(storageKey, input.buffer, mime);
    try {
      return await this.fileRepository.create({
        ownerId: input.ownerId,
        purpose: input.purpose,
        originalName: this.displayName(input.originalName),
        mime,
        size: input.buffer.length,
        storageKey,
        driver: this.storageDriver,
        checksum: createHash('sha256').update(input.buffer).digest('hex'),
      });
    } catch (error: unknown) {
      await this.removeObject(storageKey);
      throw error;
    }
  }

  async findOrFail(id: number): Promise<FileEntity> {
    const file = await this.fileRepository.findById({ id });
    if (!file) throw new AppException(CONSTANTS_FILE_ERROR.notFound, HttpStatus.NOT_FOUND);
    return file;
  }

  openContent(file: FileEntity) {
    return this.storage.getStream(file.storageKey);
  }

  async softDelete(id: number, queryRunner?: QueryRunner): Promise<void> {
    await this.fileRepository.softDelete({ id }, queryRunner);
  }

  // Removes for good the files soft-deleted before `cutoff`: the object first, then the row. When the object cannot be
  // deleted the row stays, so the next run retries. Returns how many were removed.
  async purgeDeletedBefore(cutoff: Date): Promise<number> {
    let purged = 0;
    for (const file of await this.fileRepository.findDeletedBefore(cutoff)) {
      try {
        await this.storage.delete(file.storageKey);
        await this.fileRepository.deleteById({ id: file.id });
        purged += 1;
      } catch (error: unknown) {
        this.logger.error(`Could not purge file ${file.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
    return purged;
  }

  // Compensation for a flow that stored a file and then failed: removes the object and the row for good.
  async discard(file: FileEntity): Promise<void> {
    await this.removeObject(file.storageKey);
    try {
      await this.fileRepository.deleteById({ id: file.id });
    } catch (error: unknown) {
      this.logger.error(
        `Could not remove the row of file ${file.id}`,
        error instanceof Error ? error.stack : String(error)
      );
    }
  }

  private get storageDriver(): string {
    return STORAGE_DRIVER_S3;
  }

  private async removeObject(storageKey: string): Promise<void> {
    try {
      await this.storage.delete(storageKey);
    } catch (error: unknown) {
      this.logger.error('Could not remove an orphan object', error instanceof Error ? error.stack : String(error));
    }
  }

  // The name is for display only: no path, no control characters, capped.
  private displayName(name: string): string {
    const base = basename(name.replace(/\\/g, '/'))
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\.{2,}/g, '.')
      .trim();
    return (base || 'file').slice(0, FILE_NAME_MAX_LENGTH);
  }
}
