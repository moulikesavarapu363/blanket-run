import { db } from '../db/client.js';
import { env } from '../config/env.js';

export async function getPublicStats() {
  const [cpRes, sheltersRes, deliveriesRes] = await Promise.all([
    db.scan({ TableName: env.tables.collectionPoints }),
    db.scan({ TableName: env.tables.shelters }),
    db.scan({ TableName: env.tables.deliveries })
  ]);

  const collectionPoints = cpRes.Items || [];
  const shelters = sheltersRes.Items || [];
  const deliveries = deliveriesRes.Items || [];

  const totalBlanketsDonated = collectionPoints.reduce(
    (sum, cp) => sum + Number(cp.totalDonatedBlankets ?? (cp.availableBlankets + cp.claimedBlankets) ?? 0),
    0
  );
  const totalJacketsDonated = collectionPoints.reduce(
    (sum, cp) => sum + Number(cp.totalDonatedJackets ?? (cp.availableJackets + cp.claimedJackets) ?? 0),
    0
  );
  const sheltersSupported = shelters.filter((s) => s.status === 'ACTIVE').length;
  const successfulDeliveries = deliveries.filter((d) => d.status === 'DELIVERED').length;

  return {
    totalBlanketsDonated,
    totalJacketsDonated,
    sheltersSupported,
    successfulDeliveries,
    collectionPointsCount: collectionPoints.length,
    activeDeliveries: deliveries.filter((d) => d.status !== 'DELIVERED').length
  };
}

export async function getAdminDashboard() {
  const [cpRes, sheltersRes, usersRes, reqRes, delRes, invRes, notifRes] = await Promise.all([
    db.scan({ TableName: env.tables.collectionPoints }),
    db.scan({ TableName: env.tables.shelters }),
    db.scan({ TableName: env.tables.users }),
    db.scan({ TableName: env.tables.shelterRequests }),
    db.scan({ TableName: env.tables.deliveries }),
    db.scan({ TableName: env.tables.inventory }),
    db.scan({ TableName: env.tables.notifications })
  ]);

  const collectionPoints = cpRes.Items || [];
  const shelters = sheltersRes.Items || [];
  const users = usersRes.Items || [];
  const requests = reqRes.Items || [];
  const deliveries = delRes.Items || [];
  const inventory = (invRes.Items || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const notifications = (notifRes.Items || []).sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );

  const totalAvailableBlankets = collectionPoints.reduce(
    (sum, cp) => sum + Number(cp.availableBlankets || 0),
    0
  );
  const totalAvailableJackets = collectionPoints.reduce(
    (sum, cp) => sum + Number(cp.availableJackets || 0),
    0
  );
  const totalClaimedBlankets = collectionPoints.reduce(
    (sum, cp) => sum + Number(cp.claimedBlankets || 0),
    0
  );
  const totalClaimedJackets = collectionPoints.reduce(
    (sum, cp) => sum + Number(cp.claimedJackets || 0),
    0
  );

  const activeShelters = shelters.filter((s) => s.status === 'ACTIVE').length;
  const availableVolunteers = users.filter((u) => u.role === 'Volunteer').length;
  const pendingRequests = requests.filter((r) => r.status !== 'FULFILLED').length;
  const completedDeliveries = deliveries.filter((d) => d.status === 'DELIVERED').length;

  const deliveryStatusCounts = {
    PENDING: pendingRequests,
    CLAIMED: deliveries.filter((d) => d.status === 'CLAIMED').length,
    'PICKED UP': deliveries.filter((d) => d.status === 'PICKED UP').length,
    'IN TRANSIT': deliveries.filter((d) => d.status === 'IN TRANSIT').length,
    DELIVERED: completedDeliveries
  };

  return {
    stats: {
      totalBlankets: totalAvailableBlankets,
      totalJackets: totalAvailableJackets,
      totalClaimedBlankets,
      totalClaimedJackets,
      activeShelters,
      availableVolunteers,
      pendingRequests,
      completedDeliveries
    },
    deliveryStatusCounts,
    recentActivities: notifications.slice(0, 8),
    recentTransactions: inventory.slice(0, 8),
    recentRequests: [...requests]
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 6),
    collectionPoints,
    recentDeliveries: [...deliveries]
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 6)
  };
}
