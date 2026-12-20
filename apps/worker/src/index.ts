import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv, Env, QueueMessagePayload } from './types.js';
import { securityHeaders } from './middleware/security.js';
import { onErrorHandler } from './middleware/error.js';
import { attachSession, csrfGuard } from './middleware/auth.js';
import { fail, ok } from './utils/response.js';
import { authRoutes } from './routes/auth.routes.js';
import { complaintsRoutes } from './routes/complaints.routes.js';
import { aiRoutes } from './routes/ai.routes.js';
import { departmentsRoutes } from './routes/departments.routes.js';
import { usersRoutes } from './routes/users.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { notificationsRoutes } from './routes/notifications.routes.js';
import { auditRoutes } from './routes/audit.routes.js';
import { settingsRoutes } from './routes/settings.routes.js';
import { mediaRoutes } from './routes/media.routes.js';
import { handleQueueBatch } from './consumers/queue.consumer.js';

export function createApp() {
  const app = new Hono<AppEnv>();

  app.onError(onErrorHandler);
  app.use('*', securityHeaders);

  app.use(
    '/api/*',
    cors({
      origin: (origin, c) => {
        if (!origin) return origin;
        const allowed = c.env.APP_BASE_URL;
        if (origin === allowed) return origin;
        if (
          c.env.ENVIRONMENT !== 'production' &&
          (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
        ) {
          return origin;
        }
        return allowed ?? '';
      },
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );

  app.use('/api/*', attachSession);
  app.use('/api/*', csrfGuard);

  app.get('/api/health', (c) => {
    return ok(
      c,
      {
        status: 'ok',
        service: 'civicpulse-ai-api',
        environment: c.env.ENVIRONMENT ?? 'development',
        bindings: {
          d1: Boolean(c.env.DB),
          r2: Boolean(c.env.R2_BUCKET),
          imageStorageMode: c.env.R2_BUCKET ? 'R2' : 'DEV_TEMP_D1',
          workersAi: Boolean(c.env.AI),
          aiModel: c.env.AI_VISION_MODEL || c.env.AI_TEXT_MODEL || '@cf/meta/llama-3.2-11b-vision-instruct',
          queues: Boolean(c.env.QUEUE),
          vectorize: Boolean(c.env.VECTORIZE),
          turnstile: Boolean(c.env.TURNSTILE_SECRET_KEY),
        },
        timestamp: new Date().toISOString(),
      },
      'CivicPulse AI API is healthy',
    );
  });

  app.route('/api/auth', authRoutes);
  app.route('/api/complaints', complaintsRoutes);
  app.route('/api/ai', aiRoutes);
  app.route('/api/departments', departmentsRoutes);
  app.route('/api/users', usersRoutes);
  app.route('/api/analytics', analyticsRoutes);
  app.route('/api/notifications', notificationsRoutes);
  app.route('/api/audit-logs', auditRoutes);
  app.route('/api/settings', settingsRoutes);
  app.route('/api/media', mediaRoutes);

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/')) {
      return fail(c, `API endpoint not found: ${c.req.method} ${c.req.path}`, 404);
    }
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return fail(c, 'Not found', 404);
  });

  return app;
}

const app = createApp();

export default {
  fetch: app.fetch,
  queue: (batch: MessageBatch<QueueMessagePayload>, env: Env) => handleQueueBatch(batch, env),
};
