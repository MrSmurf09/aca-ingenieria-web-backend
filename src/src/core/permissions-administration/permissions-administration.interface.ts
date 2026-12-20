// libraries
import { ApiProperty } from '@nestjs/swagger';

// dto
import { WorkspaceResponseDto } from '../../repositories/workspace/dto/workspace.controller.dto';

export class WorkspacePermissionItemDto {
  @ApiProperty({ description: 'ID of the grantable permission.', example: 1, type: Number })
  permissionId!: number;

  @ApiProperty({ description: 'Catalog key of the action this permission grants.', example: 'VIEW', type: String })
  actionKey!: string;

  @ApiProperty({ description: 'Label of the action this permission grants.', example: 'View', type: String })
  actionLabel!: string;
}

// Same tree shape as WorkspaceTreeDto (Flow 1), plus the grantable permissions of each node — the
// shape the admin UI's permission-matrix checkbox tree renders directly.
export class WorkspaceAdminTreeDto extends WorkspaceResponseDto {
  @ApiProperty({ description: 'Permissions grantable on this workspace.', type: [WorkspacePermissionItemDto] })
  permissions!: WorkspacePermissionItemDto[];

  @ApiProperty({ description: 'Active child workspaces nested under this node.', type: () => [WorkspaceAdminTreeDto] })
  children!: WorkspaceAdminTreeDto[];
}

export class OverrideResponseItemDto {
  @ApiProperty({ example: 1, type: Number })
  permissionId!: number;

  @ApiProperty({ example: 'grant', enum: ['grant', 'revoke'] })
  effect!: 'grant' | 'revoke';
}

export class UserPermissionsDto {
  @ApiProperty({
    description: 'ID of the role assigned to the user, if any.',
    example: 1,
    type: Number,
    nullable: true,
  })
  roleId!: number | null;

  @ApiProperty({
    description: 'Catalog key of the assigned role, if any.',
    example: 'admin',
    type: String,
    nullable: true,
  })
  roleKey!: string | null;

  @ApiProperty({
    description:
      'Effective permission IDs for this user (role permissions plus grant overrides, minus revoke overrides).',
    example: [1, 2, 3],
    type: [Number],
  })
  effectivePermissionIds!: number[];

  @ApiProperty({
    description: "The user's individual overrides on top of their role.",
    type: [OverrideResponseItemDto],
  })
  overrides!: OverrideResponseItemDto[];
}
