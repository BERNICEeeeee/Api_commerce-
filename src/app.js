require('dotenv').config();

const { securityAuditMiddleware } = require('./middleware/securityLogger.js');
const crypto = require('node:crypto');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');
const fs = require('node:fs');
const path = require('node:path');

const authRoutes = require('./routes/auth.routes.js');
const usersRoutes = require('./routes/users.routes.js');
const produitsRoutes = require('./routes/produits.routes.js');
const panierRoutes = require('./routes/panier.routes.js');
const commentsRoutes = require('./routes/comments.routes.js');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler.js');
const { csrfProtection } = require('./middleware/csrf.js');

// nosemgrep: javascript.express.security.audit.express-check-csurf-middleware-usage.express-check-csurf-middleware-usage -- CSRF is enforced by the custom middleware applied immediately below.
const app = express();
app.disable('x-powered-by');
app.set('json escape', true);

const API_CONTENT_SECURITY_POLICY =
  "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
const SWAGGER_INLINE_STYLE_HASH = "'sha256-RL3ie0nH+Lzz2YNqQN83mnU0J1ot4QL7b99vMdIX99w='";

app.use((req, res, next) => {
  const isSwaggerPage = req.path === '/docs' || req.path.startsWith('/docs/');
  const cspNonce = crypto.randomBytes(16).toString('base64');
  res.locals.cspNonce = cspNonce;
  res.setHeader(
    'Content-Security-Policy',
    isSwaggerPage
      ? `default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'nonce-${cspNonce}' ${SWAGGER_INLINE_STYLE_HASH}; style-src-attr 'none'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'`
      : API_CONTENT_SECURITY_POLICY
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=()');
  next();
});

app.use(csrfProtection);
app.use(express.json());

const openapi = YAML.parse(
  fs.readFileSync(path.join(__dirname, '..', 'docs', 'openapi.yaml'), 'utf8')
);

const swaggerRequestInterceptor = async (request) => {
  request.credentials = 'include';

  const method = (request.method || 'GET').toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return request;

  const manualMode = new URLSearchParams(window.location.search).get('csrf') === 'manual';
  if (manualMode) {
    request.headers = request.headers || {};
    delete request.headers['X-CSRF-Token'];
    delete request.headers['x-csrf-token'];
    return request;
  }

  const csrfResponse = await fetch(`${window.location.origin}/auth/csrf`, {
    credentials: 'include',
    cache: 'no-store'
  });
  if (!csrfResponse.ok) {
    throw new Error(`Impossible d'obtenir le jeton CSRF : HTTP ${csrfResponse.status}`);
  }

  const { csrfToken } = await csrfResponse.json();
  if (!csrfToken) {
    throw new Error('La réponse CSRF ne contient pas de jeton.');
  }

  request.headers = request.headers || {};
  request.headers['X-CSRF-Token'] = csrfToken;
  return request;
};

app.get('/', (req, res) => res.redirect('/docs'));
app.get('/docs/csrf-test', (_req, res) => res.redirect('/docs/?csrf=manual'));
const swaggerHtml = swaggerUi.generateHTML(openapi, {
  customCss: '.swagger-ui-sprite { position: absolute; width: 0; height: 0; }',
  swaggerOptions: {
    requestInterceptor: swaggerRequestInterceptor
  }
});

app.use('/docs', swaggerUi.serve, (req, res, next) => {
  if (req.path !== '/') return next();

  const html = swaggerHtml
    .replace(/<style>/gu, `<style nonce="${res.locals.cspNonce}">`)
    .replace('style="position:absolute;width:0;height:0"', 'class="swagger-ui-sprite"');
  res.type('html').send(html);
});
app.get('/openapi.json', (req, res) => res.json(openapi));
app.use(securityAuditMiddleware);

app.use('/auth', authRoutes);
app.use('/users', usersRoutes);
app.use('/produits', produitsRoutes);
app.use('/panier', panierRoutes);
app.use('/comments', commentsRoutes);
app.use('/auth', authRoutes);
app.use('/users', usersRoutes);
app.use('/produits', produitsRoutes);
app.use('/panier', panierRoutes);
app.use('/comments', commentsRoutes);

// 404 puis gestionnaire d'erreurs centralisé (toujours en dernier)
app.get('/privacy', (_req, res) => {
  res.type('html').send(`
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8" />
      <title>Politique de confidentialité</title>
    </head>
    <body>
      <h1>Politique de confidentialité</h1>
      <h2>1. Finalités</h2>
      <p>Gestion des comptes clients, authentification, sécurité (2FA) et traitement des commandes e-commerce.</p>
      <h2>2. Base légale</h2>
      <p>Exécution du contrat de vente, respect d'obligations légales et intérêt légitime de sécurité.</p>
      <h2>3. Durées de conservation</h2>
      <p>Données de compte conservées pendant la durée d'activité puis archivées selon les obligations légales ; logs techniques limités dans le temps.</p>
      <h2>4. Vos droits</h2>
      <p>Droit d'accès, de rectification, d'effacement, d'opposition, de limitation et de portabilité de vos données.</p>
      <h2>5. Contact</h2>
      <p>Contact confidentialité : privacy@exemple-ecommerce.local</p>
    </body>
    </html>
  `);
});
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;