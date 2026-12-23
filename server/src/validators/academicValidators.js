const { z } = require('zod');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:mm 24-hour format');
const dateSchema = z
  .string()
  .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Please provide a valid date');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/\d/, 'Password must contain at least one number');

const idParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

const examIdParamSchema = {
  params: z.object({ examId: objectIdSchema }),
};

const resultIdParamSchema = {
  params: z.object({ resultId: objectIdSchema }),
};

const booleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((val) => val === 'true')
  .optional();

// 1. Departments
const createDepartmentSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100),
      code: z.string().trim().min(2).max(12),
      description: z.string().trim().max(500).optional(),
      headOfDepartment: objectIdSchema.nullable().optional(),
      building: z.string().trim().max(80).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

const updateDepartmentSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      code: z.string().trim().min(2).max(12).optional(),
      description: z.string().trim().max(500).optional(),
      headOfDepartment: objectIdSchema.nullable().optional(),
      building: z.string().trim().max(80).optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const listDepartmentQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    isActive: booleanQuerySchema,
  }),
};

// 2. Courses
const createCourseSchema = {
  body: z
    .object({
      code: z.string().trim().min(2).max(20),
      name: z.string().trim().min(2).max(120),
      department: objectIdSchema,
      semester: z.coerce.number().int().min(1).max(12),
      credits: z.coerce.number().min(1).max(10),
      faculty: objectIdSchema.nullable().optional(),
      description: z.string().trim().max(600).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

const updateCourseSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      code: z.string().trim().min(2).max(20).optional(),
      name: z.string().trim().min(2).max(120).optional(),
      department: objectIdSchema.optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      credits: z.coerce.number().min(1).max(10).optional(),
      faculty: objectIdSchema.nullable().optional(),
      description: z.string().trim().max(600).optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const listCourseQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    department: objectIdSchema.optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    faculty: objectIdSchema.optional(),
    isActive: booleanQuerySchema,
    mine: booleanQuerySchema,
  }),
};

// 3. Students
const createStudentSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email(),
      password: passwordSchema,
      rollNumber: z.string().trim().min(3).max(30),
      enrollmentNo: z.string().trim().min(3).max(30),
      department: objectIdSchema.nullable().optional(),
      courses: z.array(objectIdSchema).max(30).optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      batchYear: z.coerce.number().int().min(2000).max(2100).optional(),
      phone: z.string().trim().max(20).optional(),
      dateOfBirth: dateSchema.nullable().optional(),
      gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say', '']).optional(),
      guardianName: z.string().trim().max(80).optional(),
      guardianPhone: z.string().trim().max(20).optional(),
      address: z.string().trim().max(300).optional(),
      cgpa: z.coerce.number().min(0).max(10).optional(),
    })
    .strict(),
};

const updateStudentSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      isActive: z.boolean().optional(),
      avatarUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Avatar URL must be http(s)')
        .optional(),
      rollNumber: z.string().trim().min(3).max(30).optional(),
      enrollmentNo: z.string().trim().min(3).max(30).optional(),
      department: objectIdSchema.nullable().optional(),
      courses: z.array(objectIdSchema).max(30).optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      batchYear: z.coerce.number().int().min(2000).max(2100).optional(),
      phone: z.string().trim().max(20).optional(),
      dateOfBirth: dateSchema.nullable().optional(),
      gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say', '']).optional(),
      guardianName: z.string().trim().max(80).optional(),
      guardianPhone: z.string().trim().max(20).optional(),
      address: z.string().trim().max(300).optional(),
      cgpa: z.coerce.number().min(0).max(10).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const listStudentQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    department: objectIdSchema.optional(),
    course: objectIdSchema.optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    section: z.string().trim().max(10).optional(),
    batchYear: z.coerce.number().int().min(2000).max(2100).optional(),
    isActive: booleanQuerySchema,
  }),
};

// 4. Faculty
const createFacultySchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email(),
      password: passwordSchema,
      employeeId: z.string().trim().min(2).max(30),
      department: objectIdSchema.nullable().optional(),
      designation: z.string().trim().min(2).max(80).optional(),
      specialization: z.string().trim().max(160).optional(),
      phone: z.string().trim().max(20).optional(),
      officeRoom: z.string().trim().max(40).optional(),
      joiningDate: dateSchema.optional(),
      assignCourses: z.array(objectIdSchema).max(30).optional(),
    })
    .strict(),
};

const updateFacultySchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      isActive: z.boolean().optional(),
      avatarUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Avatar URL must be http(s)')
        .optional(),
      employeeId: z.string().trim().min(2).max(30).optional(),
      department: objectIdSchema.nullable().optional(),
      designation: z.string().trim().min(2).max(80).optional(),
      specialization: z.string().trim().max(160).optional(),
      phone: z.string().trim().max(20).optional(),
      officeRoom: z.string().trim().max(40).optional(),
      joiningDate: dateSchema.optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const assignFacultyCoursesSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      courseIds: z.array(objectIdSchema).max(30),
      mode: z.enum(['set', 'add', 'remove']).default('set'),
    })
    .strict(),
};

const listFacultyQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    department: objectIdSchema.optional(),
    designation: z.string().trim().max(80).optional(),
    isActive: booleanQuerySchema,
  }),
};

// 5. Attendance
const attendanceStatusSchema = z.enum(['present', 'absent', 'late', 'excused']);

const createAttendanceSchema = {
  body: z
    .object({
      course: objectIdSchema,
      student: objectIdSchema,
      date: dateSchema,
      status: attendanceStatusSchema,
      remarks: z.string().trim().max(300).optional(),
    })
    .strict(),
};

