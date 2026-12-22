// libraries
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

// dto
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

// entities
import {
  RESIDENT_RELATIONS,
  ResidentRelation,
} from '../../../repositories/apartment-resident/entities/apartment-resident.entity';

export class ApartmentBodyDto {
  @ApiProperty({ example: 'A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  tower!: string;

  @ApiProperty({ example: '402' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  number!: string;

  @ApiProperty({ example: 4 })
  @IsInt()
  @Min(0)
  @Max(200)
  floor!: number;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  isActive: boolean = true;
}

export class ListApartmentsQueryDto extends PaginationQueryDto {
  @ApiProperty({ required: false, description: 'Matches the tower or the number.' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  search?: string;
}

export class AssignResidentDto {
  @ApiProperty({ example: 7 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId!: number;

  @ApiProperty({ enum: RESIDENT_RELATIONS, example: 'owner' })
  @IsIn(RESIDENT_RELATIONS)
  relation!: ResidentRelation;
}

export class ResidentDto {
  @ApiProperty() userId!: number;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: RESIDENT_RELATIONS }) relation!: ResidentRelation;
}

export class ApartmentResponseDto {
  @ApiProperty() id!: number;
  @ApiProperty() tower!: string;
  @ApiProperty() number!: string;
  @ApiProperty() floor!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: [ResidentDto] }) residents!: ResidentDto[];
}

export class AvailableResidentDto {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
}
