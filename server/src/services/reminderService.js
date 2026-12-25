const Exam = require('../models/Exam');
const FeeRecord = require('../models/FeeRecord');
const Event = require('../models/Event');
const StudentProfile = require('../models/StudentProfile');
const { getAcademicConfig } = require('./academicIntelligenceService');
const { createAndEmitNotification, formatDateInTimezone } = require('./notificationService');

const getDateBucketInTz = (timeZone = 'Asia/Kolkata') => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

/**
 * Idempotent, timezone-aware reminder catch-up for a specific authenticated user.
 * Safe across Render free-tier sleep and restarts because eventKey uniqueness
 * prevents duplicate reminders on repeated syncs.
 */
const runReminderCatchUpForUser = async (user) => {
  if (!user || !user._id) return { created: 0 };

  const cfg = await getAcademicConfig();
  const tz = cfg.institutionTimezone || 'Asia/Kolkata';
  const dateKey = getDateBucketInTz(tz);
  const now = new Date();
  const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const in72h = new Date(now.getTime() + 72 * 60 * 60 * 1000);

  let created = 0;

  try {
    if (user.role === 'student') {
      const profile = await StudentProfile.findOne({ user: user._id }).lean();
      if (profile) {
        const scopeOr = [];
        if (profile.courses?.length) scopeOr.push({ course: { $in: profile.courses } });
        if (profile.department) {
          scopeOr.push({
            department: profile.department,
            semester: profile.semester,
            section: { $in: ['ALL', profile.section] },
          });
        }

        if (scopeOr.length > 0) {
          const upcomingExams = await Exam.find({
            status: 'scheduled',
            date: { $gte: now, $lte: in48h },
            $or: scopeOr,
          })
            .populate('course', 'code name')
            .limit(10);

          for (const ex of upcomingExams) {
            const res = await createAndEmitNotification({
              recipient: user._id,
              category: 'exam',
              severity: 'warning',
              priority: 'high',
              eventKey: `rem:exam:${ex._id}:${user._id}:${dateKey}`,
              relatedEntity: { model: 'Exam', id: ex._id },
              title: `Upcoming Exam Reminder: ${ex.course?.code || ''} ${ex.title}`,
              message: `Reminder: ${ex.title} (${ex.course?.code || 'Course'}) is scheduled on ${formatDateInTimezone(
                ex.date,
                tz
              )} at ${ex.startTime}.`,
              link: '/portal/exams',
            });
            if (res?.created) created += 1;
          }
        }
      }

      const dueFees = await FeeRecord.find({
        student: user._id,
        status: { $in: ['pending', 'partial', 'overdue'] },
        remainingBalance: { $gt: 0 },
        dueDate: { $lte: in72h },
      }).limit(10);

      for (const fee of dueFees) {
        const isOverdue = fee.status === 'overdue' || new Date(fee.dueDate) < now;
        const res = await createAndEmitNotification({
          recipient: user._id,
          category: 'fee',
          severity: 'warning',
          priority: isOverdue ? 'urgent' : 'high',
          eventKey: `rem:fee:${fee._id}:${user._id}:${dateKey}`,
          relatedEntity: { model: 'FeeRecord', id: fee._id },
          title: isOverdue ? `Overdue Fee Reminder: ${fee.title}` : `Fee Due Soon: ${fee.title}`,
          message: `Outstanding balance of ₹${fee.remainingBalance.toLocaleString()} for ${
            fee.title
          } (Due: ${formatDateInTimezone(fee.dueDate, tz)}).`,
          link: '/portal/fees',
        });
        if (res?.created) created += 1;
      }
    }

    const upcomingEvents = await Event.find({
      status: 'published',
      registeredUsers: user._id,
      date: { $gte: now, $lte: in48h },
    }).limit(10);

    for (const ev of upcomingEvents) {
      const res = await createAndEmitNotification({
        recipient: user._id,
        category: 'event',
        severity: 'info',
        priority: 'normal',
        eventKey: `rem:event:${ev._id}:${user._id}:${dateKey}`,
        relatedEntity: { model: 'Event', id: ev._id },
        title: `Upcoming Event Reminder: ${ev.title}`,
        message: `You are registered for ${ev.title} on ${formatDateInTimezone(
          ev.date,
          tz
        )} at ${ev.location}.`,
        link: '/portal/events',
      });
      if (res?.created) created += 1;
    }
  } catch {
    // Non-fatal reminder catch-up
  }

  return { created };
};

module.exports = { runReminderCatchUpForUser, getDateBucketInTz };
