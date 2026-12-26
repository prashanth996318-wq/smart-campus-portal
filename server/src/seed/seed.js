const mongoose = require('mongoose');
const { env } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Department = require('../models/Department');
const Course = require('../models/Course');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const Attendance = require('../models/Attendance');
const TimetableSlot = require('../models/TimetableSlot');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const FeeRecord = require('../models/FeeRecord');
const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Complaint = require('../models/Complaint');

const daysFromNow = (offsetDays) => {
  const d = new Date();
  d.setUTCHours(10, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
};

const dayStartFromNow = (offsetDays) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return Attendance.normalizeUtcDate(d);
};

const bump = (stats, key, isCreated) => {
  if (!stats[key]) stats[key] = { created: 0, skipped: 0 };
  stats[key][isCreated ? 'created' : 'skipped'] += 1;
};

const ensureUser = async ({ name, email, password, role }, stats) => {
  let user = await User.findOne({ email: email.toLowerCase() });
  if (user) {
    bump(stats, 'users', false);
    return user;
  }
  user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash: password, // Hashed by User pre-save hook via bcrypt
    role,
    isActive: true,
  });
  bump(stats, 'users', true);
  return user;
};

const runSeed = async ({ disconnect = true, silent = false, mongoUri = null } = {}) => {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = (process.env.SEED_ADMIN_PASSWORD || '').trim();
  const demoPassword = (process.env.SEED_DEMO_PASSWORD || adminPassword).trim();

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in server/.env before running the seed script.'
    );
  }
  if (adminPassword.length < 8) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 8 characters long.');
  }

  if (mongoose.connection.readyState !== 1) {
    await connectDB(mongoUri || env.mongodbUri);
  }

  const stats = {};

  // 1. Initial Admin (from environment variables, never overwrites existing account)
  const admin = await ensureUser(
    {
      name: 'Campus Administrator',
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
    },
    stats
  );

  // 2. Departments
  const deptSpecs = [
    {
      name: 'Computer Science & Engineering',
      code: 'CSE',
      building: 'Quantum Computing Tower',
      description: 'AI, distributed systems, cybersecurity, and software engineering.',
    },
    {
      name: 'Electronics & Communication',
      code: 'ECE',
      building: 'Photonics Innovation Block',
      description: 'Embedded systems, VLSI design, robotics, and signal processing.',
    },
    {
      name: 'Mechanical Engineering',
      code: 'ME',
      building: 'Aero Dynamics Hall',
      description: 'Thermal systems, CAD/CAM automation, and sustainable energy.',
    },
  ];

  const deptByCode = {};
  for (const spec of deptSpecs) {
    let dept = await Department.findOne({ code: spec.code });
    if (!dept) {
      dept = await Department.create(spec);
      bump(stats, 'departments', true);
    } else {
      bump(stats, 'departments', false);
    }
    deptByCode[spec.code] = dept;
  }

  // 3. Faculty accounts + profiles
  const facultySpecs = [
    {
      name: 'Dr. Aarav Mehta',
      email: 'aarav.mehta@smartcampus.edu',
      employeeId: 'FAC-CSE-101',
      deptCode: 'CSE',
      designation: 'Professor & HOD',
      specialization: 'Artificial Intelligence & Machine Learning',
      officeRoom: 'QT-401',
    },
    {
      name: 'Dr. Priya Nair',
      email: 'priya.nair@smartcampus.edu',
      employeeId: 'FAC-ECE-102',
      deptCode: 'ECE',
      designation: 'Associate Professor',
      specialization: 'Embedded Systems & IoT',
      officeRoom: 'PI-214',
    },
    {
      name: 'Prof. Rohan Kulkarni',
      email: 'rohan.kulkarni@smartcampus.edu',
      employeeId: 'FAC-ME-103',
      deptCode: 'ME',
      designation: 'Assistant Professor',
      specialization: 'Robotics & Automation',
      officeRoom: 'AD-118',
    },
  ];

  const facultyByEmpId = {};
  for (const spec of facultySpecs) {
    const user = await ensureUser(
      {
        name: spec.name,
        email: spec.email,
        password: demoPassword,
        role: 'faculty',
      },
      stats
    );

    let profile = await FacultyProfile.findOne({ user: user._id });
    if (!profile) {
      profile = await FacultyProfile.findOne({ employeeId: spec.employeeId });
    }
    if (!profile) {
      profile = await FacultyProfile.create({
        user: user._id,
        employeeId: spec.employeeId,
        department: deptByCode[spec.deptCode]._id,
        designation: spec.designation,
        specialization: spec.specialization,
        officeRoom: spec.officeRoom,
      });
      bump(stats, 'facultyProfiles', true);
    } else {
      bump(stats, 'facultyProfiles', false);
    }

    // Assign department head if unset
    const dept = deptByCode[spec.deptCode];
    if (!dept.headOfDepartment) {
      dept.headOfDepartment = user._id;
      await dept.save();
    }

    facultyByEmpId[spec.employeeId] = { user, profile };
  }

  // 4. Courses
  const courseSpecs = [
    {
      code: 'CS301',
      name: 'Distributed Cloud Systems',
      deptCode: 'CSE',
      semester: 5,
      credits: 4,
      facultyEmpId: 'FAC-CSE-101',
      description: 'Consensus protocols, sharding, microservices, and fault tolerance.',
    },
    {
      code: 'CS302',
      name: 'Deep Learning & Neural Architectures',
      deptCode: 'CSE',
      semester: 5,
      credits: 4,
      facultyEmpId: 'FAC-CSE-101',
      description: 'Transformers, vision networks, optimization, and deployment.',
    },
    {
      code: 'EC201',
      name: 'Digital Signal Processing',
      deptCode: 'ECE',
      semester: 3,
      credits: 3,
      facultyEmpId: 'FAC-ECE-102',
      description: 'Fourier transforms, filter synthesis, and real-time DSP.',
    },
    {
      code: 'EC202',
      name: 'IoT & Smart Sensor Networks',
      deptCode: 'ECE',
      semester: 3,
      credits: 3,
      facultyEmpId: 'FAC-ECE-102',
      description: 'Low-power microcontrollers, telemetry, and edge intelligence.',
    },
    {
      code: 'ME201',
      name: 'Robotics Kinematics & Control',
      deptCode: 'ME',
      semester: 4,
      credits: 4,
      facultyEmpId: 'FAC-ME-103',
      description: 'Forward/inverse kinematics, motion planning, and PID control.',
    },
    {
      code: 'ME202',
      name: 'Advanced CAD/CAM Manufacturing',
      deptCode: 'ME',
      semester: 4,
      credits: 3,
      facultyEmpId: 'FAC-ME-103',
      description: 'Parametric modeling, CNC toolpaths, and additive manufacturing.',
    },
  ];

  const courseByCode = {};
  for (const spec of courseSpecs) {
    let course = await Course.findOne({ code: spec.code });
    if (!course) {
      course = await Course.create({
        code: spec.code,
        name: spec.name,
        department: deptByCode[spec.deptCode]._id,
        semester: spec.semester,
        credits: spec.credits,
        faculty: facultyByEmpId[spec.facultyEmpId].user._id,
        description: spec.description,
      });
      bump(stats, 'courses', true);
    } else {
      bump(stats, 'courses', false);
    }
    courseByCode[spec.code] = course;
  }

  // 5. Students
  const studentSpecs = [
    {
      name: 'Ananya Sharma',
      email: 'ananya.sharma@smartcampus.edu',
      rollNumber: 'SC-2024-CSE-001',
      enrollmentNo: 'ENR-2024-0001',
      deptCode: 'CSE',
      semester: 5,
      section: 'A',
      batchYear: 2024,
      cgpa: 9.1,
      courseCodes: ['CS301', 'CS302'],
    },
    {
      name: 'Kabir Verma',
      email: 'kabir.verma@smartcampus.edu',
      rollNumber: 'SC-2024-CSE-002',
      enrollmentNo: 'ENR-2024-0002',
      deptCode: 'CSE',
      semester: 5,
      section: 'A',
      batchYear: 2024,
      cgpa: 8.6,
      courseCodes: ['CS301', 'CS302'],
    },
    {
      name: 'Meera Iyer',
      email: 'meera.iyer@smartcampus.edu',
      rollNumber: 'SC-2025-ECE-001',
      enrollmentNo: 'ENR-2025-0003',
      deptCode: 'ECE',
      semester: 3,
      section: 'A',
      batchYear: 2025,
      cgpa: 8.9,
      courseCodes: ['EC201', 'EC202'],
    },
    {
      name: 'Arjun Patel',
      email: 'arjun.patel@smartcampus.edu',
      rollNumber: 'SC-2025-ECE-002',
      enrollmentNo: 'ENR-2025-0004',
      deptCode: 'ECE',
      semester: 3,
      section: 'A',
      batchYear: 2025,
      cgpa: 8.2,
      courseCodes: ['EC201', 'EC202'],
    },
    {
      name: 'Diya Deshmukh',
      email: 'diya.deshmukh@smartcampus.edu',
      rollNumber: 'SC-2024-ME-001',
      enrollmentNo: 'ENR-2024-0005',
      deptCode: 'ME',
      semester: 4,
      section: 'A',
      batchYear: 2024,
      cgpa: 8.8,
      courseCodes: ['ME201', 'ME202'],
    },
    {
      name: 'Vikram Singh',
      email: 'vikram.singh@smartcampus.edu',
      rollNumber: 'SC-2024-ME-002',
      enrollmentNo: 'ENR-2024-0006',
      deptCode: 'ME',
      semester: 4,
      section: 'A',
      batchYear: 2024,
      cgpa: 7.9,
      courseCodes: ['ME201', 'ME202'],
    },
  ];

  const studentByRoll = {};
  for (const spec of studentSpecs) {
    const user = await ensureUser(
      {
        name: spec.name,
        email: spec.email,
        password: demoPassword,
        role: 'student',
      },
      stats
    );

    let profile = await StudentProfile.findOne({ user: user._id });
    if (!profile) {
      profile = await StudentProfile.findOne({ rollNumber: spec.rollNumber });
    }
    if (!profile) {
      profile = await StudentProfile.create({
        user: user._id,
        rollNumber: spec.rollNumber,
        enrollmentNo: spec.enrollmentNo,
        department: deptByCode[spec.deptCode]._id,
        courses: spec.courseCodes.map((c) => courseByCode[c]._id),
        semester: spec.semester,
        section: spec.section,
        batchYear: spec.batchYear,
        cgpa: spec.cgpa,
      });
      bump(stats, 'studentProfiles', true);
    } else {
      bump(stats, 'studentProfiles', false);
    }

    studentByRoll[spec.rollNumber] = { user, profile };
  }

  // 6. Timetable slots (conflict-free)
  const slotSpecs = [
    { course: 'CS301', dayOfWeek: 'monday', startTime: '09:00', endTime: '10:30', room: 'QT-101', type: 'lecture' },
    { course: 'CS302', dayOfWeek: 'tuesday', startTime: '11:00', endTime: '12:30', room: 'QT-LAB1', type: 'lab' },
    { course: 'CS301', dayOfWeek: 'wednesday', startTime: '14:00', endTime: '15:00', room: 'QT-101', type: 'tutorial' },
    { course: 'EC201', dayOfWeek: 'monday', startTime: '10:30', endTime: '12:00', room: 'PI-201', type: 'lecture' },
    { course: 'EC202', dayOfWeek: 'thursday', startTime: '09:30', endTime: '11:00', room: 'PI-LAB2', type: 'lab' },
    { course: 'ME201', dayOfWeek: 'tuesday', startTime: '09:00', endTime: '10:30', room: 'AD-102', type: 'lecture' },
    { course: 'ME202', dayOfWeek: 'friday', startTime: '13:30', endTime: '15:00', room: 'AD-CAD1', type: 'lab' },
  ];

  for (const s of slotSpecs) {
    const course = courseByCode[s.course];
    const exists = await TimetableSlot.exists({
      course: course._id,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      section: 'A',
    });
    if (!exists) {
      await TimetableSlot.create({
        course: course._id,
        department: course.department,
        semester: course.semester,
        section: 'A',
        faculty: course.faculty,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        type: s.type,
      });
      bump(stats, 'timetableSlots', true);
    } else {
      bump(stats, 'timetableSlots', false);
    }
  }

  // 7. Attendance records
  const attendanceSpecs = [
    { roll: 'SC-2024-CSE-001', course: 'CS301', dayOffset: -5, status: 'present' },
    { roll: 'SC-2024-CSE-001', course: 'CS301', dayOffset: -3, status: 'present' },
    { roll: 'SC-2024-CSE-001', course: 'CS302', dayOffset: -2, status: 'late' },
    { roll: 'SC-2024-CSE-002', course: 'CS301', dayOffset: -5, status: 'present' },
    { roll: 'SC-2024-CSE-002', course: 'CS301', dayOffset: -3, status: 'absent' },
    { roll: 'SC-2025-ECE-001', course: 'EC201', dayOffset: -4, status: 'present' },
    { roll: 'SC-2025-ECE-002', course: 'EC201', dayOffset: -4, status: 'excused' },
    { roll: 'SC-2024-ME-001', course: 'ME201', dayOffset: -3, status: 'present' },
    { roll: 'SC-2024-ME-002', course: 'ME201', dayOffset: -3, status: 'absent' },
  ];

  for (const a of attendanceSpecs) {
    const course = courseByCode[a.course];
    const student = studentByRoll[a.roll].user;
    const date = dayStartFromNow(a.dayOffset);
    const exists = await Attendance.exists({ course: course._id, student: student._id, date });
    if (!exists) {
      await Attendance.create({
        course: course._id,
        student: student._id,
        date,
        status: a.status,
        markedBy: course.faculty,
      });
      bump(stats, 'attendance', true);
    } else {
      bump(stats, 'attendance', false);
    }
  }

  // 8. Exams & Results
  const examSpecs = [
    {
      title: 'CS301 Midterm Assessment',
      course: 'CS301',
      type: 'midterm',
      dayOffset: -10,
      startTime: '10:00',
      durationMinutes: 90,
      maxMarks: 100,
      room: 'QT-AUD',
      status: 'published',
    },
    {
      title: 'CS302 Deep Learning Final Exam',
      course: 'CS302',
      type: 'final',
      dayOffset: 12,
      startTime: '09:30',
      durationMinutes: 180,
      maxMarks: 100,
      room: 'QT-HALL-A',
      status: 'scheduled',
    },
    {
      title: 'EC201 Digital Signal Quiz',
      course: 'EC201',
      type: 'quiz',
      dayOffset: 7,
      startTime: '11:00',
      durationMinutes: 45,
      maxMarks: 50,
      room: 'PI-201',
      status: 'scheduled',
    },
  ];

  const examByTitle = {};
  for (const e of examSpecs) {
    const course = courseByCode[e.course];
    let exam = await Exam.findOne({ title: e.title, course: course._id });
    if (!exam) {
      exam = await Exam.create({
        title: e.title,
        course: course._id,
        department: course.department,
        semester: course.semester,
        section: 'ALL',
        type: e.type,
        date: daysFromNow(e.dayOffset),
        startTime: e.startTime,
        durationMinutes: e.durationMinutes,
        maxMarks: e.maxMarks,
        room: e.room,
        status: e.status,
        createdBy: admin._id,
        publishedAt: e.status === 'published' ? daysFromNow(-4) : null,
      });
      bump(stats, 'exams', true);
    } else {
      bump(stats, 'exams', false);
    }
    examByTitle[e.title] = exam;
  }

  const publishedExam = examByTitle['CS301 Midterm Assessment'];
  const resultSpecs = [
    { roll: 'SC-2024-CSE-001', marks: 94, remarks: 'Outstanding architecture insight.' },
    { roll: 'SC-2024-CSE-002', marks: 81, remarks: 'Strong distributed systems analysis.' },
  ];
  for (const r of resultSpecs) {
    const student = studentByRoll[r.roll].user;
    const exists = await ExamResult.exists({ exam: publishedExam._id, student: student._id });
    if (!exists) {
      await ExamResult.create({
        exam: publishedExam._id,
        student: student._id,
        course: publishedExam.course,
        marksObtained: r.marks,
        grade: ExamResult.calculateGrade(r.marks, publishedExam.maxMarks, false),
        remarks: r.remarks,
        gradedBy: facultyByEmpId['FAC-CSE-101'].user._id,
        isPublished: true,
        publishedAt: publishedExam.publishedAt || new Date(),
      });
      bump(stats, 'examResults', true);
    } else {
      bump(stats, 'examResults', false);
    }
  }

  // 9. Fee records
  const feeSpecs = [
    {
      roll: 'SC-2024-CSE-001',
      title: 'Semester 5 Tuition Fee',
      category: 'tuition',
      semester: 5,
      totalAmount: 45000,
      paidAmount: 45000,
      dueDateOffset: 20,
      method: 'upi',
      ref: 'SEED-FEE-001',
    },
    {
      roll: 'SC-2024-CSE-002',
      title: 'Semester 5 Tuition Fee',
      category: 'tuition',
      semester: 5,
      totalAmount: 45000,
      paidAmount: 25000,
      dueDateOffset: 15,
      method: 'card',
      ref: 'SEED-FEE-002',
    },
    {
      roll: 'SC-2025-ECE-001',
      title: 'Semester 3 Lab & Exam Fee',
      category: 'exam',
      semester: 3,
      totalAmount: 8500,
      paidAmount: 0,
      dueDateOffset: 10,
    },
    {
      roll: 'SC-2024-ME-001',
      title: 'Hostel Accommodation Fee',
      category: 'hostel',
      semester: 4,
      totalAmount: 32000,
      paidAmount: 16000,
      dueDateOffset: -3,
      method: 'bank_transfer',
      ref: 'SEED-FEE-004',
    },
  ];

  for (const f of feeSpecs) {
    const student = studentByRoll[f.roll].user;
    const exists = await FeeRecord.exists({ student: student._id, title: f.title, semester: f.semester });
    if (!exists) {
      await FeeRecord.create({
        student: student._id,
        title: f.title,
        category: f.category,
        semester: f.semester,
        totalAmount: f.totalAmount,
        paidAmount: f.paidAmount,
        dueDate: daysFromNow(f.dueDateOffset),
        transactions:
          f.paidAmount > 0
            ? [
                {
                  amount: f.paidAmount,
                  method: f.method || 'online',
                  referenceId: f.ref || 'SEED-INIT',
                  note: 'Seeded payment history record',
                  paidAt: daysFromNow(-6),
                  recordedBy: admin._id,
                },
              ]
            : [],
        createdBy: admin._id,
      });
      bump(stats, 'fees', true);
    } else {
      bump(stats, 'fees', false);
    }
  }

  // 10. Notices
  const noticeSpecs = [
    {
      title: 'Winter Semester Final Examination Schedule Released',
      description:
        'All departments have finalized the upcoming semester examination timetable. Students must carry their digital campus ID cards.',
      category: 'exam',
      priority: 'high',
      isPinned: true,
      targetRoles: ['admin', 'faculty', 'student'],
      expiresOffset: 45,
    },
    {
      title: 'AI & Robotics Innovation Grant Applications Open',
      description:
        'Student teams across CSE, ECE, and ME may submit project proposals for the annual Smart Campus innovation grant before next Friday.',
      category: 'academic',
      priority: 'normal',
      isPinned: false,
      targetRoles: ['faculty', 'student'],
      expiresOffset: 30,
    },
    {
      title: 'Semester Fee Payment Window Reminder',
      description:
        'Students with pending or partial tuition balances are requested to complete payments before the due date to avoid late penalties.',
      category: 'fee',
      priority: 'high',
      isPinned: false,
      targetRoles: ['student'],
      expiresOffset: 25,
    },
  ];

  for (const n of noticeSpecs) {
    const exists = await Notice.exists({ title: n.title });
    if (!exists) {
      await Notice.create({
        title: n.title,
        description: n.description,
        category: n.category,
        priority: n.priority,
        isPinned: n.isPinned,
        isPublished: true,
        targetRoles: n.targetRoles,
        publishedAt: new Date(),
        expiresAt: daysFromNow(n.expiresOffset),
        publishedBy: admin._id,
      });
      bump(stats, 'notices', true);
    } else {
      bump(stats, 'notices', false);
    }
  }

  // 11. Events
  const eventSpecs = [
    {
      title: 'Quantum Nexus Hackathon 2027',
      description: '36-hour campus-wide hackathon covering AI, Web3, IoT, and futuristic 3D experiences.',
      category: 'hackathon',
      location: 'Innovation Hub Auditorium',
      dayOffset: 18,
      startTime: '09:00',
      endTime: '20:00',
      organizer: 'Smart Campus Tech Council',
      capacity: 300,
    },
    {
      title: 'Autonomous Robotics Showcase',
      description: 'Live demonstrations of autonomous drones, rover navigation, and neural control systems.',
      category: 'workshop',
      location: 'Photonics Arena',
      dayOffset: 10,
      startTime: '14:00',
      endTime: '17:30',
      organizer: 'ECE & ME Robotics Club',
      capacity: 150,
    },
    {
      title: 'Aurora Cultural & Music Night',
      description: 'Annual evening celebration featuring live student bands, light shows, and digital art.',
      category: 'cultural',
      location: 'Central Amphitheater',
      dayOffset: 25,
      startTime: '18:00',
      endTime: '22:00',
      organizer: 'Student Cultural Board',
      capacity: 600,
    },
  ];

  for (const ev of eventSpecs) {
    const exists = await Event.exists({ title: ev.title });
    if (!exists) {
      await Event.create({
        title: ev.title,
        description: ev.description,
        category: ev.category,
        location: ev.location,
        date: daysFromNow(ev.dayOffset),
        startTime: ev.startTime,
        endTime: ev.endTime,
        organizer: ev.organizer,
        capacity: ev.capacity,
        status: 'published',
        publishedAt: new Date(),
        createdBy: admin._id,
      });
      bump(stats, 'events', true);
    } else {
      bump(stats, 'events', false);
    }
  }

  // 12. Complaints
  const complaintSpecs = [
    {
      roll: 'SC-2024-CSE-001',
      category: 'it',
      priority: 'high',
      subject: 'Wi-Fi latency in Quantum Tower Lab 2',
      description: 'High packet loss occurs during afternoon cloud systems lab sessions.',
      status: 'In Progress',
      resolutionNote: 'Network engineering team is upgrading access point firmware.',
    },
    {
      roll: 'SC-2025-ECE-001',
      category: 'library',
      priority: 'medium',
      subject: 'Request for additional DSP reference copies',
      description: 'Only two physical copies of the core DSP textbook are currently available for borrowing.',
      status: 'Pending',
      resolutionNote: '',
    },
    {
      roll: 'SC-2024-ME-001',
      category: 'facility',
      priority: 'low',
      subject: 'Projector calibration in Hall AD-102',
      description: 'Display edges appear slightly blurred during CAD projection sessions.',
      status: 'Resolved',
      resolutionNote: 'Projector lens cleaned and recalibrated by facilities staff.',
    },
  ];

  for (const c of complaintSpecs) {
    const student = studentByRoll[c.roll].user;
    const exists = await Complaint.exists({ submittedBy: student._id, subject: c.subject });
    if (!exists) {
      await Complaint.create({
        submittedBy: student._id,
        role: 'student',
        category: c.category,
        priority: c.priority,
        subject: c.subject,
        description: c.description,
        status: c.status,
        assignedTo: c.status === 'Pending' ? null : admin._id,
        resolutionNote: c.resolutionNote,
        resolvedAt: c.status === 'Resolved' ? new Date() : null,
        timeline: [
          {
            status: 'Pending',
            note: 'Complaint submitted.',
            updatedBy: student._id,
            updatedAt: daysFromNow(-4),
          },
          ...(c.status !== 'Pending'
            ? [
                {
                  status: c.status,
                  note: c.resolutionNote || `Updated to ${c.status}.`,
                  updatedBy: admin._id,
                  updatedAt: daysFromNow(-1),
                },
              ]
            : []),
        ],
      });
      bump(stats, 'complaints', true);
    } else {
      bump(stats, 'complaints', false);
    }
  }

  if (!silent) {
    console.log('[SEED] Smart Campus seed completed (idempotent).');
    console.table(stats);
  }

  if (disconnect) {
    await disconnectDB();
  }

  return stats;
};

if (require.main === module) {
  runSeed({ disconnect: true, silent: false })
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[SEED_ERROR]', err.message);
      await disconnectDB();
      process.exit(1);
    });
}

module.exports = { runSeed };