const bulkAttendanceSchema = {
  body: z
    .object({
      course: objectIdSchema,
      date: dateSchema,
      records: z
        .array(
          z
            .object({
              student: objectIdSchema,
              status: attendanceStatusSchema,
              remarks: z.string().trim().max(300).optional(),
            })
            .strict()
        )
        .min(1, 'At least one attendance record is required')
        .max(200),
    })
    .strict(),
};

const updateAttendanceSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      status: attendanceStatusSchema.optional(),
      remarks: z.string().trim().max(300).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const listAttendanceQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    course: objectIdSchema.optional(),
    student: objectIdSchema.optional(),
    status: attendanceStatusSchema.optional(),
    date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  }),
};

// 6. Timetable
const dayOfWeekSchema = z.enum([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]);

const createTimetableSchema = {
  body: z
    .object({
      course: objectIdSchema,
      department: objectIdSchema.optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).default('A'),
      faculty: objectIdSchema.optional(),
      dayOfWeek: dayOfWeekSchema,
      startTime: timeSchema,
      endTime: timeSchema,
      room: z.string().trim().min(1).max(40),
      type: z.enum(['lecture', 'lab', 'tutorial', 'seminar']).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

const updateTimetableSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      course: objectIdSchema.optional(),
      department: objectIdSchema.optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      faculty: objectIdSchema.optional(),
      dayOfWeek: dayOfWeekSchema.optional(),
      startTime: timeSchema.optional(),
      endTime: timeSchema.optional(),
      room: z.string().trim().min(1).max(40).optional(),
      type: z.enum(['lecture', 'lab', 'tutorial', 'seminar']).optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const listTimetableQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    department: objectIdSchema.optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    section: z.string().trim().max(10).optional(),
    faculty: objectIdSchema.optional(),
    course: objectIdSchema.optional(),
    dayOfWeek: dayOfWeekSchema.optional(),
    room: z.string().trim().max(40).optional(),
    isActive: booleanQuerySchema,
  }),
};

// 7. Exams & Results
const examTypeSchema = z.enum(['midterm', 'final', 'quiz', 'practical']);
const examStatusSchema = z.enum(['scheduled', 'ongoing', 'completed', 'published']);
const gradeSchema = z.enum(['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F', 'AB']);

const createExamSchema = {
  body: z
    .object({
      title: z.string().trim().min(2).max(140),
      course: objectIdSchema,
      department: objectIdSchema.optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      type: examTypeSchema,
      date: dateSchema,
      startTime: timeSchema,
      durationMinutes: z.coerce.number().int().min(15).max(360),
      maxMarks: z.coerce.number().min(1).max(1000),
      passingMarks: z.coerce.number().min(0).max(1000).optional(),
      room: z.string().trim().max(40).optional(),
      instructions: z.string().trim().max(600).optional(),
      status: z.enum(['scheduled', 'ongoing', 'completed']).optional(),
    })
    .strict(),
};

const updateExamSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      title: z.string().trim().min(2).max(140).optional(),
      course: objectIdSchema.optional(),
      department: objectIdSchema.optional(),
      semester: z.coerce.number().int().min(1).max(12).optional(),
      section: z.string().trim().min(1).max(10).optional(),
      type: examTypeSchema.optional(),
      date: dateSchema.optional(),
      startTime: timeSchema.optional(),
      durationMinutes: z.coerce.number().int().min(15).max(360).optional(),
      maxMarks: z.coerce.number().min(1).max(1000).optional(),
      passingMarks: z.coerce.number().min(0).max(1000).optional(),
      room: z.string().trim().max(40).optional(),
      instructions: z.string().trim().max(600).optional(),
      status: examStatusSchema.optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

const listExamQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.string().optional(),
    search: z.string().optional(),
    department: objectIdSchema.optional(),
    course: objectIdSchema.optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    type: examTypeSchema.optional(),
    status: examStatusSchema.optional(),
  }),
};

const createExamResultSchema = {
  params: z.object({ examId: objectIdSchema }),
  body: z
    .object({
      student: objectIdSchema,
      marksObtained: z.coerce.number().min(0).max(1000),
      isAbsent: z.boolean().optional(),
      grade: gradeSchema.optional(),
      remarks: z.string().trim().max(300).optional(),
    })
    .strict(),
};

const bulkExamResultsSchema = {
  params: z.object({ examId: objectIdSchema }),
  body: z
    .object({
      results: z
        .array(
          z
            .object({
              student: objectIdSchema,
              marksObtained: z.coerce.number().min(0).max(1000),
              isAbsent: z.boolean().optional(),
              grade: gradeSchema.optional(),
              remarks: z.string().trim().max(300).optional(),
            })
            .strict()
        )
        .min(1)
        .max(200),
    })
    .strict(),
};

const updateExamResultSchema = {
  params: z.object({ resultId: objectIdSchema }),
  body: z
    .object({
      marksObtained: z.coerce.number().min(0).max(1000).optional(),
      isAbsent: z.boolean().optional(),
      grade: gradeSchema.optional(),
      remarks: z.string().trim().max(300).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided'),
};

module.exports = {
  objectIdSchema,
  idParamSchema,
  examIdParamSchema,
  resultIdParamSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  listDepartmentQuerySchema,
  createCourseSchema,
  updateCourseSchema,
  listCourseQuerySchema,
  createStudentSchema,
  updateStudentSchema,
  listStudentQuerySchema,
  createFacultySchema,
  updateFacultySchema,
  assignFacultyCoursesSchema,
  listFacultyQuerySchema,
  createAttendanceSchema,
  bulkAttendanceSchema,
  updateAttendanceSchema,
  listAttendanceQuerySchema,
  createTimetableSchema,
  updateTimetableSchema,
  listTimetableQuerySchema,
  createExamSchema,
  updateExamSchema,
  listExamQuerySchema,
  createExamResultSchema,
  bulkExamResultsSchema,
  updateExamResultSchema,
};
