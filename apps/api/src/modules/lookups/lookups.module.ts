import { Controller, Get, Module, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { LookupsService } from './lookups.service';

class BookQueryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  q!: string;
}

@ApiTags('lookups')
@ApiBearerAuth()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('lookups')
export class LookupsController {
  constructor(private readonly lookups: LookupsService) {}

  @Get('on-this-day')
  onThisDay() {
    return this.lookups.onThisDay();
  }

  @Get('compounds/:name')
  compound(@Param('name') name: string) {
    return this.lookups.compound(name);
  }

  @Get('books')
  books(@Query() query: BookQueryDto) {
    return this.lookups.books(query.q);
  }

  @Get('science-picture')
  sciencePicture() {
    return this.lookups.sciencePicture();
  }
}

@Module({
  controllers: [LookupsController],
  providers: [LookupsService],
})
export class LookupsModule {}
