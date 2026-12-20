// libraries
import { Module } from '@nestjs/common';

// controller
import { UserAvatarController } from './user-avatar.controller';

// services
import { UserAvatarService } from './user-avatar.service';

// modules
import { UserModule } from '../../repositories/user/user.module';
import { FileModule } from '../../repositories/file/file.module';

@Module({
  imports: [UserModule, FileModule],
  controllers: [UserAvatarController],
  providers: [UserAvatarService],
})
export class UserAvatarModule {}
