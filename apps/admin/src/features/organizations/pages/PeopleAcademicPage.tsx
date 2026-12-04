import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { SelectField, TextField } from '@/components/common/Field';
import { QueryList } from '@/components/common/QueryList';
import { PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { Card } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { text } from '../../content/api';
import { listAcademicYears, listBranches } from '../api';
import { courseCreatePayload, syllabusPatch } from '../courseSyllabus';
import {
  assignTeacher,
  createBatch,
  createCourse,
  createStaff,
  createStudent,
  linkParent,
  listBatches,
  listCourses,
  listParentLinks,
  listStaff,
  listStudents,
  listSyllabusExams,
  updateCourseSyllabus,
} from '../people-academic-api';
import { useInstitute, useInstituteWrite } from '../useInstitute';

const person = (user: { displayName?: string | null; email?: string | null }) => user.displayName ?? user.email ?? '—';

/** One tab: the current records, then the form that adds to them. */
function Section<T extends { id: string }>({
  query,
  empty,
  row,
  children,
}: {
  query: UseQueryResult<T[]>;
  empty: string;
  row: (item: T) => ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
      <Card className="p-2">
        <QueryList query={query} empty={empty}>
          {(rows) => (
            <ul className="divide-y text-sm">
              {rows.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
                  {row(item)}
                </li>
              ))}
            </ul>
          )}
        </QueryList>
      </Card>
      <div className="grid gap-4">{children}</div>
    </div>
  );
}

function AddForm({ title, action, busy, onSubmit, children }: { title: string; action: string; busy: boolean; onSubmit: () => void; children: ReactNode }) {
  return (
    <Card className="p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        <Button type="submit" className="justify-self-start" disabled={busy}>
          {action}
        </Button>
      </form>
    </Card>
  );
}

