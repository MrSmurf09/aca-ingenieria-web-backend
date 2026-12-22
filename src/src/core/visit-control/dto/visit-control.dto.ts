// libraries
import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

// dto
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

// entities
import { VISIT_STATUSES, VisitStatus } from '../../../repositories/visit/entities/visit.entity';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class VisitBodyDto {
  @ApiProperty({ example: 'Carlos Pérez' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  visitorName!: string;

  @ApiProperty({ example: '1000000000' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  visitorDocument!: string;

  @ApiProperty({ example: 'ABC123', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  vehiclePlate?: string;

  @ApiProperty({ example: '2026-12-24' })
  @Matches(DAY)
  @IsDateString()
  visitDate!: string;

  @ApiProperty({ required: false, description: 'Only for accounts with VISITS.MANAGE; ignored for residents.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  apartmentId?: number;
}

export class ListVisitsQueryDto extends PaginationQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @ApiProperty({ required: false, enum: VISIT_STATUSES })
  @IsOptional()
  @IsIn(VISIT_STATUSES)
  status?: VisitStatus;

  @ApiProperty({ required: false, example: '2026-12-24' })
  @IsOptional()
  @Matches(DAY)
  date?: string;
}

export class VisitResponseDto {
  @ApiProperty() id!: number;
  @ApiProperty() apartmentId!: number;
  @ApiProperty() tower!: string;
  @ApiProperty() number!: string;
  @ApiProperty() visitorName!: string;
  @ApiProperty() visitorDocument!: string;
  @ApiProperty({ nullable: true, type: String }) vehiclePlate!: string | null;
  @ApiProperty() visitDate!: string;
  @ApiProperty({ enum: VISIT_STATUSES }) status!: VisitStatus;
  @ApiProperty({ nullable: true, type: String }) checkedInAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) checkedOutAt!: Date | null;
}
