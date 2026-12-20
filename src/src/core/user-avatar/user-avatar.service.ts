// libraries
import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Readable } from 'node:stream';

// services
import { UserService } from '../../repositories/user/user.service';
import { FileService } from '../../repositories/file/file.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// entities
import { FileEntity } from '../../repositories/file/entities/file.entity';

// dto
import { AvatarResultDto } from './dto/user-avatar.controller.dto';

// constants
import { AVATAR_ALLOWED_MIME, AVATAR_MAX_BYTES } from '../../common/constants/global/storage.constants';
import * as FILE_PURPOSE from '../../common/constants/global/file-purposes.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const VIEW_USERS_PERMISSION = `${WORKSPACE_KEY.USERS_ADMINISTRATION}.${ACTION_KEY.VIEW}`;

export interface AvatarContent {
  file: FileEntity;
  stream: Readable;
}

/**
 * The profile photo of a user: a `file` of the user's own that `users.avatarFileId` points to. It combines User, File
 * and the permissions resolver, so it is a core use case. Replacing or removing soft-deletes the previous file (the
 * nightly job removes the object later).
 */
@Injectable()
export class UserAvatarService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly userService: UserService,
    private readonly fileService: FileService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async replace(userId: number, upload: { buffer: Buffer; originalName: string }): Promise<AvatarResultDto> {
    const user = await this.userService.findOneOrThrow(userId);
    const stored = await this.fileService.store(
      { ownerId: userId, buffer: upload.buffer, originalName: upload.originalName, purpose: FILE_PURPOSE.AVATAR },
      { maxBytes: AVATAR_MAX_BYTES, allowedMime: AVATAR_ALLOWED_MIME }
    );

    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await this.userService.setAvatar(userId, stored.id, runner);
      if (user.avatarFileId) await this.fileService.softDelete(user.avatarFileId, runner);
      await runner.commitTransaction();
    } catch (error: unknown) {
      await runner.rollbackTransaction();
      // The photo never became the user's: take the new object back so a failed change leaves nothing behind.
      await this.fileService.discard(stored);
      throw error;
    } finally {
      await runner.release();
    }
    return { avatarFileId: stored.id };
  }

  async remove(userId: number): Promise<AvatarResultDto> {
    const user = await this.userService.findOneOrThrow(userId);
    if (!user.avatarFileId) return { avatarFileId: null };

    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await this.userService.setAvatar(userId, null, runner);
      await this.fileService.softDelete(user.avatarFileId, runner);
      await runner.commitTransaction();
    } catch (error: unknown) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
    return { avatarFileId: null };
  }

  // The user themselves, or an account that can see the users list. A user with no photo is a 404.
  async open(currentUserId: number, targetUserId: number): Promise<AvatarContent> {
    if (currentUserId !== targetUserId) {
      const permissions = await this.permissionsResolverService.getEffectivePermissionKeys(currentUserId);
      if (!permissions.has(VIEW_USERS_PERMISSION)) throw new ForbiddenException();
    }
    const user = await this.userService.findOneOrThrow(targetUserId);
    const file = await this.fileService.findOrFail(user.avatarFileId ?? 0);
    return { file, stream: await this.fileService.openContent(file) };
  }
}
