// libraries
import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';

// services
import { UserAvatarService } from './user-avatar.service';

// dto
import { AvatarResultDto, UploadAvatarBodyDto } from './dto/user-avatar.controller.dto';
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// decorator
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// interceptor
import { MultipartErrorInterceptor } from '../file/multipart-error.interceptor';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// constant
import * as CONSTANTS_ENDPOINTS_AVATAR from './constants/user-avatar.endpoints.json';
import * as CONSTANTS_AUDIT_AVATAR from './constants/user-avatar.audit.json';
import * as CONSTANTS_FILE_ERROR from '../../repositories/file/constants/file.errors.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';
import { THROTTLE } from '../../common/constants/global/throttle.constants';
import { AVATAR_MAX_BYTES } from '../../common/constants/global/storage.constants';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_AVATAR.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class UserAvatarController {
  constructor(private readonly userAvatarService: UserAvatarService) {}

  // The account always comes from the token. PUT is idempotent by nature (the last photo wins), so it needs no key.
  @Put(CONSTANTS_ENDPOINTS_AVATAR.ME)
  @UseInterceptors(
    MultipartErrorInterceptor,
    FileInterceptor('file', { limits: { fileSize: AVATAR_MAX_BYTES, files: 1, fields: 0 } })
  )
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_AVATAR.SET_MY_AVATAR, module: CONSTANTS_AUDIT_AVATAR.MODULE })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadAvatarBodyDto })
  @ApiSwaggerResponse(API_OPERATION.SET_MY_AVATAR, API_ERRORS.SET_MY_AVATAR)
  @ApiOkResponse({ type: AvatarResultDto })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  setMyAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined
  ): Promise<AvatarResultDto> {
    if (!file) throw new AppException(CONSTANTS_FILE_ERROR.missingFile, HttpStatus.BAD_REQUEST);
    return this.userAvatarService.replace(user.id, { buffer: file.buffer, originalName: file.originalname });
  }

  @Delete(CONSTANTS_ENDPOINTS_AVATAR.ME)
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_AVATAR.REMOVE_MY_AVATAR, module: CONSTANTS_AUDIT_AVATAR.MODULE })
  @ApiSwaggerResponse(API_OPERATION.REMOVE_MY_AVATAR, API_ERRORS.REMOVE_MY_AVATAR)
  @ApiOkResponse({ type: AvatarResultDto })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  removeMyAvatar(@CurrentUser() user: AuthenticatedUser): Promise<AvatarResultDto> {
    return this.userAvatarService.remove(user.id);
  }

  @Get(CONSTANTS_ENDPOINTS_AVATAR.USER)
  @ApiSwaggerResponse(API_OPERATION.GET_USER_AVATAR, API_ERRORS.GET_USER_AVATAR)
  @ApiOkResponse({ description: 'The bytes of the photo.' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  async getUserAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Res({ passthrough: true }) response: Response
  ): Promise<StreamableFile> {
    const { file, stream } = await this.userAvatarService.open(user.id, userId);
    // Only image types are ever stored as photos, so serving them inline is safe; nosniff keeps the browser honest.
    response.set({
      'Content-Type': file.mime,
      'Content-Length': String(file.size),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
      ETag: `"${file.id}"`,
    });
    return new StreamableFile(stream);
  }

  // Moderation: any user's photo, for accounts that can edit users.
  @Delete(CONSTANTS_ENDPOINTS_AVATAR.USER)
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({ action: CONSTANTS_AUDIT_AVATAR.REMOVE_USER_AVATAR, module: CONSTANTS_AUDIT_AVATAR.MODULE })
  @ApiSwaggerResponse(API_OPERATION.REMOVE_USER_AVATAR, API_ERRORS.REMOVE_USER_AVATAR)
  @ApiOkResponse({ type: AvatarResultDto })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.EDIT)
  removeUserAvatar(@Param('userId', ParseIntPipe) userId: number): Promise<AvatarResultDto> {
    return this.userAvatarService.remove(userId);
  }
}
