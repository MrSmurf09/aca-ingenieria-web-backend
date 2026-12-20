// libraries
import { ApiProperty } from '@nestjs/swagger';

export class AvatarResultDto {
  @ApiProperty({
    description: 'ID of the profile photo after the change, or null when the user has none.',
    example: 12,
    type: Number,
    nullable: true,
  })
  avatarFileId!: number | null;
}

export class UploadAvatarBodyDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'The photo: png, jpeg, webp or gif, up to 5 MB.',
  })
  file!: unknown;
}
