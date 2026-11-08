import { LeadStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class InstituteStudentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class InstituteLeadsQueryDto extends InstituteStudentsQueryDto {
  @IsOptional()
  @IsEnum(LeadStatus)
  status?: LeadStatus;
}
