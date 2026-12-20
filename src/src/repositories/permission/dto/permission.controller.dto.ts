// libraries
import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';

// dto
import { PermissionEntityDto } from './permission.entity.dto';

export class CreatePermissionDto extends OmitType(PermissionEntityDto, [] as const) {}

export class FindAllPermissionDto extends PartialType(PermissionEntityDto) {}

class PermissionWorkspaceSummaryDto {
  @ApiProperty({ example: 1, type: Number })
  id!: number;

  @ApiProperty({ example: 'HOME', type: String })
  key!: string;

  @ApiProperty({ example: 'Inicio', type: String })
  label!: string;
}

class PermissionActionSummaryDto {
  @ApiProperty({ example: 1, type: Number })
  id!: number;

  @ApiProperty({ example: 'VIEW', type: String })
  key!: string;

  @ApiProperty({ example: 'View', type: String })
  label!: string;
}

export class PermissionResponseDto extends PermissionEntityDto {
  @ApiProperty({
    description: 'ID of the permission (auto-incremental).',
    example: 1,
    type: Number,
  })
  id!: number;
}

// `create()` does not load relations (BaseRepository.create has no `relations` option), so its response
// is the plain row. `findAll()` uses `findAllWithRelations` and genuinely returns these nested objects —
// only that endpoint's Swagger/TS type claims them.
export class PermissionWithRelationsResponseDto extends PermissionResponseDto {
  @ApiProperty({ description: 'Workspace this permission grants an action on.', type: PermissionWorkspaceSummaryDto })
  workspace!: PermissionWorkspaceSummaryDto;

  @ApiProperty({ description: 'Action this permission grants.', type: PermissionActionSummaryDto })
  action!: PermissionActionSummaryDto;
}
