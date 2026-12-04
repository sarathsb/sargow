import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

// Learner pushes are not sent 22:00-06:59 IST, so only these hours can be chosen.
const FIRST_HOUR = 7;
const LAST_HOUR = 21;

class ExamRemindersDto {
  @IsBoolean()
  enabled!: boolean;

  @IsArray()
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(FIRST_HOUR, { each: true })
  @Max(LAST_HOUR, { each: true })
  hours!: number[];
}

class TimedDto {
  @IsBoolean()
  enabled!: boolean;

  @IsInt()
  @Min(FIRST_HOUR)
  @Max(LAST_HOUR)
  hour!: number;
}

class SwitchDto {
  @IsBoolean()
  enabled!: boolean;
}

export class NotificationSettingsDto {
  @IsBoolean()
  pushEnabled!: boolean;

  @IsBoolean()
  instantEnabled!: boolean;

  @IsObject()
  @ValidateNested()
  @Type(() => ExamRemindersDto)
  examReminders!: ExamRemindersDto;

  @IsObject()
  @ValidateNested()
  @Type(() => TimedDto)
  parentCards!: TimedDto;

  @IsObject()
  @ValidateNested()
  @Type(() => TimedDto)
  weeklyReport!: TimedDto;

  @IsObject()
  @ValidateNested()
  @Type(() => SwitchDto)
  instituteReminders!: SwitchDto;
}
