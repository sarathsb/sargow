import { LeadActivityType, LeadSource, LeadStatus } from '@prisma/client';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class LeadQueryDto {
  @IsOptional()
  @IsEnum(LeadStatus)
  status?: LeadStatus;
}

export class CreateLeadDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  studentName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  parentName?: string;

  @IsString()
  @Matches(/^[+0-9 -]{7,20}$/, { message: 'phone is not valid' })
  phone!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  courseInterest?: string;

  @IsOptional()
  @IsEnum(LeadSource)
  source?: LeadSource;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsDateString()
  nextFollowUpAt?: string;
}

export class UpdateLeadDto {
  /** ADMITTED is set only by the admit endpoint. */
  @IsOptional()
  @IsIn([
    LeadStatus.NEW,
    LeadStatus.CONTACTED,
    LeadStatus.FOLLOW_UP,
    LeadStatus.DEMO_CLASS,
    LeadStatus.LOST,
  ])
  status?: LeadStatus;

  @IsOptional()
  @IsDateString()
  nextFollowUpAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  lostReason?: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}

export class AddLeadActivityDto {
  @IsIn([
    LeadActivityType.CALL,
    LeadActivityType.NOTE,
    LeadActivityType.WHATSAPP,
    LeadActivityType.VISIT,
  ])
  type!: LeadActivityType;

  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  body!: string;
}

export class AdmitLeadDto {
  /** Needed when the enquiry has no email: the student account is keyed on it. */
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}
