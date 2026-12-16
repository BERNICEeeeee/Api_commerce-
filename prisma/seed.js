const bcrypt = require('bcryptjs');
const db = require('../src/db.js');

function validateAccount({ name, email, password }, prefix) {
  if (!name || !email || typeof password !== 'string') {
    throw new Error(`${prefix}_NAME, ${prefix}_EMAIL et ${prefix}_PASSWORD doivent être configurés.`);
  }
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error(`${prefix}_PASSWORD doit contenir au moins 12 caractères et au maximum 72 octets.`);
  }
}

async function seedAccount(dbClient, account, prefix) {
  validateAccount(account, prefix);
  const { name, email, password, role } = account;
  const passwordHash = await bcrypt.hash(password, 10);
  return dbClient.user.upsert({
    where: { email },
    update: { name, password: passwordHash, role },
    create: { name, email, password: passwordHash, role }
  });
}

async function seedAccounts({ dbClient = db, env = process.env } = {}) {
  const admin = {
    name: env.ADMIN_NAME?.trim(),
    email: env.ADMIN_EMAIL?.trim(),
    password: env.ADMIN_PASSWORD,
    role: 'admin'
  };
  const user = {
    name: env.USER_NAME?.trim(),
    email: env.USER_EMAIL?.trim(),
    password: env.USER_PASSWORD,
    role: 'user'
  };

  validateAccount(admin, 'ADMIN');
  validateAccount(user, 'USER');

  if (admin.email === user.email) {
    throw new Error('ADMIN_EMAIL et USER_EMAIL doivent être différents.');
  }

  const [seededAdmin, seededUser] = await Promise.all([
    seedAccount(dbClient, admin, 'ADMIN'),
    seedAccount(dbClient, user, 'USER')
  ]);
  return { admin: seededAdmin, user: seededUser };
}

async function main() {
  try {
    const accounts = await seedAccounts();
    console.log(`Comptes initialisés : ${accounts.admin.email} (admin), ${accounts.user.email} (user)`);
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Échec de l’initialisation des comptes :', error.message);
    process.exitCode = 1;
  });
}

module.exports = { seedAccounts };
