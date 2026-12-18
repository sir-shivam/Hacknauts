import {
  getAdminDashboard,
  getCoordinatorDashboard,
  getShelterDashboard,
  getVolunteerDashboard
} from '../services/dashboardService.js';
import { forbidden } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function adminDashboardEndpoint(_req, res, next) {
  try {
    const data = await getAdminDashboard();
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}

export async function coordinatorDashboardEndpoint(req, res, next) {
  try {
    if (!req.user.assignedCentreId) {
      throw forbidden('Coordinator account has no assignedCentreId.');
    }
    const data = await getCoordinatorDashboard(req.user.assignedCentreId);
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}

export async function shelterDashboardEndpoint(req, res, next) {
  try {
    if (!req.user.assignedShelterId) {
      throw forbidden('Shelter account has no assignedShelterId.');
    }
    const data = await getShelterDashboard(req.user.assignedShelterId);
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}

export async function volunteerDashboardEndpoint(req, res, next) {
  try {
    const data = await getVolunteerDashboard(req.user._id);
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}
