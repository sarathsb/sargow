import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, IsUUID, Length } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
import { BattlesService } from './battles.service';

class CreateBattleDto {
  @IsUUID()
  examId!: string;
}

class JoinBattleDto {
  @IsString()
  @Length(4, 12)
  code!: string;
}

@ApiTags('battles')
@ApiBearerAuth()
@RequiresConsent()
@Controller('battles')
export class BattlesController {
  constructor(private readonly battles: BattlesService) {}

  @Get()
  list(@CurrentUser() user: { id: string }) {
    return this.battles.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: { id: string }, @Body() dto: CreateBattleDto) {
    return this.battles.create(user.id, dto.examId);
  }

  @Post('join')
  join(@CurrentUser() user: { id: string }, @Body() dto: JoinBattleDto) {
    return this.battles.join(user.id, dto.code);
  }

  @Get(':id')
  get(
    @CurrentUser() user: { id: string },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.battles.get(user.id, id);
  }
}
