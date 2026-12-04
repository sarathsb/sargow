import { AttendanceMark } from '@prisma/client';

function attendancePercentage(marks: AttendanceMark[]): number {
  if (!marks.length) return 0;
  const presentLike = marks.filter((m) =>
    (
      [
        AttendanceMark.PRESENT,
        AttendanceMark.LATE,
        AttendanceMark.EXCUSED,
      ] as AttendanceMark[]
    ).includes(m),
  ).length;
  return Number(((presentLike / marks.length) * 100).toFixed(2));
}

describe('attendance percentage rules', () => {
  it('counts PRESENT LATE EXCUSED as present-like', () => {
    expect(
      attendancePercentage([
        AttendanceMark.PRESENT,
        AttendanceMark.LATE,
        AttendanceMark.EXCUSED,
        AttendanceMark.ABSENT,
      ]),
    ).toBe(75);
  });

  it('flags low attendance under 75%', () => {
    const pct = attendancePercentage([
      AttendanceMark.PRESENT,
      AttendanceMark.ABSENT,
      AttendanceMark.ABSENT,
      AttendanceMark.ABSENT,
    ]);
    expect(pct).toBe(25);
    expect(pct < 75).toBe(true);
  });
});
