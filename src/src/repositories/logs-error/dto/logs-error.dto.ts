// libraries
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LogsErrorEntityDto {
  @ApiProperty({ description: 'Log level.', example: 'error', type: String })
  @IsNotEmpty()
  @IsString()
  level!: string;

  @ApiProperty({ description: 'Error message.', example: 'Unauthorized', type: String })
  @IsNotEmpty()
  @IsString()
  message!: string;

  @ApiPropertyOptional({ description: 'Stack trace.', type: String })
  @IsOptional()
  @IsString()
  stack?: string | null;

  @ApiPropertyOptional({ description: 'Class.method where the error happened.', type: String })
  @IsOptional()
  @IsString()
  context?: string | null;

  @ApiPropertyOptional({ description: 'Correlation id of the request (x-request-id).', type: String })
  @IsOptional()
  @IsString()
  requestId?: string | null;

  @ApiPropertyOptional({ description: 'Authenticated user id.', type: Number })
  @IsOptional()
  @IsInt()
  userId?: number | null;

  @ApiPropertyOptional({ description: 'Request URL.', type: String })
  @IsOptional()
  @IsString()
  url?: string | null;

  @ApiPropertyOptional({ description: 'HTTP method.', type: String })
  @IsOptional()
  @IsString()
  method?: string | null;

  @ApiPropertyOptional({ description: 'HTTP status code.', type: Number })
  @IsOptional()
  @IsInt()
  statusCode?: number | null;

  @ApiPropertyOptional({ description: 'Stable application error code, when the exception defines one.', type: String })
  @IsOptional()
  @IsString()
  errorCode?: string | null;

  @ApiPropertyOptional({ description: 'Redacted body / params / query as JSON.', type: String })
  @IsOptional()
  @IsString()
  request?: string | null;

  @ApiPropertyOptional({ description: 'Extra information as JSON.', type: String })
  @IsOptional()
  @IsString()
  additionalInfo?: string | null;
}
