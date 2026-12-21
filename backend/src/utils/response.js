import { env } from '../config/env.js';

export function buildCorsHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Idempotency-Key',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS'
  };
  if (env.corsOrigin) {
    headers['Access-Control-Allow-Origin'] = env.corsOrigin;
  }
  return headers;
}

export function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: buildCorsHeaders(),
    body: JSON.stringify(body)
  };
}

export function ok(data, statusCode = 200) {
  return jsonResponse(statusCode, { success: true, ...data });
}

export function fail(statusCode, message, details = null) {
  const payload = { success: false, error: message };
  if (details) payload.details = details;
  return jsonResponse(statusCode, payload);
}

export function parseBody(event) {
  if (!event || !event.body) return {};
  if (typeof event.body === 'object') return event.body;
  try {
    return JSON.parse(event.body);
  } catch {
    const err = new Error('Invalid JSON request body');
    err.statusCode = 400;
    throw err;
  }
}
