/**
 * Exact-ID allowlisted dry-run & gated cleanup script for confirmed synthetic test artifacts.
 * Default mode is DRY-RUN (read-only). Never deletes unless explicitly invoked with:
 *   node scripts/cleanupTestArtifacts.js --execute --confirm=YES_CLEAN_TEST_ARTIFACTS
 */
const mongoose = require('mongoose');
const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');

const args = process.argv.slice(2);
const isExecute = args.includes('--execute') && args.includes('--confirm=YES_CLEAN_TEST_ARTIFACTS');

const ALLOWLIST_DEPT_IDS = [
  '6b2cf3cd042bb90647a0b701', // Dept One p2tMY1F53LQ
  '6b2cf3cd042bb90647a0b707', // Dept Two p2tMY1F53LQ
  '6b2cf5b6c4856d7fa66bdbfd', // P15B Dept 1798108597179
  '6b2cf5d296554b073ef38983', // P15B Dept 1798108626020
];

const ALLOWLIST_USER_IDS = [
  '6b2cf5b6c4856d7fa66bdbea', // qa.15b.stub.1798108597179@smartcampus.edu
  '6b2cf5d296554b073ef38979', // qa.15b.stub.1798108626020@smartcampus.edu
  '6b2cf5b6c4856d7fa66bdbeb', // qa.15b.stuc.1798108597179@smartcampus.edu
  '6b2cf5d296554b073ef3897a', // qa.15b.stuc.1798108626020@smartcampus.edu
];

const ALLOWLIST_COURSE_IDS = [
  '6b2cf5b6c4856d7fa66bdc00', // QC7179
  '6b2cf5d396554b073ef38989', // QC6020
];

async function run() {
  await connectDB(env.mongodbUri);
  const db = mongoose.connection.db;

  const deptObjIds = ALLOWLIST_DEPT_IDS.map((id) => new mongoose.Types.ObjectId(id));
  const userObjIds = ALLOWLIST_USER_IDS.map((id) => new mongoose.Types.ObjectId(id));
  const courseObjIds = ALLOWLIST_COURSE_IDS.map((id) => new mongoose.Types.ObjectId(id));

  const [depts, users, courses, facultyRefs] = await Promise.all([
    db.collection('departments').find({ _id: { $in: deptObjIds } }).project({ _id: 1, name: 1, code: 1 }).toArray(),
    db.collection('users').find({ _id: { $in: userObjIds } }).project({ _id: 1, name: 1, email: 1, role: 1 }).toArray(),
    db.collection('courses').find({ _id: { $in: courseObjIds } }).project({ _id: 1, code: 1, name: 1 }).toArray(),
    db.collection('facultyprofiles').find({ department: { $in: deptObjIds } }).project({ _id: 1, user: 1, employeeId: 1, department: 1 }).toArray(),
  ]);

  console.log(
    JSON.stringify(
      {
        mode: isExecute ? 'EXECUTE' : 'DRY_RUN',
        allowlistedDepartments: depts,
        allowlistedUsers: users,
        allowlistedCourses: courses,
        referencingFacultyProfiles: facultyRefs,
      },
      null,
      2
    )
  );

  if (isExecute) {
    if (facultyRefs.length > 0) {
      await db.collection('facultyprofiles').updateMany(
        { department: { $in: deptObjIds } },
        { $set: { department: null } }
      );
    }
    await Promise.all([
      db.collection('courses').deleteMany({ _id: { $in: courseObjIds } }),
      db.collection('users').deleteMany({ _id: { $in: userObjIds } }),
      db.collection('departments').deleteMany({ _id: { $in: deptObjIds } }),
    ]);
    console.log('Exact-ID allowlisted cleanup executed.');
  } else {
    console.log('Dry-run complete. No records were modified or deleted.');
  }

  await disconnectDB();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
