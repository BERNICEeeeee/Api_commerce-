const fs = require('node:fs');
const path = require('node:path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'security.log');

// Fenêtre glissante pour l'alerte brute-force : 10 échecs en 1 minute par IP
const WINDOW_MS = 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const failedAttemptsByIp = new Map();

function writeSecurityLog(entry) {
  const safeLog = {
    timestamp: new Date().toISOString(),
    event: entry.event,
    ip: entry.ip || 'unknown',
    method: entry.method,
    path: entry.path,
    status: entry.status,
    ...(entry.userId !== undefined ? { userId: entry.userId } : {}),
    ...(entry.targetId !== undefined ? { targetId: entry.targetId } : {}),
    ...(entry.details ? { details: entry.details } : {})
  };

  const line = JSON.stringify(safeLog);
  console.warn('[SECURITY]', line);

  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
  } catch (_err) {
    // Ne pas bloquer la requête si l'écriture fichier échoue
  }
}

function checkBruteForceAlert(ip, reqPath) {
  const now = Date.now();
  const recent = (failedAttemptsByIp.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  recent.push(now);
  failedAttemptsByIp.set(ip, recent);

  if (recent.length === MAX_FAILED_ATTEMPTS) {
    writeSecurityLog({
      event: 'ALERT_BRUTE_FORCE',
      ip,
      method: 'POST',
      path: reqPath,
      status: 401,
      details: `${MAX_FAILED_ATTEMPTS} échecs de connexion en moins d'une minute`
    });
  }
}

// Middleware global à brancher dans app.js
function securityAuditMiddleware(req, res, next) {
  res.on('finish', () => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const userId = req.user?.id;
    const isLoginFailure =
      req.method === 'POST' &&
      req.originalUrl.startsWith('/auth/login') &&
      (res.statusCode === 401 || res.statusCode === 403 || res.statusCode === 500);

    const isAccessDenied = res.statusCode === 403;
    const isAdminAction = req.originalUrl.startsWith('/users/admin') && res.statusCode < 400;

    if (isLoginFailure) {
      writeSecurityLog({
        event: 'LOGIN_FAILED',
        ip,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode
      });
      checkBruteForceAlert(ip, req.originalUrl);
      return;
    }

    if (isAccessDenied) {
      writeSecurityLog({
        event: 'ACCESS_DENIED_403',
        ip,
        method: req.method,
        path: req.originalUrl,
        status: 403,
        ...(userId !== undefined ? { userId } : {})
      });
      return;
    }

    if (isAdminAction) {
      writeSecurityLog({
        event: 'ADMIN_ACTION',
        ip,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ...(userId !== undefined ? { userId } : {}),
        ...(req.params?.id ? { targetId: req.params.id } : {})
      });
    }
  });

  next();
}

module.exports = { securityAuditMiddleware, writeSecurityLog };