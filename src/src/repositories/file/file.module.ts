// libraries
import { Module } from '@nestjs/common';

// services
import { FileService } from './file.service';
import { EnvironmentService } from '../../common/service/environment.service';

// repositories
import { FileRepository } from './repositories/file.repository';

// storage
import { S3Client } from '@aws-sdk/client-s3';
import { FileStorage } from '../../common/storage/file-storage.interface';
import { S3FileStorage } from '../../common/storage/s3-file-storage';

// constants
import {
  FILE_STORAGE,
  S3_BUCKET_ENV,
  S3_ENDPOINT_ENV,
  S3_FORCE_PATH_STYLE_ENV,
  S3_REGION_ENV,
} from '../../common/constants/global/storage.constants';

@Module({
  providers: [
    FileService,
    FileRepository,
    {
      provide: FILE_STORAGE,
      // Without a bucket the app cannot store a file, so it fails at startup instead of at the first upload.
      useFactory: (environmentService: EnvironmentService): FileStorage => {
        const bucket = environmentService.getRequired(S3_BUCKET_ENV);
        const region = environmentService.getRequired(S3_REGION_ENV);
        const endpoint = environmentService.get(S3_ENDPOINT_ENV);
        const client = new S3Client({
          region,
          ...(endpoint && { endpoint, forcePathStyle: environmentService.get(S3_FORCE_PATH_STYLE_ENV) === 'true' }),
        });
        return new S3FileStorage(client, bucket);
      },
      inject: [EnvironmentService],
    },
  ],
  exports: [FileService],
})
export class FileModule {}
