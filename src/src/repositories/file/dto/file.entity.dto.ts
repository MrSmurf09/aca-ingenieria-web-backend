// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsString, Length, Min } from 'class-validator';

// constants
import * as FILE_PURPOSE from '../../../common/constants/global/file-purposes.json';
import { FILE_PURPOSES, FilePurpose } from '../../../common/constants/global/file-purposes.constants';

export class FileEntityDto {
  @ApiProperty({ description: 'Owner of the file (the account that uploaded it).', example: 1, type: Number })
  @IsInt()
  @Min(1)
  ownerId!: number;

  @ApiProperty({
    description: 'What the file is for. Set by the code that stores it, never by the client.',
    example: FILE_PURPOSE.GENERAL,
    enum: FILE_PURPOSES,
  })
  @IsIn(FILE_PURPOSES)
  purpose!: FilePurpose;

  @ApiProperty({ description: 'Original name of the file, for display.', example: 'avatar.png', type: String })
  @IsNotEmpty()
  @IsString()
  @Length(1, 255)
  originalName!: string;

  @ApiProperty({ description: 'MIME type detected from the content.', example: 'image/png', type: String })
  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  mime!: string;

  @ApiProperty({ description: 'Size in bytes.', example: 1024, type: Number })
  @IsInt()
  @Min(0)
  size!: number;

  @ApiProperty({
    description: 'Generated key of the object in the storage.',
    example: 'general/2026/10/3f2a.png',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  @Length(1, 255)
  storageKey!: string;

  @ApiProperty({ description: 'Storage driver that holds the object.', example: 'local', type: String })
  @IsNotEmpty()
  @IsString()
  @Length(1, 20)
  driver!: string;

  @ApiProperty({ description: 'SHA-256 of the content, in hexadecimal.', example: 'e3b0c442...', type: String })
  @IsNotEmpty()
  @IsString()
  @Length(64, 64)
  checksum!: string;
}

export class FileUpdateDto extends PartialType(FileEntityDto) {
  @ApiProperty({ description: 'File ID (auto-incremental)', example: 1, type: Number })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class FileGetDto extends PartialType(FileUpdateDto) {}
