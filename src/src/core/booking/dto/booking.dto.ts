// libraries
import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// dto
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

// entities
import { RESERVATION_STATUSES, ReservationStatus } from '../../../repositories/reservation/entities/reservation.entity';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CommonAreaBodyDto {
  @ApiProperty({ example: 'Salón comunal' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description: string = '';

  @ApiProperty({ example: 40 })
  @IsInt()
  @Min(1)
  @Max(1000)
  capacity!: number;

  @ApiProperty({ example: '08:00' })
  @Matches(TIME)
  openTime!: string;

  @ApiProperty({ example: '22:00' })
  @Matches(TIME)
  closeTime!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  requiresApproval!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  isActive!: boolean;
}

export class CommonAreaResponseDto extends CommonAreaBodyDto {
  @ApiProperty() id!: number;
}

export class ReservationBodyDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  commonAreaId!: number;

  @ApiProperty({ example: '2026-12-24' })
  @Matches(DAY)
  @IsDateString()
  date!: string;

  @ApiProperty({ example: '14:00' })
  @Matches(TIME)
  startTime!: string;

  @ApiProperty({ example: '16:00' })
  @Matches(TIME)
  endTime!: string;

  @ApiProperty({ required: false, description: 'Only for accounts with RESERVATIONS.MANAGE.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  apartmentId?: number;
}

export class ListReservationsQueryDto extends PaginationQueryDto {
  @ApiProperty({ required: false, enum: RESERVATION_STATUSES })
  @IsOptional()
  @IsIn(RESERVATION_STATUSES)
  status?: ReservationStatus;
}

export class ReservationResponseDto {
  @ApiProperty() id!: number;
  @ApiProperty() commonAreaId!: number;
  @ApiProperty() commonAreaName!: string;
  @ApiProperty() tower!: string;
  @ApiProperty() number!: string;
  @ApiProperty() date!: string;
  @ApiProperty() startTime!: string;
  @ApiProperty() endTime!: string;
  @ApiProperty({ enum: RESERVATION_STATUSES }) status!: ReservationStatus;
}
