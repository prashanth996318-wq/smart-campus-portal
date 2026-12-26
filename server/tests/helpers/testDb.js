const { env } = require('../../src/config/env');

const extractDbName = (uri) => {
  try {
    const parsed = new URL(uri);
    return parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } catch {
    return '';
  }
};

/**
 * Enforces that live MongoDB integration tests run ONLY against an explicit
 * isolated test database (MONGODB_TEST_URI), never against production MONGODB_URI.
 */
const getIsolatedTestMongoUri = () => {
  const testUri = (process.env.MONGODB_TEST_URI || '').trim();
  if (!testUri) {
    throw new Error(
      'MONGODB_TEST_URI is required when TEST_LIVE_ATLAS=1. Refusing to run destructive test fixtures against production MONGODB_URI.'
    );
  }

  const prodUri = (process.env.MONGODB_URI || env.mongodbUri || '').trim();
  const testDbName = extractDbName(testUri).toLowerCase();
  const prodDbName = extractDbName(prodUri).toLowerCase();

  if (!testDbName) {
    throw new Error('MONGODB_TEST_URI must include an explicit test database name.');
  }
  if (prodUri && testUri === prodUri) {
    throw new Error('MONGODB_TEST_URI must not match production MONGODB_URI.');
  }
  if (testDbName === 'smart-campus' || (prodDbName && testDbName === prodDbName)) {
    throw new Error(
      `Refusing to run live tests against production database "${testDbName}". Use a dedicated test database such as "smart-campus-test".`
    );
  }

  return testUri;
};

module.exports = { getIsolatedTestMongoUri, extractDbName };
