import { URGENCY_PRIORITY } from '../constants/index.js';
import { calculateHaversineKm } from '../utils/haversine.js';

function computeRemainingDemand(req) {
  const requested = Number(req.requestedQuantity || 0);
  const allocated = Number(req.allocatedQuantity || 0);
  const fulfilled = Number(req.fulfilledQuantity || 0);
  return Math.max(0, requested - allocated - fulfilled);
}

function compareRequirements(a, b) {
  const rankA = URGENCY_PRIORITY[a.urgency] ?? 99;
  const rankB = URGENCY_PRIORITY[b.urgency] ?? 99;
  if (rankA !== rankB) return rankA - rankB;

  const hasDateA = Boolean(a.neededByDate);
  const hasDateB = Boolean(b.neededByDate);
  if (hasDateA !== hasDateB) return hasDateA ? -1 : 1;
  if (hasDateA && hasDateB) {
    const timeA = new Date(a.neededByDate).getTime();
    const timeB = new Date(b.neededByDate).getTime();
    if (timeA !== timeB) return timeA - timeB;
  }

  const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  if (createdA !== createdB) return createdA - createdB;

  return String(a._id || a.requirementId || '').localeCompare(String(b._id || b.requirementId || ''));
}

function buildCentreRanker(shelterLocation) {
  return (a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    } else if (a.distanceKm !== null || b.distanceKm !== null) {
      return a.distanceKm !== null ? -1 : 1;
    }

    if (b.shadowAvailable !== a.shadowAvailable) {
      return b.shadowAvailable - a.shadowAvailable;
    }
    return String(a.centreId).localeCompare(String(b.centreId));
  };
}

/**
 * Pure deterministic greedy urgency + distance allocation engine.
 * Zero Express or Mongoose dependencies.
 *
 * @param {Object} input
 * @param {Array} input.centres - Collection centre docs ({ centreId, location, isActive })
 * @param {Array} input.inventories - Inventory docs ({ centreId, itemType, availableQuantity })
 * @param {Array} input.shelters - Shelter docs ({ shelterId, location, isActive })
 * @param {Array} input.requirements - Active requirement docs
 * @param {Object} [input.filters] - { itemTypes?: string[], urgencyLevels?: string[], centreIds?: string[] }
 * @returns {{ strategy: string, allocations: Array, summary: Object }}
 */
export function proposeAllocations({
  centres = [],
  inventories = [],
  shelters = [],
  requirements = [],
  filters = {}
}) {
  const strategy = 'GREEDY_URGENCY_DISTANCE_V1';

  const centreMap = new Map();
  for (const centre of centres) {
    if (centre.isActive === false) continue;
    centreMap.set(centre.centreId, centre);
  }

  const shelterMap = new Map();
  for (const shelter of shelters) {
    if (shelter.isActive === false) continue;
    shelterMap.set(shelter.shelterId, shelter);
  }

  // Shadow inventory keyed by `${centreId}::${itemType}`
  const shadowInventory = new Map();
  for (const inv of inventories) {
    if (!centreMap.has(inv.centreId)) continue;
    if (filters.centreIds?.length && !filters.centreIds.includes(inv.centreId)) continue;
    const qty = Math.max(0, Math.floor(Number(inv.availableQuantity || 0)));
    if (qty <= 0) continue;
    const key = `${inv.centreId}::${inv.itemType}`;
    shadowInventory.set(key, (shadowInventory.get(key) || 0) + qty);
  }

  // Filter and sort eligible requirements deterministically
  const eligibleRequirements = requirements
    .filter((req) => {
      if (!shelterMap.has(req.shelterId)) return false;
      if (req.status === 'MET') return false;
      if (filters.itemTypes?.length && !filters.itemTypes.includes(req.itemType)) return false;
      if (filters.urgencyLevels?.length && !filters.urgencyLevels.includes(req.urgency)) return false;
      return computeRemainingDemand(req) > 0;
    })
    .slice()
    .sort(compareRequirements);

  const allocations = [];
  let priorityRank = 0;

  for (const req of eligibleRequirements) {
    let shadowDemand = computeRemainingDemand(req);
    if (shadowDemand <= 0) continue;

    priorityRank += 1;
    const shelter = shelterMap.get(req.shelterId);
    const shelterLoc = shelter?.location || null;

    // Collect candidate centres with positive shadow stock for this itemType
    const candidates = [];
    for (const [key, avail] of shadowInventory.entries()) {
      if (avail <= 0) continue;
      const [centreId, itemType] = key.split('::');
      if (itemType !== req.itemType) continue;
      const centre = centreMap.get(centreId);
      const distanceKm = calculateHaversineKm(centre?.location || null, shelterLoc);
      candidates.push({
        key,
        centreId,
        centreName: centre?.name || centreId,
        shadowAvailable: avail,
        distanceKm
      });
    }

    candidates.sort(buildCentreRanker(shelterLoc));

    for (let idx = 0; idx < candidates.length && shadowDemand > 0; idx += 1) {
      const candidate = candidates[idx];
      const currentAvail = shadowInventory.get(candidate.key) || 0;
      if (currentAvail <= 0) continue;

      const allocateQty = Math.min(shadowDemand, currentAvail);
      if (allocateQty <= 0) continue;

      shadowInventory.set(candidate.key, currentAvail - allocateQty);
      shadowDemand -= allocateQty;

      const isPartial = shadowDemand > 0 && idx === candidates.length - 1;
      const distLabel =
        candidate.distanceKm !== null
          ? `nearest eligible centre (${candidate.distanceKm} km)`
          : 'deterministic stock-availability fallback (coordinates unavailable)';

      const reason = isPartial
        ? `${req.urgency} requirement partially fulfilled using remaining stock at ${candidate.centreId}; ${distLabel}.`
        : `${req.urgency} requirement prioritised; matched with ${candidate.centreId} as ${distLabel}.`;

      allocations.push({
        requirementId: String(req._id || req.requirementId),
        centreId: candidate.centreId,
        shelterId: req.shelterId,
        itemType: req.itemType,
        quantity: allocateQty,
        priorityRank,
        distanceKm: candidate.distanceKm,
        reason
      });
    }
  }

  const totalQuantity = allocations.reduce((sum, item) => sum + item.quantity, 0);
  return {
    strategy,
    allocations,
    summary: {
      totalAllocations: allocations.length,
      totalQuantity,
      evaluatedRequirements: eligibleRequirements.length
    }
  };
}
