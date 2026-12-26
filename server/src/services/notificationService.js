const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const NotificationOutbox = require('../models/NotificationOutbox');
const Attendance = require('../models/Attendance');
const Course = require('../models/Course');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const { emitToUser } = require('../realtime/socketServer');
const { dispatchPushForNotification } = require('./pushService');
const {
  getAcademicConfig,
  computeCreditedAttended,
} = require('./academicIntelligenceService');

const PREFERENCE_KEY_BY_CATEGORY = {
  attendance: 'attendance',
  academic_alert: 'academic',
  exam: 'academic',
  timetable: 'timetable',
  fee: 'fees',
  notice: 'notices',
  event: 'events',
  complaint: 'complaints',
};

const shouldNotifyUser = async (recipientId, category, essential = false) => {
  if (essential) return true;
  const prefKey = PREFERENCE_KEY_BY_CATEGORY[category];
  if (!prefKey) return true;
  const u = await User.findById(recipientId).select('isActive notificationPreferences').lean();
  if (!u || !u.isActive) return false;
  if (!u.notificationPreferences) return true;
  return u.notificationPreferences[prefKey] !== false;
};

const STATUS_LABEL = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  excused: 'Excused',
};

const formatDateInTimezone = (dateVal, timeZone = 'Asia/Kolkata') => {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(dateVal));
  } catch {
    return new Date(dateVal).toISOString().slice(0, 10);
  }
};

/**
 * Reusable idempotent notification creator + real-time emitter.
 * Never throws on socket delivery failure so database writes stay intact.
 */
const createAndEmitNotification = async ({
  recipient,
  category,
  eventKey,
  severity = 'info',
  priority = 'normal',
  relatedEntity = { model: '', id: null },
  title,
  message,
  link = '/portal',
  metadata = {},
  essential = false,
}) => {
  if (!recipient || !eventKey) return { created: false, notification: null };

  const allowed = await shouldNotifyUser(recipient, category, essential);
  if (!allowed) {
    return { created: false, skippedByPreference: true, notification: null };
  }

  try {
    const notification = await Notification.create({
      recipient,
      category,
      severity,
      priority,
      eventKey,
      relatedEntity,
      title,
      message,
      link,
      metadata,
    });

    const unreadCount = await Notification.countDocuments({
      recipient,
      isRead: false,
    });

    emitToUser(recipient, 'notification:new', {
      notification,
      unreadCount,
    });

    try {
      await dispatchPushForNotification(notification, {
        skipIfForeground: false,
      });
    } catch (pushErr) {
      if (!process.env.NODE_ENV || process.env.NODE_ENV !== 'test') {
        console.warn('[PUSH_DISPATCH_WARN]', pushErr?.message || 'Push dispatch failed');
      }
    }

    return { created: true, notification, unreadCount };
  } catch (err) {
    // 11000 = duplicate eventKey -> idempotent skip
    if (err && err.code === 11000) {
      return { created: false, duplicate: true, notification: null };
    }
    // Durable outbox fallback so transient Notification DB failures are recovered automatically
    try {
      await NotificationOutbox.updateOne(
        { recipient, eventKey },
        {
          $setOnInsert: {
            recipient,
            eventKey,
            payload: {
              recipient,
              category,
              severity,
              priority,
              eventKey,
              relatedEntity,
              title,
              message,
              link,
              metadata,
            },
            status: 'pending',
          },
          $inc: { attempts: 1 },
          $set: { lastError: err?.message || 'Notification persistence error' },
        },
        { upsert: true }
      );
    } catch {
      // Never throw back to business controller
    }
    return { created: false, queuedOutbox: true, notification: null };
  }
};

const dispatchToRecipients = async ({
  recipients,
  category,
  severity = 'info',
  priority = 'normal',
  eventKeyPrefix,
  relatedEntity = { model: '', id: null },
  title,
  message,
  link = '/portal',
  metadata = {},
  essential = false,
}) => {
  const uniqueIds = [...new Set((recipients || []).filter(Boolean).map((id) => String(id)))];
  if (uniqueIds.length === 0) return [];
  return Promise.all(
    uniqueIds.map((rid) =>
      createAndEmitNotification({
        recipient: rid,
        category,
        severity,
        priority,
        eventKey: `${eventKeyPrefix}:${rid}`,
        relatedEntity,
        title,
        message,
        link,
        metadata,
        essential,
      })
    )
  );
};