function Courses() {
  const { orgId } = useInstitute();
  const courses = useQuery({ queryKey: ['institute', orgId, 'courses'], queryFn: () => listCourses(orgId) });
  // A failing exam list must not take the tab down.
  const exams = useQuery({ queryKey: ['syllabus-exams'], queryFn: listSyllabusExams });
  const examOptions: Array<[string, string]> = (exams.data ?? []).map((x) => [x.id, text(x.name)]);
  const empty = { name: '', code: '', examId: '' };
  const [form, setForm] = useState(empty);
  const add = useInstituteWrite(() => createCourse(orgId, courseCreatePayload(form)), 'Course added', () => setForm(empty));
  const syllabus = useInstituteWrite(
    (v: { courseId: string; examId: string }) => updateCourseSyllabus(orgId, v.courseId, syllabusPatch(v.examId)),
    'Syllabus updated',
  );
  return (
    <Section
      query={courses}
      empty="No courses yet"
      row={(c) => (
        <>
          <span>
            {c.name} ({c.code}) · {c.status}
          </span>
          <NativeSelect
            className="w-52"
            aria-label={`Syllabus for ${c.name}`}
            value={c.examId ?? ''}
            onChange={(e) => syllabus.mutate({ courseId: c.id, examId: e.target.value })}
          >
            <option value="">No syllabus</option>
            {c.examId && !examOptions.some(([id]) => id === c.examId) ? <option value={c.examId}>Current syllabus</option> : null}
            {examOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </NativeSelect>
        </>
      )}
    >
      <AddForm title="Add course" action="Add course" busy={add.isPending} onSubmit={() => add.mutate()}>
        <TextField label="Name" required value={form.name} onValue={(name) => setForm({ ...form, name })} />
        <TextField label="Code" required value={form.code} onValue={(code) => setForm({ ...form, code })} />
        <SelectField label="Syllabus (optional)" empty="None" options={examOptions} value={form.examId} onValue={(examId) => setForm({ ...form, examId })} />
      </AddForm>
    </Section>
  );
}

function Batches() {
  const { orgId } = useInstitute();
  const batches = useQuery({ queryKey: ['institute', orgId, 'batches'], queryFn: () => listBatches(orgId) });
  const courses = useQuery({ queryKey: ['institute', orgId, 'courses'], queryFn: () => listCourses(orgId) });
  const branches = useQuery({ queryKey: ['institute', orgId, 'branches'], queryFn: () => listBranches(orgId) });
  const years = useQuery({ queryKey: ['institute', orgId, 'years'], queryFn: () => listAcademicYears(orgId) });
  const staff = useQuery({ queryKey: ['institute', orgId, 'staff'], queryFn: () => listStaff(orgId) });
  const empty = { name: '', code: '', courseId: '', branchId: '', academicYearId: '' };
  const [form, setForm] = useState(empty);
  const [teacher, setTeacher] = useState({ batchId: '', staffId: '' });
  const add = useInstituteWrite(() => createBatch(orgId, form), 'Batch added', () => setForm(empty));
  const assign = useInstituteWrite(() => assignTeacher(orgId, teacher.batchId, teacher.staffId), 'Teacher assigned');
  const named = (rows: Array<{ id: string; name: string }> | undefined): Array<[string, string]> =>
    (rows ?? []).map((r) => [r.id, r.name]);

  return (
    <Section
      query={batches}
      empty="No batches yet"
      row={(b) => (
        <>
          <span>
            {b.name} ({b.code}) · {b.course?.name ?? 'no course'}
          </span>
          <span className="text-muted-foreground">
            {b._count?.teachers ?? 0} teachers · {b._count?.enrollments ?? 0} students
          </span>
        </>
      )}
    >
      <AddForm title="Add batch" action="Add batch" busy={add.isPending} onSubmit={() => add.mutate()}>
        <TextField label="Name" required value={form.name} onValue={(name) => setForm({ ...form, name })} />
        <TextField label="Code" required value={form.code} onValue={(code) => setForm({ ...form, code })} />
        <SelectField label="Course" required empty="Choose a course" options={named(courses.data)} value={form.courseId} onValue={(courseId) => setForm({ ...form, courseId })} />
        <SelectField label="Branch" required empty="Choose a branch" options={named(branches.data)} value={form.branchId} onValue={(branchId) => setForm({ ...form, branchId })} />
        <SelectField label="Academic year" required empty="Choose a year" options={named(years.data)} value={form.academicYearId} onValue={(academicYearId) => setForm({ ...form, academicYearId })} />
      </AddForm>
      <AddForm title="Assign a teacher" action="Assign teacher" busy={assign.isPending} onSubmit={() => assign.mutate()}>
        <SelectField label="Batch" required empty="Choose a batch" options={named(batches.data)} value={teacher.batchId} onValue={(batchId) => setTeacher({ ...teacher, batchId })} />
        <SelectField
          label="Staff member"
          required
          empty="Choose a person"
          options={(staff.data ?? []).map((s) => [s.id, `${person(s.user)} (${s.designation ?? 'staff'})`])}
          value={teacher.staffId}
          onValue={(staffId) => setTeacher({ ...teacher, staffId })}
        />
      </AddForm>
    </Section>
  );
}

function Students() {
  const { orgId, batches } = useInstitute();
  const students = useQuery({ queryKey: ['institute', orgId, 'students'], queryFn: () => listStudents(orgId) });
  const empty = { email: '', displayName: '', batchId: '' };
  const [form, setForm] = useState(empty);
  const add = useInstituteWrite(
    () => {
      // Course, branch and year follow the chosen batch, so they can't contradict it.
      const batch = batches.find((b) => b.id === form.batchId);
      return createStudent(orgId, {
        email: form.email,
        displayName: form.displayName || undefined,
        batchId: batch?.id,
        courseId: batch?.course?.id,
        branchId: batch?.branch?.id,
        academicYearId: batch?.academicYear?.id,
      });
    },
    'Student added',
    () => setForm(empty),
  );
  return (
    <Section
      query={students}
      empty="No students yet"
      row={(s) => (
        <>
          <span>{person(s.user)}</span>
          <span className="text-muted-foreground">
            {s.studentCode ?? 'no code'} · {s.course?.name ?? 'no course'}
          </span>
        </>
      )}
    >
      <AddForm title="Add student" action="Add student" busy={add.isPending} onSubmit={() => add.mutate()}>
        <TextField label="Email" type="email" required value={form.email} onValue={(email) => setForm({ ...form, email })} />
        <TextField label="Name" value={form.displayName} onValue={(displayName) => setForm({ ...form, displayName })} />
        <SelectField label="Batch (optional)" empty="No batch yet" options={batches.map((b) => [b.id, b.name])} value={form.batchId} onValue={(batchId) => setForm({ ...form, batchId })} />
      </AddForm>
    </Section>
  );
}

function StaffTab() {
  const { orgId } = useInstitute();
  const staff = useQuery({ queryKey: ['institute', orgId, 'staff'], queryFn: () => listStaff(orgId) });
  const branches = useQuery({ queryKey: ['institute', orgId, 'branches'], queryFn: () => listBranches(orgId) });
  const empty = { email: '', displayName: '', designation: 'Teacher', branchId: '' };
  const [form, setForm] = useState(empty);
  const add = useInstituteWrite(
    () =>
      createStaff(orgId, {
        email: form.email,
        displayName: form.displayName || undefined,
        designation: form.designation,
        membershipRole: 'TEACHER',
        branchId: form.branchId || undefined,
      }),
    'Staff member added',
    () => setForm(empty),
  );
  return (
    <Section
      query={staff}
      empty="No staff yet"
      row={(s) => (
        <>
          <span>{person(s.user)}</span>
          <span className="text-muted-foreground">
            {s.designation ?? 'staff'} · {s.employeeId ?? 'no employee ID'}
          </span>
        </>
      )}
    >
      <AddForm title="Add teacher" action="Add teacher" busy={add.isPending} onSubmit={() => add.mutate()}>
        <TextField label="Email" type="email" required value={form.email} onValue={(email) => setForm({ ...form, email })} />
        <TextField label="Name" value={form.displayName} onValue={(displayName) => setForm({ ...form, displayName })} />
        <TextField label="Designation" value={form.designation} onValue={(designation) => setForm({ ...form, designation })} />
        <SelectField label="Branch (optional)" empty="No branch" options={(branches.data ?? []).map((b) => [b.id, b.name])} value={form.branchId} onValue={(branchId) => setForm({ ...form, branchId })} />
      </AddForm>
    </Section>
  );
}

function Parents() {
  const { orgId } = useInstitute();
  const parents = useQuery({ queryKey: ['institute', orgId, 'parents'], queryFn: () => listParentLinks(orgId) });
  const students = useQuery({ queryKey: ['institute', orgId, 'students'], queryFn: () => listStudents(orgId) });
  const empty = { email: '', studentProfileId: '' };
  const [form, setForm] = useState(empty);
  const link = useInstituteWrite(() => linkParent(orgId, { ...form, relationship: 'Guardian' }), 'Parent linked', () => setForm(empty));
  return (
    <Section
      query={parents}
      empty="No parents linked yet"
      row={(p) => (
        <>
          <span>
            {person(p.parentUser)} → {person(p.student.user)}
          </span>
          <span className="text-muted-foreground">{p.relationship ?? 'linked'}</span>
        </>
      )}
    >
      <AddForm title="Link a parent" action="Link parent" busy={link.isPending} onSubmit={() => link.mutate()}>
        <TextField label="Parent email" type="email" required value={form.email} onValue={(email) => setForm({ ...form, email })} />
        <SelectField
          label="Student"
          required
          empty="Choose a student"
          options={(students.data ?? []).map((s) => [s.id, person(s.user)])}
          value={form.studentProfileId}
          onValue={(studentProfileId) => setForm({ ...form, studentProfileId })}
        />
      </AddForm>
    </Section>
  );
}

const TABS = [
  ['courses', 'Courses', Courses],
  ['batches', 'Batches', Batches],
  ['students', 'Students', Students],
  ['staff', 'Teachers', StaffTab],
  ['parents', 'Parents', Parents],
] as const;

export function PeopleAcademicPage() {
  return (
    <>
      <PageHeader title="People and academics" description="Courses, batches, students, teachers and parents." />
      <Tabs defaultValue="courses">
        <TabsList>
          {TABS.map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(([value, , Tab]) => (
          <TabsContent key={value} value={value}>
            <Tab />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
