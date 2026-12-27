// libraries
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

// dto
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { SORT_ORDERS, SortOrder } from '../../../common/constants/global/pagination.constants';

// A calendar day, in Bogota time (the interface sends what the date picker gives).
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MESSAGE = 'must be a date as YYYY-MM-DD';

export const LOG_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export const LOG_RESULTS = ['success', 'failure'] as const;
export const ERROR_LEVELS = ['error', 'warn'] as const;

const trimmed = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

class DayRangeQueryDto extends PaginationQueryDto {
  // Newest first unless asked otherwise.
  @ApiProperty({ description: 'Sort direction by date.', enum: SORT_ORDERS, required: false, default: 'DESC' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: SortOrder = 'DESC';

  @ApiPropertyOptional({ description: 'First day, included (YYYY-MM-DD, Bogota time).', example: '2026-12-01' })
  @IsOptional()
  @Matches(DAY_PATTERN, { message: `from ${DAY_MESSAGE}` })
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'Last day, included whole (YYYY-MM-DD, Bogota time).', example: '2026-12-31' })
  @IsOptional()
  @Matches(DAY_PATTERN, { message: `to ${DAY_MESSAGE}` })
  @IsISO8601({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Text to look for.', maxLength: 100 })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class ListLogsQueryDto extends DayRangeQueryDto {
  @ApiPropertyOptional({ description: 'Module that wrote the entry.', example: 'authentication' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(150)
  module?: string;

  @ApiPropertyOptional({ description: 'Part of the action name.', example: 'login' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  action?: string;

  @ApiPropertyOptional({ enum: LOG_METHODS })
  @IsOptional()
  @IsIn(LOG_METHODS)
  method?: (typeof LOG_METHODS)[number];

  @ApiPropertyOptional({ description: 'Outcome of the action.', enum: LOG_RESULTS })
  @IsOptional()
  @IsIn(LOG_RESULTS)
  result?: (typeof LOG_RESULTS)[number];

  @ApiPropertyOptional({ description: 'Account that acted.', example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;
}

export class ListErrorsQueryDto extends DayRangeQueryDto {
  @ApiPropertyOptional({ enum: ERROR_LEVELS })
  @IsOptional()
  @IsIn(ERROR_LEVELS)
  level?: (typeof ERROR_LEVELS)[number];

  @ApiPropertyOptional({ description: 'Error code of the catalog.', example: 'USER-004' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  errorCode?: string;

  @ApiPropertyOptional({ description: 'Part of the route that failed.', example: 'POST /api/v1/user' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(255)
  context?: string;
}

export class LogItemDto {
  @ApiProperty({ example: 1 }) id!: number;
  @ApiProperty({ example: '2026-12-27T14:03:11.000Z' }) createdAt!: string;
  @ApiProperty({ example: 'authentication', nullable: true, type: String }) module!: string | null;
  @ApiProperty({ example: 'User login' }) action!: string;
  @ApiProperty({ example: 'POST' }) method!: string;
  @ApiProperty({ example: '/api/v1/authentication/login', nullable: true, type: String }) url!: string | null;
  @ApiProperty({ enum: LOG_RESULTS }) status!: string;
  @ApiProperty({ example: 201, nullable: true, type: Number }) statusCode!: number | null;
  @ApiProperty({ example: 1, nullable: true, type: Number }) userId!: number | null;
  @ApiProperty({ description: 'Name of the account that acted.', nullable: true, type: String }) userName!:
    string | null;
  @ApiProperty({
    description: 'Masked email on public routes.',
    example: 'ad***@example.com',
    nullable: true,
    type: String,
  })
  actor!: string | null;
  @ApiProperty({ example: 38, nullable: true, type: Number }) durationMs!: number | null;
  @ApiProperty({ nullable: true, type: String }) requestId!: string | null;
}

export class LogErrorItemDto {
  @ApiProperty({ example: 1 }) id!: number;
  @ApiProperty({ example: '2026-12-27T14:03:11.000Z' }) createdAt!: string;
  @ApiProperty({ enum: ERROR_LEVELS }) level!: string;
  @ApiProperty({ example: 'The user was not found.' }) message!: string;
  @ApiProperty({ example: 'USER-004', nullable: true, type: String }) errorCode!: string | null;
  @ApiProperty({ example: 'GET /api/v1/user/:id', nullable: true, type: String }) context!: string | null;
  @ApiProperty({ example: 'GET', nullable: true, type: String }) method!: string | null;
  @ApiProperty({ nullable: true, type: String }) url!: string | null;
  @ApiProperty({ example: 404, nullable: true, type: Number }) statusCode!: number | null;
  @ApiProperty({ example: 1, nullable: true, type: Number }) userId!: number | null;
  @ApiProperty({ nullable: true, type: String }) requestId!: string | null;
}

export class LogDetailDto extends LogItemDto {
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty({ description: 'Route params, redacted.', nullable: true, type: Object }) params!: unknown;
  @ApiProperty({ description: 'Query, redacted.', nullable: true, type: Object }) query!: unknown;
  @ApiProperty({ description: 'Body, redacted.', nullable: true, type: Object }) body!: unknown;
  @ApiProperty({ description: 'Server errors of the same request.', type: [LogErrorItemDto] })
  relatedErrors!: LogErrorItemDto[];
}

export class LogErrorDetailDto extends LogErrorItemDto {
  @ApiProperty({ nullable: true, type: String }) stack!: string | null;
  @ApiProperty({ description: 'Request data, redacted.', nullable: true, type: Object }) request!: unknown;
  @ApiProperty({ description: 'Extra information, redacted.', nullable: true, type: Object }) additionalInfo!: unknown;
  @ApiProperty({ description: 'Audit entries of the same request.', type: [LogItemDto] })
  relatedActivity!: LogItemDto[];
}
