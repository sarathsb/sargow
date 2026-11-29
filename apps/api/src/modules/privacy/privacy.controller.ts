import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PrivacyService } from './privacy.service';

type AuthUser = { id: string };

/** A malformed child id is just another child you cannot see: 404. */
const childIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Not found'),
});

export class EraseDto {
  @IsString()
  @MaxLength(20)
  confirm!: string;
}

@ApiTags('privacy')
@ApiBearerAuth()
@Controller('family/children')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Get(':studentUserId/privacy')
  summary(
    @CurrentUser() user: AuthUser,
    @Param('studentUserId', childIdPipe) childId: string,
  ) {
    return this.privacy.summary(user.id, childId);
  }

  @Get(':studentUserId/export')
  export(
    @CurrentUser() user: AuthUser,
    @Param('studentUserId', childIdPipe) childId: string,
  ) {
    return this.privacy.export(user.id, childId);
  }

  @Delete(':studentUserId/data')
  erase(
    @CurrentUser() user: AuthUser,
    @Param('studentUserId', childIdPipe) childId: string,
    @Body() dto: EraseDto,
  ) {
    return this.privacy.erase(user.id, childId, dto.confirm);
  }
}
