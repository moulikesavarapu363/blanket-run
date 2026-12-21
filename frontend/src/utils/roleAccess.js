export const ROLE_ALLOWED_PAGES = {
  Admin: ['admin', 'collection-points', 'shelters', 'volunteer', 'deliveries', 'notifications'],
  'Donation Centre': ['collection-points', 'deliveries', 'notifications'],
  Shelter: ['shelters', 'deliveries', 'notifications'],
  Volunteer: ['volunteer', 'deliveries', 'notifications']
};

export function getAllowedPagesForRole(role) {
  return ROLE_ALLOWED_PAGES[role] || ['notifications'];
}

export function getDefaultPageForRole(role) {
  if (role === 'Volunteer') return 'volunteer';
  if (role === 'Donation Centre') return 'collection-points';
  if (role === 'Shelter') return 'shelters';
  if (role === 'Admin') return 'admin';
  return 'notifications';
}

export function isPageAllowedForRole(role, page) {
  return getAllowedPagesForRole(role).includes(page);
}
