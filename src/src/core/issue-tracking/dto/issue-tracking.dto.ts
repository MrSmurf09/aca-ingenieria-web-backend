// libraries
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

// dto
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

// entities
import {
  INCIDENT_PRIORITIES,
  INCIDENT_STATUSES,
  IncidentPriority,
  IncidentStatus,
} from '../../../repositories/incident/entities/incident.entity';

export class IncidentBodyDto {
  @ApiProperty({ example: 'Bombillo dañado en el pasillo' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title!: string;

  @ApiProperty({ example: 'El bombillo del pasillo del piso 3 no enciende.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description!: string;

  @ApiProperty({ enum: INCIDENT_PRIORITIES })
  @IsIn(INCIDENT_PRIORITIES)
  priority!: IncidentPriority;

  @ApiProperty({ required: false, description: 'Only for accounts with INCIDENTS.MANAGE; ignored for the rest.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  apartmentId?: number;
}

export class ChangeStatusDto {
  @ApiProperty({ enum: INCIDENT_STATUSES })
  @IsIn(INCIDENT_STATUSES)
  status!: IncidentStatus;
}

export class CommentBodyDto {
  @ApiProperty({ example: 'Ya enviamos al electricista.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  body!: string;
}

export class ListIncidentsQueryDto extends PaginationQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @ApiProperty({ required: false, enum: INCIDENT_STATUSES })
  @IsOptional()
  @IsIn(INCIDENT_STATUSES)
  status?: IncidentStatus;

  @ApiProperty({ required: false, enum: INCIDENT_PRIORITIES })
  @IsOptional()
  @IsIn(INCIDENT_PRIORITIES)
  priority?: IncidentPriority;
}

export class IncidentResponseDto {
  @ApiProperty() id!: number;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ enum: INCIDENT_PRIORITIES }) priority!: IncidentPriority;
  @ApiProperty({ enum: INCIDENT_STATUSES }) status!: IncidentStatus;
  @ApiProperty({ nullable: true, type: Number }) apartmentId!: number | null;
  @ApiProperty({ nullable: true, type: String }) tower!: string | null;
  @ApiProperty({ nullable: true, type: String }) number!: string | null;
  @ApiProperty() reportedById!: number;
  @ApiProperty() reporterName!: string;
  @ApiProperty() createdAt!: string;
}

export class CommentResponseDto {
  @ApiProperty() id!: number;
  @ApiProperty() authorId!: number;
  @ApiProperty() authorName!: string;
  @ApiProperty() body!: string;
  @ApiProperty() createdAt!: string;
}

export class IncidentDetailDto extends IncidentResponseDto {
  @ApiProperty({ type: [CommentResponseDto] }) comments!: CommentResponseDto[];
}
