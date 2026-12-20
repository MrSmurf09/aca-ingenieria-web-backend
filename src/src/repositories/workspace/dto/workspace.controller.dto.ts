// libraries
import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';

// dto
import { WorkspaceEntityDto, WorkspaceUpdateDto } from './workspace.entity.dto';

export class CreateWorkspaceDto extends OmitType(WorkspaceEntityDto, [] as const) {}

export class UpdateWorkspaceDto extends WorkspaceUpdateDto {}

// Body of PUT /workspace/update/:id: the id comes from the route. A class (not `Omit<>`) so the ValidationPipe
// validates it.
export class UpdateWorkspaceBodyDto extends OmitType(UpdateWorkspaceDto, ['id'] as const) {}

export class FindAllWorkspaceDto extends PartialType(WorkspaceEntityDto) {}

export class WorkspaceResponseDto extends WorkspaceEntityDto {
  @ApiProperty({
    description: 'ID of the workspace (auto-incremental).',
    example: 1,
    type: Number,
  })
  id!: number;
}

// Nested menu tree returned by GET /workspace/get-tree: every active workspace with no parentId at the
// root, each carrying its active children recursively. Built in memory from the flat table (small catalog).
export class WorkspaceTreeDto extends WorkspaceResponseDto {
  @ApiProperty({
    description: 'Active child workspaces nested under this node.',
    type: () => [WorkspaceTreeDto],
  })
  children!: WorkspaceTreeDto[];
}
