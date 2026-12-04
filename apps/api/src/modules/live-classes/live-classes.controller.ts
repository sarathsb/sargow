import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import {
  AdultOnly,
  RequiresConsent,
} from '../../common/decorators/requires-consent.decorator';
import {
  AddTimeOffDto,
  BookSlotDto,
  CancelDto,
  CreateOfferingDto,
  LiveClassQueryDto,
  ReplyReviewDto,
  ReviewDto,
  ScheduleClassDto,
  ScopeQueryDto,
  SetAvailabilityDto,
  SlotsQueryDto,
  TeacherSearchDto,
  UpdateOfferingDto,
  UpsertTeacherProfileDto,
} from './dto/live.dto';
import { LiveClassesService } from './live-classes.service';
import { LiveEnabledGuard } from './live-enabled.guard';
import { TeachersService } from './teachers.service';

type AuthUser = { id: string };

/** Students: find teachers, book, enrol, join and review. */
@ApiTags('live-classes')
@ApiBearerAuth()
@UseGuards(LiveEnabledGuard)
@Controller()
export class LiveClassesController {
  constructor(
    private readonly teachers: TeachersService,
    private readonly live: LiveClassesService,
  ) {}

  @Get('teachers')
  searchTeachers(@Query() query: TeacherSearchDto) {
    return this.teachers.search(query);
  }

  @Get('teachers/:id')
  teacher(@Param('id', ParseUUIDPipe) id: string) {
    return this.teachers.publicProfile(id);
  }

  @Get('teachers/:id/slots')
  slots(@Param('id', ParseUUIDPipe) id: string, @Query() query: SlotsQueryDto) {
    return this.teachers.slots(id, query.offeringId);
  }

  @Get('live-classes')
  classes(@CurrentUser() user: AuthUser, @Query() query: LiveClassQueryDto) {
    return this.live.listClasses(user.id, query);
  }

  @Get('live-classes/:id')
  classDetail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.live.classDetail(user.id, id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequiresConsent()
  @Post('live-classes/:id/enroll')
  enroll(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.live.enroll(user.id, id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequiresConsent()
  @Post('bookings')
  book(@CurrentUser() user: AuthUser, @Body() dto: BookSlotDto) {
    return this.live.bookSlot(user.id, dto);
  }

  @Get('bookings/mine')
  myBookings(@CurrentUser() user: AuthUser, @Query() query: ScopeQueryDto) {
    return this.live.myBookings(user.id, query);
  }

  @Get('bookings/:id')
  booking(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.live.bookingDetail(user.id, id);
  }

  @AdultOnly()
  @Post('bookings/:id/checkout')
  checkout(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.live.withCheckout(id, user.id);
  }

  @Post('bookings/:id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
  ) {
    return this.live.cancelByStudent(user.id, id, dto.reason);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequiresConsent()
  @Post('bookings/:id/review')
  review(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ) {
    return this.live.review(user.id, id, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @RequiresConsent()
  @Post('live-sessions/:id/join')
  join(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.live.join(user.id, id);
  }
}

/** Teachers manage their own profile, hours, prices and classes. */
@ApiTags('teacher-studio')
@ApiBearerAuth()
@UseGuards(LiveEnabledGuard)
@Controller('teacher/me')
export class TeacherStudioController {
  constructor(
    private readonly teachers: TeachersService,
    private readonly live: LiveClassesService,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.teachers.mine(user.id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Put()
  save(@CurrentUser() user: AuthUser, @Body() dto: UpsertTeacherProfileDto) {
    return this.teachers.upsertMine(user.id, dto);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.live.teacherSummary(user.id);
  }

  @Put('availability')
  availability(@CurrentUser() user: AuthUser, @Body() dto: SetAvailabilityDto) {
    return this.teachers.setAvailability(user.id, dto);
  }

  @Post('time-off')
  addTimeOff(@CurrentUser() user: AuthUser, @Body() dto: AddTimeOffDto) {
    return this.teachers.addTimeOff(user.id, dto);
  }

  @Delete('time-off/:id')
  removeTimeOff(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.teachers.removeTimeOff(user.id, id);
  }

  @Post('offerings')
  createOffering(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateOfferingDto,
  ) {
    return this.teachers.createOffering(user.id, dto);
  }

  @Patch('offerings/:id')
  updateOffering(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOfferingDto,
  ) {
    return this.teachers.updateOffering(user.id, id, dto);
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser, @Query() query: ScopeQueryDto) {
    return this.live.teacherSessions(user.id, query);
  }

  @Post('sessions')
  schedule(@CurrentUser() user: AuthUser, @Body() dto: ScheduleClassDto) {
    return this.live.scheduleAsTeacher(user.id, dto);
  }

  @Post('sessions/:id/cancel')
  cancelSession(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
  ) {
    return this.live.cancelAsTeacher(user.id, id, dto.reason);
  }

  @Post('reviews/:id/reply')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.teachers.replyToReview(user.id, id, dto);
  }
}
