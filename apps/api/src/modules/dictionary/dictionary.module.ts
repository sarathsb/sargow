import { Controller, Get, Module, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { DictionaryService } from './dictionary.service';

@ApiTags('dictionary')
@ApiBearerAuth()
@Controller('dictionary')
export class DictionaryController {
  constructor(private readonly dictionary: DictionaryService) {}

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get(':word')
  lookup(@Param('word') word: string) {
    return this.dictionary.lookup(word);
  }
}

@Module({
  controllers: [DictionaryController],
  providers: [DictionaryService],
})
export class DictionaryModule {}
