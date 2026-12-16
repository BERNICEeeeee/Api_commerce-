require('dotenv').config();
const app = require('./app');
const { port, nodeEnv, debugEnabled } = require('./config/env');
const connectMongo = require('./mongo');

async function start() {
  await connectMongo();

  const server = app.listen(port, () => {
    console.log(
      `E-Commerce API on http://localhost:${port} (env=${nodeEnv}, debug=${debugEnabled})`
    );
  });

  server.on('error', (err) => {
    console.error('[SERVER_ERROR] Impossible de démarrer le serveur:', err.message);
    process.exit(1);
  });
}

start().catch((err) => {
  console.error('[STARTUP_ERROR] Impossible de démarrer l’API:', err);
  process.exit(1);
});