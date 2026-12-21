import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import analyticsRoutes from './routes/analytics.routes';
import announcementsRoutes from './routes/announcements.routes';
import attendanceRoutes from './routes/attendance.routes';
import authRoutes from './routes/auth.routes';
import calendarRoutes from './routes/calendar.routes';
import dashboardRoutes from './routes/dashboard.routes';
import departmentsRoutes from './routes/departments.routes';
import documentsRoutes from './routes/documents.routes';
import employeesRoutes from './routes/employees.routes';
import leaveRoutes from './routes/leave.routes';
import lifecycleRoutes from './routes/lifecycle.routes';
import notificationsRoutes from './routes/notifications.routes';
import payrollRoutes from './routes/payroll.routes';
import performanceRoutes from './routes/performance.routes';
import recruitmentRoutes from './routes/recruitment.routes';
import settingsRoutes from './routes/settings.routes';

const app = express();

const allowedOrigins = env.CLIENT_URL.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(clean) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

app.get('/', (_req, res) => {
  res.json({
    service: 'HRNest API',
    status: 'running',
    health: '/api/health',
    frontend: env.CLIENT_URL,
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'hrnest-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/employees', employeesRoutes);
app.use('/api/departments', departmentsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/recruitment', recruitmentRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/lifecycle', lifecycleRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api/calendar', calendarRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found', code: 'NOT_FOUND' });
});

app.use(errorHandler);

export default app;