const findEligibleStudentsForCourse = async ({ courseDoc, departmentId, semester, section }) => {
  const dept = departmentId || courseDoc?.department;
  const sem = semester || courseDoc?.semester;
  const orConditions = [];
  if (courseDoc?._id) {
    orConditions.push({ courses: courseDoc._id });
  }
  if (dept && sem) {
    const classCond = { department: dept, semester: sem };
    if (section && String(section).toUpperCase() !== 'ALL') {
      classCond.section = String(section).toUpperCase().trim();
    }
    orConditions.push(classCond);
  }
  if (orConditions.length === 0) return [];
  const profiles = await StudentProfile.find({ $or: orConditions }).select('user').lean();
  return profiles.map((p) => p.user);
};

/**
 * Replays any pending outbox notifications for a recipient into Notification
 * and emits them via Socket.IO.
 */
const reconcilePendingOutbox = async (recipientId) => {
  if (!recipientId) return 0;
  const pending = await NotificationOutbox.find({
    recipient: recipientId,
    status: 'pending',
  })
    .sort({ createdAt: 1 })
    .limit(20);

  if (pending.length === 0) return 0;

  let recovered = 0;
  for (const item of pending) {
    try {
      const doc = await Notification.create(item.payload);
      await NotificationOutbox.updateOne(
        { _id: item._id },
        { $set: { status: 'dispatched', lastError: '' } }
      );
      const unreadCount = await Notification.countDocuments({
        recipient: recipientId,
        isRead: false,
      });
      emitToUser(recipientId, 'notification:new', { notification: doc, unreadCount });
      try {
        await dispatchPushForNotification(doc, { skipIfForeground: false });
      } catch (pushErr) {
        if (!process.env.NODE_ENV || process.env.NODE_ENV !== 'test') {
          console.warn('[PUSH_OUTBOX_WARN]', pushErr?.message || 'Push outbox dispatch failed');
        }
      }
      recovered += 1;
    } catch (err) {
      if (err && err.code === 11000) {
        await NotificationOutbox.updateOne(
          { _id: item._id },
          { $set: { status: 'dispatched', lastError: '' } }
        );
      } else {
        await NotificationOutbox.updateOne(
          { _id: item._id },
          { $inc: { attempts: 1 }, $set: { lastError: err?.message || 'Retry failed' } }
        );
      }
    }
  }
  return recovered;
};

/**
 * Evaluates threshold crossings & recovery milestones with cooldown suppression.
 */
const evaluateAttendanceWarningsForStudent = async ({
  studentId,
  courseId,
  courseDoc,
  previousOverallPct = null,
}) => {
  try {
    const config = await getAcademicConfig();
    const sid = new mongoose.Types.ObjectId(studentId);
    const rows = await Attendance.find({ student: sid }).select('status course');
    if (rows.length < 3) return;

    const counts = rows.reduce(
      (acc, r) => {
        acc.total += 1;
        acc[r.status] = (acc[r.status] || 0) + 1;
        return acc;
      },
      { total: 0, present: 0, absent: 0, late: 0, excused: 0 }
    );

    const attended = computeCreditedAttended(counts, config);
    const currentPct = Math.round((attended / counts.total) * 10000) / 100;
    const minPct = config.minimumAttendancePercent;
    const cooldownMs = (config.warningCooldownHours || 24) * 60 * 60 * 1000;
    const bucket = Math.floor(Date.now() / cooldownMs);

    if (currentPct < minPct) {
      // Avoid spamming after every single class while below threshold
      const crossedBelow =
        previousOverallPct !== null && previousOverallPct >= minPct;
      const recentWarning = await Notification.findOne({
        recipient: sid,
        category: 'academic_alert',
        'metadata.alertType': 'below_minimum',
        createdAt: { $gte: new Date(Date.now() - cooldownMs) },
      });

      if (crossedBelow || !recentWarning) {
        const courseLabel = courseDoc ? `${courseDoc.code} ${courseDoc.name}` : 'your courses';
        await createAndEmitNotification({
          recipient: sid,
          category: 'academic_alert',
          severity: 'warning',
          eventKey: `alert:below-min:${sid}:${minPct}:${crossedBelow ? Date.now() : bucket}`,
          relatedEntity: { model: 'Course', id: courseId || null },
          title: `Attendance Warning: Below ${minPct}%`,
          message: `Your overall attendance is now ${currentPct}% (${attended}/${counts.total} classes) after recent ${courseLabel} updates, below the ${minPct}% minimum requirement.`,
          link: '/portal/attendance',
          metadata: {
            alertType: 'below_minimum',
            currentPct,
            minimumAttendancePercent: minPct,
          },
        });
      }
    } else if (previousOverallPct !== null && previousOverallPct < minPct && currentPct >= minPct) {
      await createAndEmitNotification({
        recipient: sid,
        category: 'academic_alert',
        severity: 'info',
        eventKey: `alert:recovered:${sid}:${minPct}:${bucket}`,
        relatedEntity: { model: 'Course', id: courseId || null },
        title: `Recovery Target Reached (${minPct}%)`,
        message: `Great work! Your overall attendance has recovered to ${currentPct}% (${attended}/${counts.total} classes), meeting the ${minPct}% requirement.`,
        link: '/portal/attendance',
        metadata: {
          alertType: 'target_reached',
          currentPct,
          minimumAttendancePercent: minPct,
        },
      });
    }
  } catch {
    // Non-fatal: attendance write remains committed even if warning evaluation fails
  }
};

