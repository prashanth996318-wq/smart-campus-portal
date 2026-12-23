import type { DepartmentRef, User, UserRole } from './auth';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: PaginationMeta;
}

export interface Department {
  _id: string;
  name: string;
  code: string;
  description?: string;
  headOfDepartment?: Pick<User, '_id' | 'name' | 'email' | 'role'> | null;
  building?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface Course {
  _id: string;
  code: string;
  name: string;
  department: DepartmentRef;
  semester: number;
  credits: number;
  faculty?: Pick<User, '_id' | 'name' | 'email'> | null;
  description?: string;
  isActive: boolean;
}

export interface StudentRecord {
  _id: string;
  user: User;
  rollNumber: string;
  enrollmentNo: string;
  department: DepartmentRef | null;
  courses?: Array<Pick<Course, '_id' | 'code' | 'name' | 'semester' | 'credits'>>;
  semester: number;
  section: string;
  batchYear: number;
  phone?: string;
  cgpa?: number;
}

export interface FacultyRecord {
  _id: string;
  user: User;
  employeeId: string;
  department: DepartmentRef | null;
  designation: string;
  specialization?: string;
  phone?: string;
  officeRoom?: string;
  assignedCourses?: Array<Pick<Course, '_id' | 'code' | 'name' | 'semester' | 'credits'>>;
}

export interface AttendanceRecord {
  _id: string;
  course: Pick<Course, '_id' | 'code' | 'name' | 'semester'>;
  student: Pick<User, '_id' | 'name' | 'email'>;
  date: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  markedBy?: Pick<User, '_id' | 'name' | 'email'>;
  remarks?: string;
}

export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendancePercentage: number;
}

export interface TimetableSlot {
  _id: string;
  course: Pick<Course, '_id' | 'code' | 'name' | 'semester' | 'credits'>;
  department: DepartmentRef;
  semester: number;
  section: string;
  faculty: Pick<User, '_id' | 'name' | 'email'>;
  dayOfWeek: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';
  startTime: string;
  endTime: string;
  room: string;
  type: 'lecture' | 'lab' | 'tutorial' | 'seminar';
  isActive: boolean;
}

export interface Exam {
  _id: string;
  title: string;
  course: Pick<Course, '_id' | 'code' | 'name' | 'semester'>;
  department: DepartmentRef;
  semester: number;
  section: string;
  type: 'midterm' | 'final' | 'quiz' | 'practical';
  date: string;
  startTime: string;
  durationMinutes: number;
  maxMarks: number;
  passingMarks: number;
  room?: string;
  status: 'scheduled' | 'ongoing' | 'completed' | 'published';
  publishedAt?: string | null;
}

export interface ExamResult {
  _id: string;
  exam: Pick<Exam, '_id' | 'title' | 'type' | 'date' | 'maxMarks' | 'passingMarks' | 'status'>;
  course: Pick<Course, '_id' | 'code' | 'name'>;
  student: Pick<User, '_id' | 'name' | 'email'>;
  marksObtained: number;
  isAbsent: boolean;
  grade: string;
  remarks?: string;
  isPublished: boolean;
  publishedAt?: string | null;
}

export interface FeeTransaction {
  _id: string;
  amount: number;
  method: string;
  referenceId: string;
  note?: string;
  paidAt: string;
}

export interface FeeRecord {
  _id: string;
  student: Pick<User, '_id' | 'name' | 'email'>;
  title: string;
  category: 'tuition' | 'hostel' | 'exam' | 'library' | 'transport' | 'other';
  semester: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  dueDate: string;
  status: 'pending' | 'partial' | 'paid' | 'overdue';
  remarks?: string;
  transactions: FeeTransaction[];
}

export interface FeeSummary {
  totalRecords: number;
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
  overdueCount: number;
}

export interface Notice {
  _id: string;
  title: string;
  description: string;
  category: 'academic' | 'exam' | 'event' | 'fee' | 'general' | 'urgent';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  targetRoles: UserRole[];
  department?: DepartmentRef | null;
  isPinned: boolean;
  isPublished: boolean;
  publishedAt?: string | null;
  expiresAt?: string | null;
  publishedBy?: Pick<User, '_id' | 'name' | 'role'>;
}

export interface CampusEvent {
  _id: string;
  title: string;
  description: string;
  category: 'academic' | 'cultural' | 'sports' | 'workshop' | 'seminar' | 'hackathon' | 'other';
  location: string;
  date: string;
  startTime: string;
  endTime?: string;
  organizer: string;
  capacity: number;
  status: 'draft' | 'published' | 'completed' | 'cancelled';
  attendeeCount: number;
  isRegistered: boolean;
}

export interface Complaint {
  _id: string;
  ticketNo: string;
  submittedBy: Pick<User, '_id' | 'name' | 'email' | 'role'>;
  category: 'academic' | 'hostel' | 'facility' | 'fee' | 'it' | 'library' | 'transport' | 'other';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  subject: string;
  description: string;
  status: 'Pending' | 'In Progress' | 'Resolved' | 'Rejected';
  resolutionNote?: string;
  resolvedAt?: string | null;
  createdAt: string;
  timeline?: Array<{
    _id: string;
    status: string;
    note: string;
    updatedAt: string;
  }>;
}

export interface ComplaintSummary {
  total: number;
  byStatus: {
    Pending: number;
    'In Progress': number;
    Resolved: number;
    Rejected: number;
  };
}

export interface AdminDashboardData {
  totals: {
    students: number;
    faculty: number;
    courses: number;
    departments: number;
    users: number;
  };
  attendanceStats: AttendanceSummary;
  feeStats: FeeSummary;
  complaintStats: ComplaintSummary;
  upcomingExams: Exam[];
  upcomingEvents: CampusEvent[];
  recentNotices: Notice[];
  departmentDistribution: Array<{ departmentId: string; code: string; name: string; students: number }>;
  monthlyFeeCollection: Array<{ year: number; month: number; collected: number; count: number }>;
}

export interface FacultyDashboardData {
  profile: FacultyRecord | null;
  assignedCourses: Course[];
  assignedStudentCount: number;
  attendanceSummary: AttendanceSummary;
  courseAttendanceBreakdown: Array<{
    courseId: string;
    code: string;
    name: string;
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendancePercentage: number;
  }>;
  upcomingTimetable: TimetableSlot[];
  upcomingExams: Exam[];
  recentNotices: Notice[];
  upcomingEvents: CampusEvent[];
  complaintSummary: ComplaintSummary;
}

export interface StudentDashboardData {
  profile: StudentRecord | null;
  attendanceSummary: AttendanceSummary;
  attendanceByCourse: Array<{
    courseId: string;
    code: string;
    name: string;
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendancePercentage: number;
  }>;
  feeSummary: FeeSummary;
  upcomingExams: Exam[];
  recentResults: ExamResult[];
  averageResultPercentage: number;
  myTimetable: TimetableSlot[];
  recentNotices: Notice[];
  upcomingEvents: CampusEvent[];
  complaintSummary: ComplaintSummary;
}
