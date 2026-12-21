import { ok, fail, parseBody, buildCorsHeaders } from '../utils/response.js';
import { authenticateRequest, requireRoles } from '../utils/authMiddleware.js';
import {
  registerUser,
  loginUser,
  getCurrentUserProfile,
  listUsers,
  adminUpdateUser
} from '../services/authService.js';
import {
  listCollectionPoints,
  listInventoryHistory,
  createCollectionPoint,
  updateCollectionPointStock
} from '../services/collectionPointService.js';
import {
  listShelters,
  listShelterRequests,
  createShelter,
  createShelterRequest,
  updateShelterRequestRequirements
} from '../services/shelterService.js';
import {
  listClaims,
  getDeliveryOpportunities,
  claimDonationBundle
} from '../services/inventoryService.js';
import { listDeliveries, updateDeliveryStatus } from '../services/deliveryService.js';
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from '../services/notificationService.js';
import { getPublicStats, getAdminDashboard } from '../services/dashboardService.js';
import { env } from '../config/env.js';

function normalizePath(event) {
  let rawPath = event.path || event.rawPath || '/';
  // Strip API Gateway stage prefix if present
  const stage = event?.requestContext?.stage;
  if (stage && rawPath.startsWith(`/${stage}/`)) {
    rawPath = rawPath.slice(stage.length + 1);
  }
  return rawPath.replace(/\/+$/, '') || '/';
}

/**
 * Main AWS Lambda entry point for Amazon API Gateway REST / HTTP API proxy integration.
 */
