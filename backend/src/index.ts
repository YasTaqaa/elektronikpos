import app from './app.js';
import { env } from './config/env.js';

app.listen(env.PORT, () => {
  console.log(`==================================================`);
  console.log(`🚀 ElektronikPOS Backend aktif di http://localhost:${env.PORT}`);
  console.log(`🔍 Health Check: http://localhost:${env.PORT}/api/health`);
  console.log(`==================================================`);
});