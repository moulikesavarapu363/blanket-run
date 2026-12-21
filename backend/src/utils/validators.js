export const VALID_ROLES = ['Admin', 'Donation Centre', 'Shelter', 'Volunteer'];
export const PUBLIC_REGISTER_ROLES = ['Volunteer'];
export const VALID_PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
export const DELIVERY_FLOW = ['PENDING', 'CLAIMED', 'PICKED UP', 'IN TRANSIT', 'DELIVERED'];

export function createHttpError(statusCode, message, details = null) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (details) err.details = details;
  return err;
}

export function requireNonEmptyString(val, fieldName) {
  if (typeof val !== 'string' || !val.trim()) {
    throw createHttpError(400, `${fieldName} is required and must be a non-empty string`);
  }
  return val.trim();
}

export function requireNonNegativeInt(val, fieldName) {
  const num = Number(val);
  if (!Number.isInteger(num) || num < 0) {
    throw createHttpError(400, `${fieldName} must be a non-negative whole number`);
  }
  return num;
}

export function requirePositiveInt(val, fieldName) {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) {
    throw createHttpError(400, `${fieldName} must be a positive whole number`);
  }
  return num;
}

export function validateEmail(email) {
  const normalized = requireNonEmptyString(email, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw createHttpError(400, 'Please enter a valid email address');
  }
  return normalized;
}
