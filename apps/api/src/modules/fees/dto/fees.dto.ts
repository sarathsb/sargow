import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateFeePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  courseId?: string;

  @IsOptional()
  @IsUUID()
  batchId?: string;

  @IsInt()
  @Min(100)
  totalAmountInPaise!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  installmentCount?: number;
}

export class AssignFeePlanDto {
  @IsUUID()
  feePlanId!: string;

  @IsUUID()
  studentProfileId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  discountAmountInPaise?: number;

  @IsOptional()
  @IsDateString()
  firstDueDate?: string;
}

export class ApplyDiscountDto {
  @IsIn(['FIXED', 'PERCENT'])
  type!: 'FIXED' | 'PERCENT';

  @IsInt()
  @Min(1)
  value!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ManualPaymentDto {
  @IsInt()
  @Min(1)
  amountInPaise!: number;

  @IsIn(['CASH', 'UPI', 'BANK_TRANSFER', 'RAZORPAY', 'OTHER'])
  method!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referenceNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;

  @IsOptional()
  @IsDateString()
  paidAt?: string;
}

export class CheckoutDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  idempotencyKey?: string;
}

export class CreateFeeRefundDto {
  @IsUUID()
  paymentId!: string;

  @IsInt()
  @Min(1)
  amountInPaise!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class FeeReportQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}
