// libraries
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

// constants
import { PAGINATION, SORT_ORDERS, SortOrder } from '../constants/global/pagination.constants';

// Query of every paged list. Each endpoint extends it with its own `sortBy` allowlist and filters; query strings
// arrive as strings, so numbers go through @Type() (the global ValidationPipe has `transform: true`).
export class PaginationQueryDto {
  @ApiProperty({ description: 'Page number, from 1.', example: 1, required: false, default: PAGINATION.DEFAULT_PAGE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = PAGINATION.DEFAULT_PAGE;

  @ApiProperty({
    description: `Items per page, from 1 to ${PAGINATION.MAX_LIMIT}.`,
    example: PAGINATION.DEFAULT_LIMIT,
    required: false,
    default: PAGINATION.DEFAULT_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION.MAX_LIMIT)
  limit: number = PAGINATION.DEFAULT_LIMIT;

  @ApiProperty({ description: 'Sort direction.', enum: SORT_ORDERS, required: false, default: 'ASC' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: SortOrder = 'ASC';
}

// Shape of every paged answer; `total` counts the whole match, not the page. Swagger documents it per item type
// through @ApiPaginatedResponse().
export class PaginatedResponseDto<T> {
  items!: T[];

  @ApiProperty({ description: 'Items matching the query, across every page.', example: 25, type: Number })
  total!: number;

  @ApiProperty({ description: 'Page returned.', example: 1, type: Number })
  page!: number;

  @ApiProperty({ description: 'Items per page requested.', example: PAGINATION.DEFAULT_LIMIT, type: Number })
  limit!: number;
}
