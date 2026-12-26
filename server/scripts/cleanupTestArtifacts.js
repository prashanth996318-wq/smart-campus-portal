/**
 * Dry-run & gated cleanup script for confirmed synthetic test artifacts in MongoDB.
 * Default mode is DRY-RUN (read-only). Never deletes unless explicitly invoked with:
 *   node scripts/cleanupTestArtifacts.js --execute --confirm=YES_CLEAN_TEST_ARTIFACTS
 */
const mongoose = require('mongoose');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');

const args = process.argv.slice(2);
const isExecute = args.includes('--execute') && args.includes('--confirm=YES_CLEAN_TEST_ARTIFACTS');

const TEST_DEPT_PATTERN = /^(Dept (One|Two) p2tMY1F53LQ|P15B Dept \d+)$/;
const TEST_USER_EMAIL_PATTERN = /^qa\.15b\.(stub|stuc)\.\d+@smartcampus\.edu$/i;

async function run() {
  await connectDB(env.mongodbUri);
  const db = mongoose.connection.db;

  const suspectDepts = await db
    .collection('departments')
    .find({ name: TEST_DEPT_PATTERN })
    .project({ _id: 1, name: 1, code: 1 })
    .toArray();

  const suspectUsers = await db
    .collection('users')
    .find({ email: TEST_USER_EMAIL_PATTERN })
    .project({ _id: 1, name: 1, email: 1, role: 1 })
    .toArray();

  const deptIds = suspectDepts.map((d) => d._id);
  const userIds = suspectUsers.map((u) => u._id);

  const [coursesCount, studentProfilesCount, attendanceCount, notificationsCount] = await Promise.all([
    deptIds.length ? db.collection('courses').countDocuments({ department: { $in: deptIds } }) : 0,
    userIds.length ? db.collection('studentprofiles').countDocuments({ user: { $in: userIds } }) : 0,
    userIds.length ? db.collection('attendances').countDocuments({ student: { $in: userIds } }) : 0,
    userIds.length ? db.collection('notifications').countDocuments({ recipient: { $in: userIds } }) : 0,
  ]);

  console.log(
    JSON.stringify(
      {
        mode: isExecute ? 'EXECUTE' : 'DRY_RUN',
        suspectDepts,
        suspectUsers,
        dependentCounts: {
          courses: coursesCount,
          studentprofiles: studentProfilesCount,
          attendances: attendanceCount,
          notifications: notificationsCount,
        },
      },
      null,
      2
    )
  );

  if (isExecute) {
    if (userIds.length) {
      await Promise.all([
        db.collection('notifications').deleteMany({ recipient: { $in: userIds } }),
        db.collection('attendances').deleteMany({ student: { $in: userIds } }),
        db.collection('studentprofiles').deleteMany({ user: { $in: userIds } }),
        db.collection('users').deleteMany({ _id: { $in: userIds } }),
      ]);
    }
    if (deptIds.length) {
      await Promise.all([
        db.collection('courses').deleteMany({ department: { $in: deptIds } }),
        db.collection('departments').deleteMany({ _id: { $in: deptIds } }),
      ]);
    }
    console.log('Cleanup executed.');
  } else {
    console.log('Dry-run complete. No records were modified or deleted.');
  }

  await disconnectDB();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
