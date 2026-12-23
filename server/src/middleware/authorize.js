const ApiError = require('../utils/ApiError');

/**
 * Restrict route access to one or more roles.
 */
const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required.'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      ApiError.forbidden(
        `Role '${req.user.role}' is not authorized to access this resource.`
      )
    );
  }
  return next();
};

/**
 * Allow privileged roles OR verify that the authenticated user owns the target resource.
 * @param {object} options
 * @param {string[]} options.roles Roles that bypass ownership check (defaults to ['admin'])
 * @param {(req: import('express').Request) => Promise<string|null|undefined>|string|null|undefined} options.getOwnerId
 * @param {string} [options.message]
 */
const authorizeOwnerOrRoles = ({
  roles = ['admin'],
  getOwnerId,
  message = 'You do not have permission to access another user\'s resource.',
}) => async (req, _res, next) => {
  try {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required.'));
    }
    if (roles.includes(req.user.role)) {
      return next();
    }
    if (typeof getOwnerId !== 'function') {
      return next(ApiError.internal('Ownership resolver is not configured.'));
    }
    const ownerId = await getOwnerId(req);
    if (!ownerId) {
      return next(ApiError.notFound('Resource not found.'));
    }
    if (String(ownerId) !== String(req.user._id)) {
      return next(ApiError.forbidden(message));
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

/**
 * Shorthand ownership guard when a route param holds a User ID.
 */
const authorizeSelfOrRoles = (paramName = 'id', ...roles) => {
  const bypassRoles = roles.length > 0 ? roles : ['admin'];
  return authorizeOwnerOrRoles({
    roles: bypassRoles,
    getOwnerId: (req) => req.params[paramName],
  });
};

module.exports = { authorize, authorizeOwnerOrRoles, authorizeSelfOrRoles };
