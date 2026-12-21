import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, originalHash] = String(stored || '').split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
}

/**
 * Generates initial seed dataset representing realistic winter distribution operations.
 * All dashboard metrics are dynamically calculated from these stored records.
 */
export function createSeedData() {
  const now = new Date();
  const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const defaultPasswordHash = hashPassword('BlanketRun@2026');

  const users = [
    {
      userId: 'USR-ADMIN-01',
      email: 'admin@blanketrun.org',
      name: 'Maya Lin',
      role: 'Admin',
      organization: 'Blanket Run HQ',
      phone: '+1 (206) 555-0101',
      passwordHash: defaultPasswordHash,
      status: 'ACTIVE',
      createdAt: hoursAgo(120)
    },
    {
      userId: 'USR-CENTRE-01',
      email: 'centre@blanketrun.org',
      name: 'David Morales',
      role: 'Donation Centre',
      organization: 'Northside Community Hub',
      collectionPointId: 'CP-101',
      phone: '+1 (206) 555-0142',
      passwordHash: defaultPasswordHash,
      status: 'ACTIVE',
      createdAt: hoursAgo(110)
    },
    {
      userId: 'USR-SHELTER-01',
      email: 'shelter@blanketrun.org',
      name: 'Elena Vance',
      role: 'Shelter',
      organization: 'Harbor Light Winter Shelter',
      shelterId: 'SH-201',
      phone: '+1 (206) 555-0188',
      passwordHash: defaultPasswordHash,
      status: 'ACTIVE',
      createdAt: hoursAgo(105)
    },
    {
      userId: 'USR-VOL-01',
      email: 'volunteer@blanketrun.org',
      name: 'Liam Carter',
      role: 'Volunteer',
      organization: 'Seattle Relief Riders',
      phone: '+1 (206) 555-0194',
      passwordHash: defaultPasswordHash,
      status: 'ACTIVE',
      createdAt: hoursAgo(96)
    },
    {
      userId: 'USR-VOL-02',
      email: 'priya.vol@blanketrun.org',
      name: 'Priya Nair',
      role: 'Volunteer',
      organization: 'Eastside Winter Corps',
      phone: '+1 (206) 555-0167',
      passwordHash: defaultPasswordHash,
      status: 'ACTIVE',
      createdAt: hoursAgo(80)
    }
  ];

  const collectionPoints = [
    {
      collectionPointId: 'CP-101',
      name: 'Northside Community Hub',
      address: '412 Aurora Ave N, Suite 100',
      location: 'North Seattle, WA',
      availableBlankets: 100,
      availableJackets: 65,
      claimedBlankets: 40,
      claimedJackets: 25,
      totalDonatedBlankets: 140,
      totalDonatedJackets: 90,
      contactName: 'David Morales',
      contactPhone: '+1 (206) 555-0142',
      contactEmail: 'centre@blanketrun.org',
      updatedAt: hoursAgo(2),
      createdAt: hoursAgo(100)
    },
    {
      collectionPointId: 'CP-102',
      name: 'Capitol Hill Relief Depot',
      address: '1508 E Pine St',
      location: 'Capitol Hill, WA',
      availableBlankets: 75,
      availableJackets: 48,
      claimedBlankets: 30,
      claimedJackets: 20,
      totalDonatedBlankets: 105,
      totalDonatedJackets: 68,
      contactName: 'Hannah Kim',
      contactPhone: '+1 (206) 555-0155',
      contactEmail: 'capitolhill@blanketrun.org',
      updatedAt: hoursAgo(4),
      createdAt: hoursAgo(90)
    },
    {
      collectionPointId: 'CP-103',
      name: 'South Lake Donation Station',
      address: '890 Westlake Ave N',
      location: 'South Lake Union, WA',
      availableBlankets: 54,
      availableJackets: 32,
      claimedBlankets: 15,
      claimedJackets: 10,
      totalDonatedBlankets: 69,
      totalDonatedJackets: 42,
      contactName: 'Marcus Reed',
      contactPhone: '+1 (206) 555-0171',
      contactEmail: 'slu@blanketrun.org',
      updatedAt: hoursAgo(6),
      createdAt: hoursAgo(75)
    }
  ];

  const shelters = [
    {
      shelterId: 'SH-201',
      shelterName: 'Harbor Light Winter Shelter',
      location: 'Downtown Seattle, WA',
      address: '1220 Western Ave',
      requiredBlankets: 60,
      requiredJackets: 35,
      priority: 'CRITICAL',
      contactName: 'Elena Vance',
      contactPhone: '+1 (206) 555-0188',
      contactEmail: 'shelter@blanketrun.org',
      status: 'ACTIVE',
      updatedAt: hoursAgo(3),
      createdAt: hoursAgo(100)
    },
    {
      shelterId: 'SH-202',
      shelterName: 'St. Jude Overnight Refuge',
      location: 'Belltown, WA',
      address: '2140 3rd Ave',
      requiredBlankets: 45,
      requiredJackets: 25,
      priority: 'HIGH',
      contactName: 'Rev. Thomas Brooks',
      contactPhone: '+1 (206) 555-0129',
      contactEmail: 'stjude@blanketrun.org',
      status: 'ACTIVE',
      updatedAt: hoursAgo(5),
      createdAt: hoursAgo(85)
    },
    {
      shelterId: 'SH-203',
      shelterName: 'Beacon Hill Family Haven',
      location: 'Beacon Hill, WA',
      address: '3015 Beacon Ave S',
      requiredBlankets: 30,
      requiredJackets: 20,
      priority: 'MEDIUM',
      contactName: 'Sofia Patel',
      contactPhone: '+1 (206) 555-0133',
      contactEmail: 'beacon@blanketrun.org',
      status: 'ACTIVE',
      updatedAt: hoursAgo(8),
      createdAt: hoursAgo(72)
    }
  ];

  const shelterRequests = [
    {
      requestId: 'REQ-301',
      shelterId: 'SH-201',
      shelterName: 'Harbor Light Winter Shelter',
      location: 'Downtown Seattle, WA',
      requiredBlankets: 60,
      requiredJackets: 35,
      committedBlankets: 25,
      committedJackets: 15,
      remainingBlankets: 35,
      remainingJackets: 20,
      priority: 'CRITICAL',
      status: 'PARTIALLY_CLAIMED',
      notes: 'Urgent overnight intake expected due to freezing temperatures.',
      createdAt: hoursAgo(18),
      updatedAt: hoursAgo(3)
    },
    {
      requestId: 'REQ-302',
      shelterId: 'SH-202',
      shelterName: 'St. Jude Overnight Refuge',
      location: 'Belltown, WA',
      requiredBlankets: 45,
      requiredJackets: 25,
      committedBlankets: 20,
      committedJackets: 10,
      remainingBlankets: 25,
      remainingJackets: 15,
      priority: 'HIGH',
      status: 'PARTIALLY_CLAIMED',
      notes: 'Adult thermal blankets and waterproof winter coats.',
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(5)
    },
    {
      requestId: 'REQ-303',
      shelterId: 'SH-203',
      shelterName: 'Beacon Hill Family Haven',
      location: 'Beacon Hill, WA',
      requiredBlankets: 30,
      requiredJackets: 20,
      committedBlankets: 30,
      committedJackets: 20,
      remainingBlankets: 0,
      remainingJackets: 0,
      priority: 'MEDIUM',
      status: 'FULFILLED',
      notes: 'Family-sized winter packs delivered.',
      createdAt: hoursAgo(40),
      updatedAt: hoursAgo(12)
    }
  ];

  const volunteerClaims = [
    {
      claimId: 'CLM-401',
      idempotencyKey: 'seed-clm-401',
      collectionPointId: 'CP-101',
      requestId: 'REQ-301',
      shelterId: 'SH-201',
      volunteerId: 'USR-VOL-01',
      volunteerName: 'Liam Carter',
      blankets: 25,
      jackets: 15,
      status: 'ACTIVE',
      deliveryId: 'DEL-501',
      createdAt: hoursAgo(3)
    },
    {
      claimId: 'CLM-402',
      idempotencyKey: 'seed-clm-402',
      collectionPointId: 'CP-102',
      requestId: 'REQ-302',
      shelterId: 'SH-202',
      volunteerId: 'USR-VOL-02',
      volunteerName: 'Priya Nair',
      blankets: 20,
      jackets: 10,
      status: 'ACTIVE',
      deliveryId: 'DEL-502',
      createdAt: hoursAgo(5)
    },
    {
      claimId: 'CLM-403',
      idempotencyKey: 'seed-clm-403',
      collectionPointId: 'CP-103',
      requestId: 'REQ-303',
      shelterId: 'SH-203',
      volunteerId: 'USR-VOL-01',
      volunteerName: 'Liam Carter',
      blankets: 30,
      jackets: 20,
      status: 'COMPLETED',
      deliveryId: 'DEL-503',
      createdAt: hoursAgo(16)
    }
  ];

  const deliveries = [
    {
      deliveryId: 'DEL-501',
      claimId: 'CLM-401',
      requestId: 'REQ-301',
      collectionPointId: 'CP-101',
      collectionPointName: 'Northside Community Hub',
      shelterId: 'SH-201',
      shelterName: 'Harbor Light Winter Shelter',
      volunteerId: 'USR-VOL-01',
      volunteerName: 'Liam Carter',
      blankets: 25,
      jackets: 15,
      status: 'IN TRANSIT',
      statusHistory: [
        { status: 'PENDING', timestamp: hoursAgo(3.2), note: 'Request matched to CP-101' },
        { status: 'CLAIMED', timestamp: hoursAgo(3), note: 'Atomic claim confirmed by Liam Carter' },
        { status: 'PICKED UP', timestamp: hoursAgo(2), note: 'Loaded at Northside Community Hub' },
        { status: 'IN TRANSIT', timestamp: hoursAgo(1), note: 'En route via I-5 South' }
      ],
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(1)
    },
    {
      deliveryId: 'DEL-502',
      claimId: 'CLM-402',
      requestId: 'REQ-302',
      collectionPointId: 'CP-102',
      collectionPointName: 'Capitol Hill Relief Depot',
      shelterId: 'SH-202',
      shelterName: 'St. Jude Overnight Refuge',
      volunteerId: 'USR-VOL-02',
      volunteerName: 'Priya Nair',
      blankets: 20,
      jackets: 10,
      status: 'PICKED UP',
      statusHistory: [
        { status: 'PENDING', timestamp: hoursAgo(5.2), note: 'Request matched to CP-102' },
        { status: 'CLAIMED', timestamp: hoursAgo(5), note: 'Atomic claim confirmed by Priya Nair' },
        { status: 'PICKED UP', timestamp: hoursAgo(4), note: 'Picked up from Capitol Hill Relief Depot' }
      ],
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(4)
    },
    {
      deliveryId: 'DEL-503',
      claimId: 'CLM-403',
      requestId: 'REQ-303',
      collectionPointId: 'CP-103',
      collectionPointName: 'South Lake Donation Station',
      shelterId: 'SH-203',
      shelterName: 'Beacon Hill Family Haven',
      volunteerId: 'USR-VOL-01',
      volunteerName: 'Liam Carter',
      blankets: 30,
      jackets: 20,
      status: 'DELIVERED',
      statusHistory: [
        { status: 'PENDING', timestamp: hoursAgo(16.5), note: 'Request matched to CP-103' },
        { status: 'CLAIMED', timestamp: hoursAgo(16), note: 'Atomic claim confirmed by Liam Carter' },
        { status: 'PICKED UP', timestamp: hoursAgo(14), note: 'Picked up from South Lake Donation Station' },
        { status: 'IN TRANSIT', timestamp: hoursAgo(13), note: 'En route to Beacon Hill' },
        { status: 'DELIVERED', timestamp: hoursAgo(12), note: 'Signed off by Sofia Patel at shelter' }
      ],
      createdAt: hoursAgo(16),
      updatedAt: hoursAgo(12)
    }
  ];

  const inventory = [
    {
      collectionPointId: 'CP-101',
      transactionId: 'TXN-901',
      type: 'STOCK_ADDED',
      blanketsDelta: 140,
      jacketsDelta: 90,
      availableBlanketsAfter: 140,
      availableJacketsAfter: 90,
      actorId: 'USR-CENTRE-01',
      actorName: 'David Morales',
      referenceId: 'CP-101',
      note: 'Initial winter drive intake logged',
      createdAt: hoursAgo(48)
    },
    {
      collectionPointId: 'CP-101',
      transactionId: 'TXN-902',
      type: 'CLAIM_COMMITTED',
      blanketsDelta: -25,
      jacketsDelta: -15,
      availableBlanketsAfter: 115,
      availableJacketsAfter: 75,
      actorId: 'USR-VOL-01',
      actorName: 'Liam Carter',
      referenceId: 'CLM-401',
      note: 'Atomic claim for Harbor Light Winter Shelter (REQ-301)',
      createdAt: hoursAgo(3)
    },
    {
      collectionPointId: 'CP-101',
      transactionId: 'TXN-903',
      type: 'STOCK_ADJUSTED',
      blanketsDelta: -15,
      jacketsDelta: -10,
      availableBlanketsAfter: 100,
      availableJacketsAfter: 65,
      actorId: 'USR-CENTRE-01',
      actorName: 'David Morales',
      referenceId: 'CP-101',
      note: 'Walk-in emergency local dispatch reconciliation',
      createdAt: hoursAgo(2)
    },
    {
      collectionPointId: 'CP-102',
      transactionId: 'TXN-904',
      type: 'CLAIM_COMMITTED',
      blanketsDelta: -20,
      jacketsDelta: -10,
      availableBlanketsAfter: 75,
      availableJacketsAfter: 48,
      actorId: 'USR-VOL-02',
      actorName: 'Priya Nair',
      referenceId: 'CLM-402',
      note: 'Atomic claim for St. Jude Overnight Refuge (REQ-302)',
      createdAt: hoursAgo(5)
    },
    {
      collectionPointId: 'CP-103',
      transactionId: 'TXN-905',
      type: 'DELIVERY_COMPLETED',
      blanketsDelta: 0,
      jacketsDelta: 0,
      availableBlanketsAfter: 54,
      availableJacketsAfter: 32,
      actorId: 'USR-VOL-01',
      actorName: 'Liam Carter',
      referenceId: 'DEL-503',
      note: 'Confirmed drop-off at Beacon Hill Family Haven',
      createdAt: hoursAgo(12)
    }
  ];

  const notifications = [
    {
      recipientScope: 'ALL',
      notificationId: 'NOTIF-701',
      type: 'SHELTER_REQUEST',
      severity: 'warning',
      title: 'Critical Shelter Request Logged',
      message: 'Harbor Light Winter Shelter requested 60 blankets and 35 jackets (Priority: CRITICAL).',
      relatedId: 'REQ-301',
      read: false,
      createdAt: hoursAgo(18)
    },
    {
      recipientScope: 'ALL',
      notificationId: 'NOTIF-702',
      type: 'DELIVERY_COMPLETED',
      severity: 'success',
      title: 'Delivery Completed: DEL-503',
      message: 'Liam Carter delivered 30 blankets and 20 jackets to Beacon Hill Family Haven.',
      relatedId: 'DEL-503',
      read: false,
      createdAt: hoursAgo(12)
    },
    {
      recipientScope: 'ALL',
      notificationId: 'NOTIF-703',
      type: 'CLAIM_SUCCESS',
      severity: 'info',
      title: 'Volunteer Claim Confirmed',
      message: 'Liam Carter atomically claimed 25 blankets & 15 jackets from Northside Community Hub.',
      relatedId: 'CLM-401',
      read: false,
      createdAt: hoursAgo(3)
    }
  ];

  return {
    [env.tables.users]: users,
    [env.tables.collectionPoints]: collectionPoints,
    [env.tables.shelters]: shelters,
    [env.tables.inventory]: inventory,
    [env.tables.shelterRequests]: shelterRequests,
    [env.tables.volunteerClaims]: volunteerClaims,
    [env.tables.deliveries]: deliveries,
    [env.tables.notifications]: notifications
  };
}