/**
 * Emits attendance notification for mark, bulk, correction, or deletion.
 */
const notifyAttendanceChange = async ({
  action,
  record,
  previousStatus = null,
  courseDoc = null,
  markedByUser = null,
  previousOverallPct = null,
}) => {
  try {
    const config = await getAcademicConfig();
    const course = courseDoc || (await Course.findById(record.course).select('code name'));
    const courseCode = course?.code || 'COURSE';
    const courseName = course?.name || 'Course';
    const facultyName = markedByUser?.name || 'Faculty';
    const dateIso = new Date(record.date).toISOString().slice(0, 10);
    const formattedDate = formatDateInTimezone(record.date, config.institutionTimezone);
    const statusLabel = STATUS_LABEL[record.status] || record.status;

    let title;
    let message;
    let severity = record.status;
    let eventKey;

    if (action === 'correction') {
      if (previousStatus === record.status) return null; // Unchanged status -> no notification
      const prevLabel = STATUS_LABEL[previousStatus] || previousStatus;
      title = `Attendance Corrected: ${courseCode}`;
      message = `Attendance corrected: Your ${courseCode} (${courseName}) attendance for ${formattedDate} has been updated from ${prevLabel} to ${statusLabel} by ${facultyName}.`;
      severity = 'info';
      eventKey = `att:corr:${record._id}:${previousStatus}->${record.status}:${new Date(
        record.updatedAt || Date.now()
      ).getTime()}`;
    } else if (action === 'delete') {
      title = `Attendance Record Removed: ${courseCode}`;
      message = `Attendance record cancelled/removed for ${courseCode} (${courseName}) on ${formattedDate} by ${facultyName}.`;
      severity = 'warning';
      eventKey = `att:del:${record._id}:${Date.now()}`;
    } else {
      title = `Attendance Marked: ${statusLabel} — ${courseCode}`;
      message = `Attendance marked: ${statusLabel} — ${courseCode} ${courseName}. Your attendance for ${formattedDate} has been recorded by ${facultyName}.`;
      severity = record.status;
      eventKey = `att:mark:${record._id || `${record.course}:${record.student}:${dateIso}:${record.status}`}`;
    }

    const res = await createAndEmitNotification({
      recipient: record.student,
      category: 'attendance',
      severity,
      eventKey,
      relatedEntity: { model: 'Attendance', id: record._id || null },
      title,
      message,
      link: '/portal/attendance',
      metadata: {
        action,
        courseId: record.course,
        courseCode,
        courseName,
        dateIso,
        formattedDate,
        status: record.status,
        previousStatus,
        facultyName,
        timezone: config.institutionTimezone,
      },
    });

    await evaluateAttendanceWarningsForStudent({
      studentId: record.student,
      courseId: record.course,
      courseDoc: course,
      previousOverallPct,
    });

    return res;
  } catch {
    // Non-fatal: saved attendance updates must not fail if notification delivery errors
    return null;
  }
};

module.exports = {
  createAndEmitNotification,
  dispatchToRecipients,
  findEligibleStudentsForCourse,
  reconcilePendingOutbox,
  notifyAttendanceChange,
  evaluateAttendanceWarningsForStudent,
  formatDateInTimezone,
};
