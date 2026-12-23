const crypto = require('crypto');
const User = require('../models/User');
const Department = require('../models/Department');
const StudentProfile = require('../models/StudentProfile');
const FacultyProfile = require('../models/FacultyProfile');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  REFRESH_COOKIE_NAME,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  safeCompareHash,
  getRefreshCookieOptions,
  getClearRefreshCookieOptions,
} = require('../utils/jwt');

const generateStudentCode = (prefix, year) => {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${token}`;
};

const loadUserProfile = async (user) => {
  if (user.role === 'student') {
    return StudentProfile.findOne({ user: user._id }).populate('department', 'name code building');
  }
  if (user.role === 'faculty') {
    return FacultyProfile.findOne({ user: user._id }).populate('department', 'name code building');
  }
  return null;
};

const issueSession = async (res, user) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(refreshToken);
  user.lastLogin = new Date();
  await user.save({ validateModifiedOnly: true });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return { accessToken, refreshToken };
};

/**
 * POST /api/v1/auth/register
 * Public registration is strictly STUDENT-only.
 */
const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    rollNumber,
    enrollmentNo,
    department,
    semester,
    section,
    batchYear,
    phone,
  } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw ApiError.conflict('An account with this email address already exists.');
  }

  if (department) {
    const deptExists = await Department.exists({ _id: department, isActive: true });
    if (!deptExists) {
      throw ApiError.badRequest('Selected department does not exist or is inactive.');
    }
  }

  const year = batchYear || new Date().getFullYear();
  const resolvedRoll = (rollNumber || generateStudentCode('SC', year)).toUpperCase();
  const resolvedEnrollment = (enrollmentNo || generateStudentCode('ENR', year)).toUpperCase();

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    role: 'student', // Hardcoded: public registration cannot create Admin or Faculty
    isActive: true,
  });

  let profile;
  try {
    profile = await StudentProfile.create({
      user: user._id,
      rollNumber: resolvedRoll,
      enrollmentNo: resolvedEnrollment,
      department: department || null,
      semester: semester || 1,
      section: section ? section.toUpperCase() : 'A',
      batchYear: year,
      phone: phone || '',
    });
  } catch (err) {
    // Roll back orphan user if profile creation fails (e.g., duplicate rollNumber)
    await User.findByIdAndDelete(user._id);
    throw err;
  }

  const { accessToken, refreshToken } = await issueSession(res, user);
  const populatedProfile = await profile.populate('department', 'name code building');

  return res.status(201).json({
    success: true,
    message: 'Student account registered successfully.',
    data: {
      user: user.toJSON(),
      profile: populatedProfile,
      accessToken,
      refreshToken,
    },
  });
});

/**
 * POST /api/v1/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash +refreshTokenHash');
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password.');
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw ApiError.unauthorized('Invalid email or password.');
  }

  if (!user.isActive) {
    throw ApiError.forbidden('Your account has been suspended. Please contact an administrator.');
  }

  const { accessToken, refreshToken } = await issueSession(res, user);
  const profile = await loadUserProfile(user);

  return res.status(200).json({
    success: true,
    message: 'Login successful.',
    data: {
      user: user.toJSON(),
      profile,
      accessToken,
      refreshToken,
    },
  });
});

/**
 * POST /api/v1/auth/refresh
 */
const refresh = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (!incomingToken) {
    throw ApiError.unauthorized('Refresh token missing.');
  }

  let payload;
  try {
    payload = verifyRefreshToken(incomingToken);
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    throw ApiError.unauthorized('Invalid or expired refresh token. Please sign in again.');
  }

  if (payload.type !== 'refresh' || !payload.sub) {
    throw ApiError.unauthorized('Invalid refresh token payload.');
  }

  const user = await User.findById(payload.sub).select('+refreshTokenHash');
  if (!user || !user.isActive) {
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    throw ApiError.unauthorized('User session is no longer valid.');
  }

  const incomingHash = hashToken(incomingToken);
  if (!safeCompareHash(user.refreshTokenHash, incomingHash)) {
    // Possible refresh token reuse — revoke stored session
    user.refreshTokenHash = null;
    await user.save({ validateModifiedOnly: true });
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    throw ApiError.unauthorized('Refresh token has been revoked. Please sign in again.');
  }

  // Rotate refresh token on every refresh
  const { accessToken, refreshToken } = await issueSession(res, user);

  return res.status(200).json({
    success: true,
    message: 'Token refreshed successfully.',
    data: {
      accessToken,
      refreshToken,
    },
  });
});

/**
 * POST /api/v1/auth/logout
 */
const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

  if (req.user) {
    await User.findByIdAndUpdate(req.user._id, { refreshTokenHash: null });
  } else if (incomingToken) {
    try {
      const payload = verifyRefreshToken(incomingToken);
      if (payload?.sub) {
        await User.findByIdAndUpdate(payload.sub, { refreshTokenHash: null });
      }
    } catch (_err) {
      // Clear cookie even if token is already expired/invalid
    }
  }

  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

/**
 * GET /api/v1/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  const profile = await loadUserProfile(req.user);

  return res.status(200).json({
    success: true,
    data: {
      user: req.user.toJSON(),
      profile,
    },
  });
});

/**
 * PATCH /api/v1/auth/me
 */
const updateMe = asyncHandler(async (req, res) => {
  const {
    name,
    avatarUrl,
    phone,
    address,
    guardianName,
    guardianPhone,
    specialization,
    officeRoom,
  } = req.body;

  const userUpdates = {};
  if (name !== undefined) userUpdates.name = name;
  if (avatarUrl !== undefined) userUpdates.avatarUrl = avatarUrl;

  const updatedUser =
    Object.keys(userUpdates).length > 0
      ? await User.findByIdAndUpdate(req.user._id, userUpdates, {
          new: true,
          runValidators: true,
        })
      : req.user;

  let profile = null;
  if (req.user.role === 'student') {
    const studentUpdates = {};
    if (phone !== undefined) studentUpdates.phone = phone;
    if (address !== undefined) studentUpdates.address = address;
    if (guardianName !== undefined) studentUpdates.guardianName = guardianName;
    if (guardianPhone !== undefined) studentUpdates.guardianPhone = guardianPhone;

    profile = await StudentProfile.findOneAndUpdate({ user: req.user._id }, studentUpdates, {
      new: true,
      runValidators: true,
    }).populate('department', 'name code building');
  } else if (req.user.role === 'faculty') {
    const facultyUpdates = {};
    if (phone !== undefined) facultyUpdates.phone = phone;
    if (specialization !== undefined) facultyUpdates.specialization = specialization;
    if (officeRoom !== undefined) facultyUpdates.officeRoom = officeRoom;

    profile = await FacultyProfile.findOneAndUpdate({ user: req.user._id }, facultyUpdates, {
      new: true,
      runValidators: true,
    }).populate('department', 'name code building');
  }

  return res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    data: {
      user: updatedUser.toJSON(),
      profile,
    },
  });
});

/**
 * PATCH /api/v1/auth/change-password
 */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+passwordHash +refreshTokenHash');
  if (!user) {
    throw ApiError.notFound('User account not found.');
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw ApiError.unauthorized('Current password is incorrect.');
  }

  user.passwordHash = newPassword;
  // Issue fresh session tokens and invalidate prior refresh token
  const { accessToken, refreshToken } = await issueSession(res, user);

  return res.status(200).json({
    success: true,
    message: 'Password changed successfully.',
    data: {
      accessToken,
      refreshToken,
    },
  });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  updateMe,
  changePassword,
};
