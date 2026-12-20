// libraries
import { ApiProperty, OmitType, PartialType, PickType } from '@nestjs/swagger';

// dto
import { ActionEntityDto, ActionUpdateDto } from './action.entity.dto';

export class CreateActionDto extends OmitType(ActionEntityDto, [] as const) {}

export class UpdateActionDto extends ActionUpdateDto {}

// Body of PUT /action/update/:id: the id comes from the route. A class (not `Omit<>`) so the ValidationPipe
// validates it.
export class UpdateActionBodyDto extends OmitType(UpdateActionDto, ['id'] as const) {}

export class FindActionDto extends PickType(ActionUpdateDto, ['id'] as const) {}

export class FindAllActionDto extends PartialType(ActionEntityDto) {}

export class ActionResponseDto extends ActionEntityDto {
  @ApiProperty({
    description: 'ID of the action (auto-incremental).',
    example: 1,
    type: Number,
  })
  id!: number;
}
