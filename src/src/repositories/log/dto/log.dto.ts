// libraries
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export const LOG_STATUS = { SUCCESS: 'success', FAILURE: 'failure' } as const;
export type LogStatus = (typeof LOG_STATUS)[keyof typeof LOG_STATUS];

export class LogEntityDto {
  @ApiProperty({ description: 'Audited action.', example: 'User logged in', type: String })
  @IsNotEmpty()
  @IsString()
  action!: string;

  @ApiProperty({ description: 'HTTP method.', example: 'POST', type: String })
  @IsNotEmpty()
  @IsString()
  method!: string;

  @ApiPropertyOptional({ description: 'Request URL.', type: String })
  @IsOptional()
  @IsString()
  url?: string | null;

  @ApiPropertyOptional({ description: 'Redacted route params as JSON.', type: String })
  @IsOptional()
  @IsString()
  params?: string | null;

  @ApiPropertyOptional({ description: 'Redacted query as JSON.', type: String })
  @IsOptional()
  @IsString()
  query?: string | null;

  @ApiPropertyOptional({ description: 'Redacted body as JSON.', type: String })
  @IsOptional()
  @IsString()
  body?: string | null;

  @ApiPropertyOptional({ description: 'Human description.', type: String })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ description: 'Outcome.', enum: Object.values(LOG_STATUS) })
  @IsIn(Object.values(LOG_STATUS))
  status!: LogStatus;

  @ApiPropertyOptional({ description: 'HTTP status code.', type: Number })
  @IsOptional()
  @IsInt()
  statusCode?: number | null;

  @ApiPropertyOptional({ description: 'Authenticated user id.', type: Number })
  @IsOptional()
  @IsInt()
  userId?: number | null;

  @ApiPropertyOptional({ description: 'Masked email of the actor on public routes.', type: String })
  @IsOptional()
  @IsString()
  actor?: string | null;

  @ApiPropertyOptional({ description: 'Module that owns the action.', type: String })
  @IsOptional()
  @IsString()
  module?: string | null;

  @ApiPropertyOptional({ description: 'Correlation id of the request (x-request-id).', type: String })
  @IsOptional()
  @IsString()
  requestId?: string | null;

  @ApiPropertyOptional({ description: 'Request duration in milliseconds.', type: Number })
  @IsOptional()
  @IsInt()
  durationMs?: number | null;
}
