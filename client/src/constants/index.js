export const USER_ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  COORDINATOR: 'COORDINATOR',
  SHELTER: 'SHELTER',
  VOLUNTEER: 'VOLUNTEER'
});

export const ITEM_TYPES = Object.freeze({
  BLANKET: 'BLANKET',
  JACKET: 'JACKET',
  THERMAL: 'THERMAL',
  KIT: 'KIT'
});

export const ITEM_LABELS = Object.freeze({
  BLANKET: 'Blankets',
  JACKET: 'Winter Jackets',
  THERMAL: 'Thermal Wear',
  KIT: 'Relief Kits'
});

export const URGENCY_LEVELS = Object.freeze({
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW'
});

export const REQUIREMENT_STATUS = Object.freeze({
  OPEN: 'OPEN',
  PARTIAL: 'PARTIAL',
  MET: 'MET',
  REDUCED: 'REDUCED'
});

export const ALLOCATION_STATUS = Object.freeze({
  PROPOSED: 'PROPOSED',
  RESERVED: 'RESERVED',
  RELEASED: 'RELEASED',
  FULFILLED: 'FULFILLED'
});

export const DELIVERY_STATUS = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  ASSIGNED: 'ASSIGNED',
  PICKED_UP: 'PICKED_UP',
  IN_TRANSIT: 'IN_TRANSIT',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED'
});

export const RECONCILIATION_STATUS = Object.freeze({
  NOT_REQUIRED: 'NOT_REQUIRED',
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  BLOCKED: 'BLOCKED'
});
