import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { errorMiddleware } from './middleware/error.middleware.js';
import { faultInjectionMiddleware } from './middleware/faultInjection.middleware.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: [env.FRONTEND_URL, 'http://127.0.0.1:3000'],
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Idempotency-Key',
      'X-Fault-Delay-Ms',
      'X-Fault-Mode',
    ],
  })
);
app.use(express.json());
app.use(morgan('dev'));

// Fault injection terkontrol untuk pengujian E2E (non-aktif otomatis di production)
app.use('/api/sales/sync', faultInjectionMiddleware);

// Pasang seluruh rute API dengan prefix /api
app.use('/api', apiRoutes);

// Global error handler
app.use(errorMiddleware);

export default app;