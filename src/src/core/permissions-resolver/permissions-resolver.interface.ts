// libraries
import { ApiProperty } from '@nestjs/swagger';

export class MyPermissionsResponse {
  @ApiProperty({
    description: 'Effective permission keys for the caller, each `<workspaceKey>.<actionKey>`.',
    example: ['HOME.VIEW', 'USERS_ADMINISTRATION.VIEW', 'USERS_ADMINISTRATION.EDIT'],
    type: [String],
  })
  permissionKeys!: string[];
}
