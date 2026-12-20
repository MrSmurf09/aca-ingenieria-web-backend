// libraries
import { ForbiddenException, Injectable } from '@nestjs/common';

// services
import { FileService } from '../../repositories/file/file.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// entities
import { FileEntity } from '../../repositories/file/entities/file.entity';

// constants
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const FILES_ADMIN_PERMISSION = `${WORKSPACE_KEY.FILES_ADMINISTRATION}.${ACTION_KEY.MANAGE}`;

/**
 * The access rule of a file: its owner, or an account with FILES_ADMINISTRATION.MANAGE. It combines File with the
 * permissions resolver, which is why it lives in `core/` and not inside `repositories/file/`.
 */
@Injectable()
export class FileAccessService {
  constructor(
    private readonly fileService: FileService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async getAccessible(userId: number, fileId: number): Promise<FileEntity> {
    const file = await this.fileService.findOrFail(fileId);
    if (file.ownerId === userId) return file;
    const permissions = await this.permissionsResolverService.getEffectivePermissionKeys(userId);
    if (!permissions.has(FILES_ADMIN_PERMISSION)) throw new ForbiddenException();
    return file;
  }
}