export async function handler(event) {
  const method = (event.httpMethod || event.requestContext?.http?.method || 'GET').toUpperCase();
  const path = normalizePath(event);
  const query = event.queryStringParameters || {};

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: buildCorsHeaders(), body: '' };
  }

  try {
    // Health & System Mode
    if (method === 'GET' && path === '/health') {
      return ok({ status: 'healthy', mode: env.appMode, service: 'BlanketRunAPI' });
    }

    // Public Landing Statistics (computed dynamically from DynamoDB)
    if (method === 'GET' && path === '/stats/public') {
      const stats = await getPublicStats();
      return ok({ stats });
    }

    // Authentication Routes (Mock Mode only; AWS Mode uses Amazon Cognito directly)
    if (method === 'POST' && path === '/auth/register') {
      if (env.appMode === 'aws') {
        return fail(400, 'Registration in AWS mode is handled directly via Amazon Cognito.');
      }
      const body = parseBody(event);
      let actor = null;
      const authHeader = event?.headers?.authorization || event?.headers?.Authorization || '';
      if (authHeader) {
        actor = await authenticateRequest(event);
      }
      const result = await registerUser(body, actor);
      return ok(result, 201);
    }

    if (method === 'POST' && path === '/auth/login') {
      if (env.appMode === 'aws') {
        return fail(400, 'Login in AWS mode is handled directly via Amazon Cognito.');
      }
      const body = parseBody(event);
      const result = await loginUser(body);
      return ok(result);
    }

    // All routes below require valid JWT (Cognito in AWS mode, HMAC JWT in mock mode)
    const user = await authenticateRequest(event);

    if (method === 'GET' && path === '/auth/me') {
      const profile = await getCurrentUserProfile(user);
      return ok({ user: profile });
    }

    // Dashboard & Admin User Management
    if (method === 'GET' && path === '/dashboard/admin') {
      requireRoles(user, ['Admin']);
      const dashboard = await getAdminDashboard();
      return ok(dashboard);
    }

    if (method === 'GET' && path === '/admin/users') {
      requireRoles(user, ['Admin']);
      const users = await listUsers();
      return ok({ users });
    }

    const adminUserMatch = path.match(/^\/admin\/users\/([^/]+)$/);
    if (method === 'PATCH' && adminUserMatch) {
      requireRoles(user, ['Admin']);
      const body = parseBody(event);
      const updatedUser = await adminUpdateUser(decodeURIComponent(adminUserMatch[1]), body, user);
      return ok({ user: updatedUser });
    }

    // Collection Points & Inventory
    if (method === 'GET' && path === '/collection-points') {
      const collectionPoints = await listCollectionPoints(user);
      return ok({ collectionPoints });
    }

    if (method === 'POST' && path === '/collection-points') {
      requireRoles(user, ['Admin']);
      const body = parseBody(event);
      const collectionPoint = await createCollectionPoint(body, user);
      return ok({ collectionPoint }, 201);
    }

    const cpStockMatch = path.match(/^\/collection-points\/([^/]+)\/stock$/);
    if (method === 'POST' && cpStockMatch) {
      requireRoles(user, ['Admin', 'Donation Centre']);
      const body = parseBody(event);
      const collectionPoint = await updateCollectionPointStock(
        decodeURIComponent(cpStockMatch[1]),
        body,
        user
      );
      return ok({ collectionPoint });
    }

    if (method === 'GET' && path === '/inventory/history') {
      requireRoles(user, ['Admin', 'Donation Centre']);
      const history = await listInventoryHistory(query.collectionPointId || null, user);
      return ok({ history });
    }

    // Shelters & Shelter Requests
    if (method === 'GET' && path === '/shelters') {
      requireRoles(user, ['Admin', 'Shelter']);
      const shelters = await listShelters(user);
      return ok({ shelters });
    }

    if (method === 'POST' && path === '/shelters') {
      requireRoles(user, ['Admin']);
      const body = parseBody(event);
      const result = await createShelter(body, user);
      return ok(result, 201);
    }

    if (method === 'GET' && path === '/shelter-requests') {
      requireRoles(user, ['Admin', 'Shelter']);
      const requests = await listShelterRequests(user);
      return ok({ requests });
    }

    if (method === 'POST' && path === '/shelter-requests') {
      requireRoles(user, ['Admin', 'Shelter']);
      const body = parseBody(event);
      const request = await createShelterRequest(body, user);
      return ok({ request }, 201);
    }

    const reqUpdateMatch = path.match(/^\/shelter-requests\/([^/]+)$/);
    if (method === 'PATCH' && reqUpdateMatch) {
      requireRoles(user, ['Admin', 'Shelter']);
      const body = parseBody(event);
      const result = await updateShelterRequestRequirements(
        decodeURIComponent(reqUpdateMatch[1]),
        body,
        user
      );
      return ok(result);
    }

    // Volunteer Opportunities & Atomic Claims
    if (method === 'GET' && path === '/volunteer/opportunities') {
      requireRoles(user, ['Admin', 'Volunteer']);
      const opportunities = await getDeliveryOpportunities();
      return ok(opportunities);
    }

    if (method === 'GET' && path === '/claims') {
      requireRoles(user, ['Admin', 'Volunteer']);
      const claims = await listClaims(query.mine === 'true' ? user.userId : null, user);
      return ok({ claims });
    }

    if (method === 'POST' && path === '/claims') {
      requireRoles(user, ['Admin', 'Volunteer']);
      const body = parseBody(event);
      const idempotencyHeader =
        event?.headers?.['x-idempotency-key'] || event?.headers?.['X-Idempotency-Key'];
      const result = await claimDonationBundle(
        { ...body, idempotencyKey: body.idempotencyKey || idempotencyHeader },
        user
      );
      return ok(result, 201);
    }

    // Deliveries & Tracking
    if (method === 'GET' && path === '/deliveries') {
      const deliveries = await listDeliveries(
        {
          volunteerId: query.mine === 'true' ? user.userId : query.volunteerId,
          shelterId: query.shelterId,
          status: query.status
        },
        user
      );
      return ok({ deliveries });
    }

    const deliveryStatusMatch = path.match(/^\/deliveries\/([^/]+)\/status$/);
    if (method === 'PATCH' && deliveryStatusMatch) {
      requireRoles(user, ['Admin', 'Volunteer', 'Shelter']);
      const body = parseBody(event);
      const delivery = await updateDeliveryStatus(
        decodeURIComponent(deliveryStatusMatch[1]),
        body.status,
        body.note,
        user
      );
      return ok({ delivery });
    }

    // Notifications
    if (method === 'GET' && path === '/notifications') {
      const notifications = await listNotifications(user);
      return ok({ notifications });
    }

    if (method === 'POST' && path === '/notifications/read-all') {
      const result = await markAllNotificationsRead(user);
      return ok(result);
    }

    const notifReadMatch = path.match(/^\/notifications\/([^/]+)\/([^/]+)\/read$/);
    if (method === 'PATCH' && notifReadMatch) {
      const notification = await markNotificationRead(
        decodeURIComponent(notifReadMatch[1]),
        decodeURIComponent(notifReadMatch[2]),
        user
      );
      return ok({ notification });
    }

    return fail(404, `Route not found: ${method} ${path}`);
  } catch (err) {
    const statusCode = err.statusCode || 500;
    if (statusCode >= 500) {
      console.error('API Error:', err);
    }
    return fail(statusCode, err.message || 'Internal server error', err.details || null);
  }
}
