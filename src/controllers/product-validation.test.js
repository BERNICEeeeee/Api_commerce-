jest.mock('../db.js', () => ({
  user: {
    findUnique: jest.fn()
  },
  revokedToken: {
    findUnique: jest.fn()
  },
  product: {
    create: jest.fn(),
    findUnique: jest.fn()
  },
  order: {
    findFirst: jest.fn(),
    create: jest.fn()
  },
  orderItem: {
    create: jest.fn(),
    update: jest.fn(),
    findFirst: jest.fn()
  }
}));

const jwt = require('jsonwebtoken');
const db = require('../db.js');
const app = require('../app.js');
const { getCsrfHeaders } = require('./csrf-test-helper.js');

describe('product financial data and cart stock validation', () => {
  let server;
  let baseUrl;
  let sessionCookie;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'product-validation-test-secret';
    process.env.JWT_ISSUER = 'e-commerce';
    process.env.JWT_AUDIENCE = 'e-commerce-api';
    const token = jwt.sign(
      { id: 8, role: 'user' },
      process.env.JWT_SECRET,
      {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
        jwtid: 'product-validation-user',
        expiresIn: '1h'
      }
    );
    sessionCookie = `session=${encodeURIComponent(token)}`;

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
    db.user.findUnique.mockResolvedValue({
      id: 8,
      role: 'user',
      banned: false
    });
    db.revokedToken.findUnique.mockResolvedValue(null);
    db.product.create.mockImplementation(async ({ data }) => ({ id: 12, ...data }));
    db.product.findUnique.mockResolvedValue({ id: 12, price: 10, stock: 5 });
    db.order.findFirst.mockResolvedValue(null);
    db.order.create.mockResolvedValue({ id: 30, items: [] });
    db.orderItem.create.mockImplementation(async ({ data }) => ({ id: 40, ...data }));
  });

  const sendProduct = async (body) => {
    const headers = await getCsrfHeaders(baseUrl, {
      Cookie: sessionCookie,
      'Content-Type': 'application/json'
    });
    return fetch(`${baseUrl}/produits/ajouter`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
  };

  const addToCart = async (productId, body) => {
    const headers = await getCsrfHeaders(baseUrl, {
      Cookie: sessionCookie,
      'Content-Type': 'application/json'
    });
    return fetch(`${baseUrl}/panier/ajouter/${productId}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
  };

  const updateCart = async (itemId, body) => {
    const headers = await getCsrfHeaders(baseUrl, {
      Cookie: sessionCookie,
      'Content-Type': 'application/json'
    });
    return fetch(`${baseUrl}/panier/modifier/${itemId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body)
    });
  };

  it.each([
    ['negative price', { name: 'Promo', price: -500, stock: 2 }],
    ['zero price', { name: 'Promo', price: 0, stock: 2 }],
    ['excessive price', { name: 'Promo', price: 100001, stock: 2 }],
    ['negative stock', { name: 'Promo', price: 10, stock: -3 }],
    ['fractional stock', { name: 'Promo', price: 10, stock: 1.5 }],
    ['JavaScript image URL', { name: 'Promo', price: 10, imageUrl: 'javascript:alert(1)' }],
    ['HTTP image URL', { name: 'Promo', price: 10, imageUrl: 'http://example.test/image.jpg' }],
    ['credentialed HTTPS image URL', { name: 'Promo', price: 10, imageUrl: 'https://user:pass@example.test/image.jpg' }],
    ['unknown field', { name: 'Promo', price: 10, vendeurId: 99 }]
  ])('rejects invalid product input: %s', async (_label, body) => {
    const response = await sendProduct(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ erreur: 'Produit invalide.' });
    expect(db.product.create).not.toHaveBeenCalled();
  });

  it('coerces form-style numeric values and accepts only positive prices and HTTPS image URLs', async () => {
    const response = await sendProduct({
      name: '  Écran  ',
      price: '125.50',
      stock: '3',
      imageUrl: 'https://images.example.test/photo.png'
    });

    expect(response.status).toBe(201);
    expect(db.product.create).toHaveBeenCalledWith({
      data: {
        name: 'Écran',
        description: null,
        price: 125.5,
        stock: 3,
        imageUrl: 'https://images.example.test/photo.png',
        vendeurId: 8
      }
    });
  });

  it('rejects adding more items than stock without creating a pending order', async () => {
    const response = await addToCart(12, { quantity: 6 });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ erreur: 'Stock insuffisant.' });
    expect(db.order.create).not.toHaveBeenCalled();
    expect(db.orderItem.create).not.toHaveBeenCalled();
  });

  it('counts items already in the cart when checking available stock', async () => {
    db.order.findFirst.mockResolvedValue({
      id: 30,
      items: [{ id: 40, productId: 12, quantity: 4 }]
    });

    const response = await addToCart(12, { quantity: 2 });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ erreur: 'Stock insuffisant.' });
    expect(db.orderItem.update).not.toHaveBeenCalled();
  });

  it('rejects a corrupt non-positive product price before adding it to a cart', async () => {
    db.product.findUnique.mockResolvedValue({ id: 12, price: -500, stock: 5 });

    const response = await addToCart(12, { quantity: 1 });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ erreur: 'Produit indisponible : prix invalide.' });
    expect(db.order.create).not.toHaveBeenCalled();
    expect(db.orderItem.create).not.toHaveBeenCalled();
  });

  it('also prevents changing an existing cart line beyond stock', async () => {
    db.orderItem.findFirst.mockResolvedValue({
      id: 40,
      productId: 12,
      quantity: 1
    });

    const response = await updateCart(40, { quantity: 6 });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ erreur: 'Stock insuffisant.' });
    expect(db.orderItem.update).not.toHaveBeenCalled();
  });
});
