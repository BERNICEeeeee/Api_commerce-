jest.mock('../db.js', () => ({
  revokedToken: {
    findUnique: jest.fn()
  },
  user: {
    findUnique: jest.fn()
  },
  product: {
    findUnique: jest.fn()
  },
  order: {
    findFirst: jest.fn(),
    create: jest.fn()
  }
}));
jest.mock('../models/Comment', () => ({
  create: jest.fn()
}));

const jwt = require('jsonwebtoken');
const db = require('../db.js');
const Comment = require('../models/Comment');
const app = require('../app.js');
const { getCsrfHeaders } = require('../controllers/csrf-test-helper.js');

describe('authorization verification fails closed', () => {
  let server;
  let baseUrl;
  let errorLog;
  let warningLog;

  const sessionCookie = () => {
    const token = jwt.sign(
      { id: 101, role: 'user' },
      process.env.JWT_SECRET,
      {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
        jwtid: 'fail-closed-test',
        expiresIn: '1h'
      }
    );
    return `session=${encodeURIComponent(token)}`;
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    process.env.JWT_ISSUER = 'e-commerce';
    process.env.JWT_AUDIENCE = 'e-commerce-api';

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
    warningLog = jest.spyOn(console, 'warn').mockImplementation(() => {});
    db.revokedToken.findUnique.mockResolvedValue(null);
    db.user.findUnique.mockResolvedValue({ id: 101, role: 'user' });
    Comment.create.mockResolvedValue({});
  });

  afterEach(() => {
    errorLog.mockRestore();
    warningLog.mockRestore();
  });

  it('rejects and logs a token verification exception', async () => {
    const response = await fetch(`${baseUrl}/panier`, {
      headers: { Cookie: 'session=not-a-jwt' }
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ erreur: 'Token invalide' });
    expect(db.revokedToken.findUnique).not.toHaveBeenCalled();
    expect(db.user.findUnique).not.toHaveBeenCalled();
    expect(db.order.findFirst).not.toHaveBeenCalled();
    expect(warningLog).toHaveBeenCalledWith(
      '[AUTH_TOKEN_VERIFICATION_FAILED]',
      { errorName: 'JsonWebTokenError' }
    );
  });

  it.each([
    ['revocation lookup', () => db.revokedToken.findUnique],
    ['current-user lookup', () => db.user.findUnique]
  ])('refuses the protected route when the %s fails', async (_check, failingLookup) => {
    const databaseError = new Error('database connection unavailable');
    failingLookup().mockRejectedValue(databaseError);

    const response = await fetch(`${baseUrl}/panier`, {
      headers: { Cookie: sessionCookie() }
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      erreur: 'Vérification d’accès indisponible.'
    });
    expect(db.order.findFirst).not.toHaveBeenCalled();
    expect(db.order.create).not.toHaveBeenCalled();
    expect(errorLog).toHaveBeenCalledWith('[AUTHORIZATION_CHECK_FAILED]', databaseError);
  });

  it('logs a failed user authorization check while adding a comment and returns a generic error', async () => {
    const databaseError = new Error('database connection unavailable');
    db.user.findUnique
      .mockResolvedValueOnce({ id: 101, role: 'user' })
      .mockRejectedValueOnce(databaseError);

    const response = await fetch(`${baseUrl}/comments/42`, {
      method: 'POST',
      headers: await getCsrfHeaders(baseUrl, {
        Cookie: sessionCookie(),
        'Content-Type': 'application/json'
      }),
      body: JSON.stringify({ content: 'Great product', rating: 5 })
    });

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toBe('Une erreur inattendue est survenue. Veuillez réessayer plus tard.');
    expect(body.error).not.toContain('database connection unavailable');
    expect(errorLog).toHaveBeenCalledWith(
      'Request failed',
      expect.objectContaining({ error: expect.objectContaining({ message: databaseError.message }) })
    );
    expect(Comment.create).not.toHaveBeenCalled();
  });
});
