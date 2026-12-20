// libraries
import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { JwtModule, JwtService } from '@nestjs/jwt';

// constants
import { REDIS_URL_ENV } from './constants/global/redis.constants';
import { EMAIL_QUEUE } from './constants/global/queue.constants';
import {
  ACCESS_TOKEN_DEFAULT_SECONDS,
  ACCESS_TOKEN_MAX_SECONDS,
  JWT_ALGORITHM,
  JWT_ALGORITHMS,
  SECRET_KEY_MIN_LENGTH,
} from './constants/services/auth-token.constants';

// modules
import { RedisModule } from './redis/redis.module';
import { EmailQueueService } from './queue/email-queue.service';
import { EmailProcessor } from './queue/email.processor';

// services
import { EnvironmentService } from './service/environment.service';
import { ArgonService } from './service/argon2.service';
import { Base64Service } from './service/base64.service';
import { NodemailerService } from './service/nodemailer.service';
import { ErrorMessageService } from './service/error-message.service';
import { ShutdownService } from './service/shutdown.service';
import { PermissionsCacheService } from './service/permissions-cache.service';
import { SecretCipherService } from './service/secret-cipher.service';
import { TotpService } from './service/totp.service';

@Global()
@Module({
  imports: [
    RedisModule,
    // The queues open their own connections (BullMQ needs different client options than the shared cache client).
    BullModule.forRootAsync({
      useFactory: () => ({ connection: { url: new EnvironmentService().getRequired(REDIS_URL_ENV) } }),
    }),
    BullModule.registerQueue({ name: EMAIL_QUEUE }),
    JwtModule.registerAsync({
      useFactory: (environmentService: EnvironmentService) => {
        const expiresIn = environmentService.getInt(
          'JWT_ACCESS_EXPIRES_IN_SECONDS',
          ACCESS_TOKEN_DEFAULT_SECONDS,
          1,
          ACCESS_TOKEN_MAX_SECONDS
        );
        return {
          secret: environmentService.getRequired('SECRET_KEY', SECRET_KEY_MIN_LENGTH),
          signOptions: { algorithm: JWT_ALGORITHM, expiresIn },
          // maxAge also rejects tokens issued before this policy existed (they carry no `exp`).
          verifyOptions: { algorithms: JWT_ALGORITHMS, maxAge: expiresIn },
        };
      },
      inject: [EnvironmentService],
    }),
  ],
  providers: [
    EnvironmentService,
    JwtService,
    ArgonService,
    Base64Service,
    NodemailerService,
    EmailQueueService,
    EmailProcessor,
    PermissionsCacheService,
    ErrorMessageService,
    ShutdownService,
    SecretCipherService,
    TotpService,
  ],
  exports: [
    EnvironmentService,
    JwtModule,
    ArgonService,
    Base64Service,
    NodemailerService,
    EmailQueueService,
    PermissionsCacheService,
    ErrorMessageService,
    ShutdownService,
    SecretCipherService,
    TotpService,
  ],
})
export class CommonModule {}
