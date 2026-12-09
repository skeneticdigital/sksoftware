import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { UPLOADS_ROOT } from './config/upload.js';
import db from './config/db.js';
import { runMigrations } from './db/migrate.js';
import { runSeed } from './db/seed.js';
import authRoutes from './routes/auth.js';
import employeeRoutes from './routes/employees.js';
import attendanceRoutes from './routes/attendance.js';
import monitoringRoutes from './routes/monitoring.js';
import questionRoutes from './routes/questions.js';
import testRoutes from './routes/tests.js';
import notificationRoutes from './routes/notifications.js';
import reportRoutes from './routes/reports.js';
import settingsRoutes from './routes/settings.js';
import videoRoutes from './routes/videos.js';
import examRoutes from './routes/exams.js';

const helmetMiddleware = (helmet as any).default || helmet;
const rateLimitMiddleware = (rateLimit as any).default || rateLimit;

const app = express();

app.use(helmetMiddleware({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting on auth endpoints
const authLimiter = rateLimitMiddleware({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

let initialized = false;
app.use(async (_req, _res, next) => {
  if (!initialized) {
    initialized = true;
    try {
      // Fast path: if admins table already exists, skip full migration/seed on cold start
      const hasAdmins = await db.schema.hasTable('admins');
      if (!hasAdmins) {
        await runSeed();
      }
    } catch (err) {
      initialized = false;
      console.error('Initialization error:', err);
    }
  }
  next();
});

app.use('/uploads', express.static(UPLOADS_ROOT));

app.get('/', (_req, res) => {
  res.json({ status: 'ok', message: 'ITS API Server is running', dbClient: env.DB_CLIENT });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', serverTime: new Date().toISOString(), dbClient: env.DB_CLIENT });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/videos', videoRoutes);
app.use('/api/exams', examRoutes);

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function bootstrap() {
  // Idempotent: creates missing tables, default admin, settings & office (users only if table empty)
  await runSeed().catch((err) => console.error('Startup seed error:', err));
  initialized = true;
  app.listen(env.PORT, () => {
    console.log(`ITS API Server running on http://localhost:${env.PORT} (${env.DB_CLIENT})`);
  });
}

if (!process.env.VERCEL) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
