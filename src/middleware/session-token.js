const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { SESSION_TTL_SECONDS } = require('./session-cookie.js');

const secret = () => process.env.JWT_SECRET || 'dev-secret';
const issuer = () => process.env.JWT_ISSUER || 'e-commerce';
const audience = () => process.env.JWT_AUDIENCE || 'e-commerce-api';

const createSessionToken = (user, additionalClaims = {}) => {
  const claims = {
    id: user.id,
    email: user.email,
    role: user.role,
    ...additionalClaims
  };

  if (user.passwordChangedAt) {
    claims.iat = Math.max(
      Math.floor(Date.now() / 1000),
      Math.ceil(new Date(user.passwordChangedAt).getTime() / 1000)
    );
  }

  return jwt.sign(claims, secret(), {
    issuer: issuer(),
    audience: audience(),
    expiresIn: SESSION_TTL_SECONDS,
    jwtid: crypto.randomUUID()
  });
};

module.exports = { createSessionToken };
