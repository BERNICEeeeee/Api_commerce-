jest.mock('../src/db.js', () => ({
  $disconnect: jest.fn(),
  user: {
    upsert: jest.fn()
  }
}));

const bcrypt = require('bcryptjs');
const db = require('../src/db.js');
const { seedAccounts } = require('./seed.js');

const credentials = {
  ADMIN_NAME: 'admin',
  ADMIN_EMAIL: 'admin123456',
  ADMIN_PASSWORD: 'admin-strong-password',
  USER_NAME: 'user',
  USER_EMAIL: 'user123',
  USER_PASSWORD: 'user-strong-password'
};

describe('account seed', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.user.upsert.mockImplementation(async ({ where, create }) => ({
      id: where.email === credentials.ADMIN_EMAIL ? 1 : 2,
      ...create
    }));
  });

  it('creates a configured admin and a regular user with bcrypt password hashes', async () => {
    await seedAccounts({ env: credentials });

    expect(db.user.upsert).toHaveBeenCalledTimes(2);
    for (const [args] of db.user.upsert.mock.calls) {
      const { create, update, where } = args;
      const isAdmin = create.role === 'admin';
      const email = isAdmin ? credentials.ADMIN_EMAIL : credentials.USER_EMAIL;
      const name = isAdmin ? credentials.ADMIN_NAME : credentials.USER_NAME;
      const password = isAdmin ? credentials.ADMIN_PASSWORD : credentials.USER_PASSWORD;

      expect(where).toEqual({ email });
      expect(create).toMatchObject({ name, email, role: isAdmin ? 'admin' : 'user' });
      expect(update).toMatchObject({ name, role: isAdmin ? 'admin' : 'user' });
      expect(await bcrypt.compare(password, create.password)).toBe(true);
      expect(create.password).not.toBe(password);
      expect(await bcrypt.compare(password, update.password)).toBe(true);
    }
  });

  it('rejects missing credentials before querying the database', async () => {
    await expect(seedAccounts({ env: {} })).rejects.toThrow(
      'ADMIN_NAME, ADMIN_EMAIL et ADMIN_PASSWORD doivent être configurés.'
    );
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('rejects a short password before querying the database', async () => {
    await expect(seedAccounts({
      env: { ...credentials, USER_PASSWORD: 'short' }
    })).rejects.toThrow('USER_PASSWORD doit contenir au moins 12 caractères et au maximum 72 octets.');
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('rejects using the same login for both accounts', async () => {
    await expect(seedAccounts({
      env: { ...credentials, USER_EMAIL: credentials.ADMIN_EMAIL }
    })).rejects.toThrow('ADMIN_EMAIL et USER_EMAIL doivent être différents.');
    expect(db.user.upsert).not.toHaveBeenCalled();
  });
});
