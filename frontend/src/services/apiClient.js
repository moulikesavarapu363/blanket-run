const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
const TOKEN_KEY = 'blanket_run_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, body = null, extraHeaders = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...extraHeaders
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError(
      0,
      `Cannot connect to Blanket Run API at ${API_BASE_URL}. Ensure the backend server (or API Gateway endpoint) is running.`
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    throw new ApiError(
      response.status,
      data.error || `Request failed with status ${response.status}`,
      data.details || null
    );
  }

  return data;
}

export const api = {
  baseUrl: API_BASE_URL,
  health: () => request('GET', '/health'),
  getPublicStats: () => request('GET', '/stats/public'),

  // Auth
  login: (payload) => request('POST', '/auth/login', payload),
  register: (payload) => request('POST', '/auth/register', payload),
  me: () => request('GET', '/auth/me'),

  // Dashboard & Admin User Management
  getAdminDashboard: () => request('GET', '/dashboard/admin'),
  getAdminUsers: () => request('GET', '/admin/users'),
  updateAdminUser: (userId, payload) =>
    request('PATCH', `/admin/users/${encodeURIComponent(userId)}`, payload),

  // Collection Points & Inventory
  getCollectionPoints: () => request('GET', '/collection-points'),
  createCollectionPoint: (payload) => request('POST', '/collection-points', payload),
  updateCollectionPointStock: (id, payload) =>
    request('POST', `/collection-points/${encodeURIComponent(id)}/stock`, payload),
  getInventoryHistory: (collectionPointId = '') =>
    request(
      'GET',
      collectionPointId
        ? `/inventory/history?collectionPointId=${encodeURIComponent(collectionPointId)}`
        : '/inventory/history'
    ),

  // Shelters & Requirements
  getShelters: () => request('GET', '/shelters'),
  createShelter: (payload) => request('POST', '/shelters', payload),
  getShelterRequests: () => request('GET', '/shelter-requests'),
  createShelterRequest: (payload) => request('POST', '/shelter-requests', payload),
  updateShelterRequest: (requestId, payload) =>
    request('PATCH', `/shelter-requests/${encodeURIComponent(requestId)}`, payload),

  // Volunteer Opportunities & Atomic Claims
  getVolunteerOpportunities: () => request('GET', '/volunteer/opportunities'),
  getClaims: (mine = false) => request('GET', mine ? '/claims?mine=true' : '/claims'),
  claimBundle: (payload, idempotencyKey = '') =>
    request(
      'POST',
      '/claims',
      payload,
      idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {}
    ),

  // Deliveries
  getDeliveries: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.mine) qs.set('mine', 'true');
    if (params.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/deliveries${suffix}`);
  },
  updateDeliveryStatus: (deliveryId, payload) =>
    request('PATCH', `/deliveries/${encodeURIComponent(deliveryId)}/status`, payload),

  // Notifications
  getNotifications: () => request('GET', '/notifications'),
  markNotificationRead: (scope, id) =>
    request('PATCH', `/notifications/${encodeURIComponent(scope)}/${encodeURIComponent(id)}/read`),
  markAllNotificationsRead: () => request('POST', '/notifications/read-all')
};
