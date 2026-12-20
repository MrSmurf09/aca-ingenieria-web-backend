// libraries
import { ApiProperty } from '@nestjs/swagger';

export class UploadedFileDto {
  @ApiProperty({ description: 'File ID.', example: 12, type: Number })
  id!: number;

  @ApiProperty({ description: 'Original file name, for display.', example: 'avatar.png', type: String })
  name!: string;

  @ApiProperty({ description: 'MIME type detected from the content.', example: 'image/png', type: String })
  mime!: string;

  @ApiProperty({ description: 'Size in bytes.', example: 20480, type: Number })
  size!: number;
}

export class FileMetadataDto extends UploadedFileDto {
  @ApiProperty({
    description: 'Where to fetch the content: a temporary storage URL, or the API route that streams it.',
    example: '/api/v1/file/12/content',
    type: String,
  })
  url!: string;

  @ApiProperty({
    description: 'When a temporary URL stops working; null when the URL does not expire (the API route).',
    example: null,
    type: String,
    nullable: true,
  })
  expiresAt!: string | null;
}

export class UploadFileBodyDto {
  @ApiProperty({ type: 'string', format: 'binary', description: 'The file to upload.' })
  file!: unknown;
}
