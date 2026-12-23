const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (query = {}, options = {}) => {
  const maxLimit = options.maxLimit || 100;
  const defaultLimit = options.defaultLimit || 10;
  const allowedSortFields = options.allowedSortFields || ['createdAt', 'updatedAt'];
  const defaultSort = options.defaultSort || '-createdAt';

  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const rawLimit = Number.parseInt(query.limit, 10) || defaultLimit;
  const limit = Math.min(Math.max(rawLimit, 1), maxLimit);
  const skip = (page - 1) * limit;

  let sort = defaultSort;
  if (typeof query.sort === 'string' && query.sort.trim()) {
    const requested = query.sort.trim();
    const field = requested.startsWith('-') ? requested.slice(1) : requested;
    if (allowedSortFields.includes(field)) {
      sort = requested;
    }
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';

  return {
    page,
    limit,
    skip,
    sort,
    search,
    searchRegex: search ? new RegExp(escapeRegex(search), 'i') : null,
  };
};

const buildPaginationMeta = ({ page, limit, total }) => {
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
};

const sendPaginatedResponse = (res, { data, page, limit, total, message }) =>
  res.status(200).json({
    success: true,
    ...(message ? { message } : {}),
    data,
    pagination: buildPaginationMeta({ page, limit, total }),
  });

module.exports = {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
  sendPaginatedResponse,
};
