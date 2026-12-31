import { ApiError } from '../utils/ApiError.js';

export const validate = (schemas = {}) => (req, _res, next) => {
  const details = {};

  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key]);
    if (!result.success) {
      details[key] = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
    } else {
      req[key] = result.data;
    }
  }

  if (Object.keys(details).length > 0) {
    return next(
      ApiError.badRequest('Request validation failed', details, 'VALIDATION_ERROR')
    );
  }

  return next();
};
