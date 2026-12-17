jest.mock('../db.js', () => ({
  user: {
    findUnique: jest.fn(),
    update: jest.fn()
  },
  revokedToken: {
    findUnique: jest.fn()
  }
}));

jest.mock('./totp.controller.js', () => ({
  ...jest.requireActual('./totp.controller.js'),
  verifyTotpOrRecoveryCode: jest.fn()
}));

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db.js');
const { verifyTotpOrRecoveryCode } = require('./totp.controller.js');
const app = require('../app.js');
const { getCsrfHeaders } = require('./csrf-test-helper.js');

describe('credential changes require reauthentication and revoke old sessions', () => {
  let server;
  let baseUrl;
  let user;
  let originalSession;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'credential-change-test-secret';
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

  beforeEach(async () => {
    jest.clearAllMocks();
    user = {
      id: 21,
      email: 'owner@example.test',
      name: 'Owner',
      role: 'user',
      password: await bcrypt.hash('current-password', 10),
      passwordChangedAt: null,
      totpEnabled: false,
      totpSecret: null
    };
    db.revokedToken.findUnique.mockResolvedValue(null);
    db.user.findUnique.mockImplementation(async ({ where, select }) => {
      if (where.id !== user.id) return null;
      if (select?.password) return { ...user };
      if (select?.role) {
        return {
          id: user.id,
          role: user.role,
          passwordChangedAt: user.passwordChangedAt
        };
      }
      return { ...user };
    });
    db.user.update.mockImplementation(async ({ data }) => Object.assign(user, data));
    verifyTotpOrRecoveryCode.mockResolvedValue(true);

    const oldToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role, iat: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET,
      {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
        jwtid: `old-credential-session-${Date.now()}`,
        expiresIn: '1h'
      }
    );
    originalSession = `session=${encodeURIComponent(oldToken)}`;
  });

  const patchProfile = async (body, cookie = originalSession) => {
    const headers = await getCsrfHeaders(baseUrl, {
      Cookie: cookie,
      'Content-Type': 'application/json'
    });
    return fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body)
    });
  };

  it('requires the current password to change email or password', async () => {
    const emailResponse = await patchProfile({ email: 'new@example.test' });
    const passwordResponse = await patchProfile({ password: 'a-new-valid-password' });

    expect(emailResponse.status).toBe(401);
    expect(await emailResponse.json()).toEqual({ erreur: 'Mot de passe actuel requis.' });
    expect(passwordResponse.status).toBe(401);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('checks the current password, updates credentials, and replaces the session', async () => {
    const response = await patchProfile({
      email: 'new@example.test',
      password: 'a-new-valid-password',
      currentPassword: 'current-password'
    });

    expect(response.status).toBe(200);
    expect(user.email).toBe('new@example.test');
    expect(user.password).not.toBe('a-new-valid-password');
    expect(await bcrypt.compare('a-new-valid-password', user.password)).toBe(true);
    expect(user.passwordChangedAt).toBeInstanceOf(Date);
    expect(response.headers.get('set-cookie')).toContain('session=');
    const responseBody = await response.json();
    expect(responseBody.user.password).toBeUndefined();
    expect(responseBody.user.passwordChangedAt).toBeUndefined();

    const newSession = response.headers.get('set-cookie').split(';', 1)[0];
    const oldSessionProfile = await fetch(`${baseUrl}/users/me`, {
      headers: { Cookie: originalSession }
    });
    const newSessionProfile = await fetch(`${baseUrl}/users/me`, {
      headers: { Cookie: newSession }
    });

    expect(oldSessionProfile.status).toBe(401);
    expect(newSessionProfile.status).toBe(200);
  });

  it('requires and validates a second factor for credential changes when MFA is enabled', async () => {
    user.totpEnabled = true;
    verifyTotpOrRecoveryCode.mockResolvedValueOnce(false);

    const noFactor = await patchProfile({
      password: 'a-new-valid-password',
      currentPassword: 'current-password'
    });
    expect(noFactor.status).toBe(401);
    expect(db.user.update).not.toHaveBeenCalled();

    const validFactor = await patchProfile({
      password: 'a-new-valid-password',
      currentPassword: 'current-password',
      totpCode: '123456'
    });
    expect(validFactor.status).toBe(200);
    expect(verifyTotpOrRecoveryCode).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: user.id, totpEnabled: true }),
      { totpCode: '123456', recoveryCode: undefined }
    );
  });

  it('allows ordinary profile changes without asking for the current password', async () => {
    const response = await patchProfile({ name: 'New Name' });

    expect(response.status).toBe(200);
    expect(user.name).toBe('New Name');
    expect(user.passwordChangedAt).toBeNull();
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(db.user.findUnique).toHaveBeenCalledTimes(1);
  });
});
