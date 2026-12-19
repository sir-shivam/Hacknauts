import cors from 'cors';
import express from 'express';
import { USER_ROLES } from './constants/index.js';
import { isDatabaseConnected } from './config/database.js';
import { authenticate, requireRole } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { attachRequestId } from './middleware/requestId.js';
import { sanitizeInputs } from './middleware/sanitize.js';
import allocationRoutes, { getAllocationBatchById } from './routes/allocationRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import authRoutes from './routes/authRoutes.js';
import centreRoutes from './routes/centreRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import deliveryRoutes from './routes/deliveryRoutes.js';
import donationRoutes from './routes/donationRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import requirementRoutes from './routes/requirementRoutes.js';
import shelterRoutes from './routes/shelterRoutes.js';
import userRoutes from './routes/userRoutes.js';

export function createApp() {
  const app = express();

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(attachRequestId);
  app.use(sanitizeInputs);

  const healthHandler = (_req, res) => {
    const dbConnected = isDatabaseConnected();
    res.status(dbConnected ? 200 : 503).json({
      success: dbConnected,
      data: {
        service: 'reliefloop-server',
        status: dbConnected ? 'ok' : 'degraded',
        dbConnected,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString()
      }
    });
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/centres', centreRoutes);
  app.use('/api/shelters', shelterRoutes);
  app.use('/api/donations', donationRoutes);
  app.use('/api/inventories', inventoryRoutes);
  app.use('/api/requirements', requirementRoutes);
  app.use('/api/allocations', allocationRoutes);
  app.get(
    '/api/allocation-batches/:id',
    authenticate,
    requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR),
    getAllocationBatchById
  );
  app.use('/api/deliveries', deliveryRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/audit-logs', auditRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
