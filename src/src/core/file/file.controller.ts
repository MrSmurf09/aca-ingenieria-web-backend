// libraries
import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';

// services
import { FileService } from '../../repositories/file/file.service';
import { FileAccessService } from './file-access.service';

// dto
import { FileMetadataDto, UploadedFileDto, UploadFileBodyDto } from './dto/file.controller.dto';
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// decorator
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';

// interceptor
import { MultipartErrorInterceptor } from './multipart-error.interceptor';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// storage
import { resolveFileMaxBytes } from '../../common/storage/upload-config';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// constant
import * as CONSTANTS_ENDPOINTS_FILE from '../../repositories/file/constants/file.endpoints.json';
import * as CONSTANTS_FILE_ERROR from '../../repositories/file/constants/file.errors.json';
import * as FILE_PURPOSE from '../../common/constants/global/file-purposes.json';
import { MANAGED_FILE_PURPOSES } from '../../common/constants/global/file-purposes.constants';
import { THROTTLE } from '../../common/constants/global/throttle.constants';
import { FILE_CONTENT_PATH } from '../../common/constants/global/storage.constants';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_FILE.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
@ApiBearerAuth('access-token')
@UseGuards(AuthGuard('jwt'))
export class FileController {
  constructor(
    private readonly fileService: FileService,
    private readonly fileAccessService: FileAccessService
  ) {}

  // Interceptor order is execution order: the error mapper wraps multer, and the idempotency check (declared above,
  // registered later) runs after multer, so it can hash the uploaded file and not only the empty multipart body.
  @Post(CONSTANTS_ENDPOINTS_FILE.UPLOAD)
  @Idempotent()
  @UseInterceptors(
    MultipartErrorInterceptor,
    FileInterceptor('file', { limits: { fileSize: resolveFileMaxBytes(), files: 1, fields: 0 } })
  )
  @Throttle(THROTTLE.SENSITIVE)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadFileBodyDto })
  @ApiSwaggerResponse(API_OPERATION.UPLOAD, API_ERRORS.UPLOAD)
  @ApiCreatedResponse({ type: UploadedFileDto })
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined
  ): Promise<UploadedFileDto> {
    if (!file) throw new AppException(CONSTANTS_FILE_ERROR.missingFile, HttpStatus.BAD_REQUEST);
    const stored = await this.fileService.store({
      ownerId: user.id,
      buffer: file.buffer,
      originalName: file.originalname,
      purpose: FILE_PURPOSE.GENERAL,
    });
    return { id: stored.id, name: stored.originalName, mime: stored.mime, size: stored.size };
  }

  @Get(CONSTANTS_ENDPOINTS_FILE.GET_FILE)
  @ApiSwaggerResponse(API_OPERATION.GET_FILE, API_ERRORS.GET_FILE)
  @ApiOkResponse({ type: FileMetadataDto })
  async getFile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number
  ): Promise<FileMetadataDto> {
    const file = await this.fileAccessService.getAccessible(user.id, id);
    return {
      id: file.id,
      name: file.originalName,
      mime: file.mime,
      size: file.size,
      url: FILE_CONTENT_PATH(file.id),
      expiresAt: null,
    };
  }

  @Get(CONSTANTS_ENDPOINTS_FILE.CONTENT)
  @ApiSwaggerResponse(API_OPERATION.CONTENT, API_ERRORS.CONTENT)
  @ApiOkResponse({ description: 'The bytes of the file.' })
  async content(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) response: Response
  ): Promise<StreamableFile> {
    const file = await this.fileAccessService.getAccessible(user.id, id);
    response.set({
      'Content-Type': file.mime,
      'Content-Length': String(file.size),
      'Content-Disposition': 'attachment',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(await this.fileService.openContent(file));
  }

  @Delete(CONSTANTS_ENDPOINTS_FILE.REMOVE)
  @Throttle(THROTTLE.SENSITIVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number): Promise<boolean> {
    const file = await this.fileAccessService.getAccessible(user.id, id);
    // Another flow owns these files (the profile photo is removed through /user-avatar), for the owner and for admins.
    if (MANAGED_FILE_PURPOSES.includes(file.purpose)) {
      throw new AppException(CONSTANTS_FILE_ERROR.managedByAnotherFlow, HttpStatus.CONFLICT);
    }
    await this.fileService.softDelete(file.id);
    return true;
  }
}
