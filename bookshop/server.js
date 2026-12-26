
const express = require('express');
const jwt = require('jsonwebtoken');
const argon2 = require('argon2');
const cookieParser = require('cookie-parser');
const initSqlJs = require('sql.js');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set and contain at least 32 characters.');
}

if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.');
}

// Security headers middleware
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );
  // Content Security Policy
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "script-src-attr 'none'",
      "style-src 'self'",
      "style-src-attr 'none'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'"
    ].join('; ')
  );
  next();
});

app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

let db;

function logSecurityEvent(event, req, details = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    event,
    method: req?.method || null,
    path: req?.originalUrl || null,
    ip: req?.ip || null,
    userId: req?.user?.id || null,
    role: req?.user?.role || null,
    ...details
  }));
}

function createRateLimiter({ windowMs, max, keyPrefix }) {
  const buckets = new Map();

  return (req, res, next) => {
    const key = `${keyPrefix}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const entry = buckets.get(key);

    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      logSecurityEvent('RATE_LIMIT_EXCEEDED', req, { keyPrefix });
      return res.status(429).json({
        error: 'Too many requests. Please try again later.'
      });
    }

    entry.count += 1;
    next();
  };
}

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'auth' });
const writeLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'write' });

function queryAll(sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

function runQuery(sql, params = []) {
  db.run(sql, params);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    address: user.address || ''
  };
}

function createAuthCookie(token, res) {
  res.cookie('bookshop_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 15 * 60 * 1000
  });
}

function authenticate(req, res, next) {
  const token =
    req.cookies?.bookshop_session ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null);

  if (!token) {
    logSecurityEvent('AUTH_MISSING_TOKEN', req);
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256']
    });
    next();
  } catch {
    logSecurityEvent('AUTH_INVALID_TOKEN', req);
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    logSecurityEvent('AUTHZ_DENIED', req, { requiredRole: 'admin' });
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}

function validPassword(password) {
  return typeof password === 'string' &&
    password.length >= 12 &&
    password.length <= 128;
}

async function initDatabase() {
  const SQL = await initSqlJs();
  db = new SQL.Database();

  db.run(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      address TEXT DEFAULT ''
    );

    CREATE TABLE books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      author TEXT,
      category TEXT,
      price REAL,
      stock INTEGER,
      description TEXT
    );

    CREATE TABLE reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER,
      author TEXT,
      rating INTEGER,
      comment TEXT
    );

    CREATE TABLE orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      items TEXT,
      total REAL,
      shipping_address TEXT,
      status TEXT
    );
  `);

  // Create the administrator using credentials supplied outside the source code.
  const adminHash = await argon2.hash(ADMIN_PASSWORD, {
    type: argon2.argon2id
  });

  runQuery(
    `INSERT INTO users (name, email, password, role, address)
     VALUES (?, ?, ?, 'admin', '')`,
    ['Administrator', ADMIN_EMAIL.toLowerCase().trim(), adminHash]
  );

  // Public catalogue data only. No default user passwords are seeded.
  db.run(`
    INSERT INTO books (title, author, category, price, stock, description) VALUES
      ('The Web Application Hacker''s Handbook', 'Dafydd Stuttard', 'Cybersecurity', 39.99, 14, 'Comprehensive guide to discovering and exploiting security flaws in modern web apps.'),
      ('Designing Data-Intensive Applications', 'Martin Kleppmann', 'Software Engineering', 44.50, 9, 'Deep dive into reliable, scalable, and maintainable data systems.'),
      ('Threat Modeling: Designing for Security', 'Adam Shostack', 'Cybersecurity', 34.00, 12, 'Practical frameworks including STRIDE and attack trees.'),
      ('Clean Code', 'Robert C. Martin', 'Programming', 29.99, 20, 'A handbook of agile software craftsmanship.'),
      ('The Phoenix Project', 'Gene Kim', 'DevOps', 24.99, 18, 'A novel about IT and DevOps.'),
      ('Neuromancer', 'William Gibson', 'Sci-Fi', 14.99, 25, 'Classic cyberpunk novel.')
  `);

  db.run(`
    INSERT INTO reviews (book_id, author, rating, comment) VALUES
      (1, 'Alice Reader', 5, 'Essential reading before starting any web penetration test!'),
      (3, 'Bob Buyer', 5, 'Great breakdown of STRIDE methodology for threat modelling.')
  `);
}

// Public catalogue
app.get('/api/books', (req, res) => {
  res.json(queryAll('SELECT * FROM books'));
});

app.get('/api/books/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length > 100) {
    return res.status(400).json({ error: 'Search query must be 100 characters or fewer' });
  }
  const results = queryAll(
    `SELECT * FROM books
     WHERE title LIKE ? OR author LIKE ? OR category LIKE ?`,
    [`%${q}%`, `%${q}%`, `%${q}%`]
  );
  res.json({ query: q, results });
});

app.get('/api/books/:id/reviews', (req, res) => {
  const bookId = Number(req.params.id);
  if (!Number.isInteger(bookId) || bookId < 1) {
    return res.status(400).json({ error: 'Invalid book ID' });
  }

  res.json(queryAll(
    'SELECT id, book_id, author, rating, comment FROM reviews WHERE book_id = ?',
    [bookId]
  ));
});

app.post('/api/books/:id/reviews', writeLimiter, (req, res) => {
  const bookId = Number(req.params.id);
  const { author = 'Anonymous', rating = 5, comment = '' } = req.body || {};
  const trimmedAuthor = typeof author === 'string' ? author.trim() : '';
  const trimmedComment = typeof comment === 'string' ? comment.trim() : '';
  const numericRating = Number(rating);

  if (
    !Number.isInteger(bookId) || bookId < 1 ||
    !trimmedAuthor || trimmedAuthor.length > 60 ||
    !trimmedComment || trimmedComment.length > 1000 ||
    !Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5
  ) {
    return res.status(400).json({
      error: 'Invalid review data (author 1–60 chars, comment 1–1000 chars, rating 1–5)'
    });
  }

  runQuery(
    'INSERT INTO reviews (book_id, author, rating, comment) VALUES (?, ?, ?, ?)',
    [bookId, trimmedAuthor, numericRating, trimmedComment]
  );

  res.status(201).json({ message: 'Review added' });
});

// Login: verify Argon2 hash and issue a short-lived JWT cookie.
app.post('/api/login', authLimiter,  async (req, res, next) => {
  try {
    const { email = '', password = '' } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: 'Email and password are required'
      });
    }

    const users = queryAll(
      'SELECT id, name, email, role, address, password FROM users WHERE email = ?',
      [email.toLowerCase().trim()]
    );

    if (
      !users.length ||
      !(await argon2.verify(users[0].password, password))
    ) {
      logSecurityEvent('LOGIN_FAILED', req, { email: email.toLowerCase().trim() });
      return res.status(401).json({
        error: 'Invalid credentials'
      });
    }

    const user = users[0];

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '15m' }
    );

    createAuthCookie(token, res);

    logSecurityEvent('LOGIN_SUCCESS', req, { userId: user.id, role: user.role });

    return res.json({
      user: publicUser(user)
    });

  } catch (error) {
    return next(error);
  }
});

// Get the currently authenticated user.
app.get('/api/me', authenticate, (req, res) => {
  const users = queryAll(
    'SELECT id, name, email, role, address FROM users WHERE id = ?',
    [req.user.id]
  );

  if (!users.length) return res.status(401).json({ error: 'User not found' });
  res.json({ user: publicUser(users[0]) });
});

// Logout by clearing the HttpOnly cookie.
app.post('/api/logout', (req, res) => {
  res.clearCookie('bookshop_session', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
  });
  res.json({ message: 'Logged out' });
});

// Public registration always creates a customer.
app.post('/api/register', authLimiter, async (req, res, next) => {
  const { name, email, password, address = '' } = req.body || {};

  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof address !== 'string' || address.length > 250 ||
      !validPassword(password)) {
    return res.status(400).json({
      error: 'Provide a valid name, email, address and password (12–128 characters)'
    });
  }

  try {
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id
    });

    runQuery(
      `INSERT INTO users (name, email, password, role, address)
       VALUES (?, ?, ?, 'customer', ?)`,
      [name.trim(), email.toLowerCase().trim(), passwordHash, address.trim()]
    );

    logSecurityEvent('REGISTER_SUCCESS', req, { email: email.toLowerCase().trim() });

    res.status(201).json({
      message: 'Account registered. You can now sign in.',
      assignedRole: 'customer'
    });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      logSecurityEvent('REGISTER_CONFLICT', req, { email: email.toLowerCase().trim() });
      return res.status(409).json({ error: 'Email is already registered' });
    }
    return next(error);
  }
});

// User directory: administrator only. Never return password hashes or addresses.
app.get('/api/users', authenticate, requireAdmin, (req, res) => {
  const users = queryAll(
    'SELECT id, name, email, role FROM users'
  );
  res.json(users);
});

// Orders: administrators can see all; customers can see only their own.
app.get('/api/orders', authenticate, (req, res) => {
  const orders = req.user.role === 'admin'
    ? queryAll('SELECT id, user_id, items, total, shipping_address, status FROM orders')
    : queryAll(
        `SELECT id, user_id, items, total, shipping_address, status
         FROM orders WHERE user_id = ?`,
        [req.user.id]
      );

  res.json(orders);
});

// Authenticated order creation with server-side price calculation and transactional stock checks.
app.post('/api/orders', authenticate, writeLimiter, (req, res, next) => {
  const { items, shipping_address = '' } = req.body || {};
  const trimmedAddress = typeof shipping_address === 'string' ? shipping_address.trim() : '';

  if (!trimmedAddress || trimmedAddress.length > 250) {
    return res.status(400).json({ error: 'Provide a valid shipping address (1-250 characters)' });
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    return res.status(400).json({ error: 'Order must contain between 1 and 50 line items' });
  }

  // Merge duplicate book IDs and validate quantities
  const requested = new Map();
  for (const item of items) {
    const bookId = Number(item?.bookId);
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(bookId) || bookId < 1 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return res.status(400).json({ error: 'Invalid book ID or quantity in order' });
    }
    requested.set(bookId, (requested.get(bookId) || 0) + quantity);
  }

  try {
    db.run('BEGIN TRANSACTION');

    let serverTotal = 0;
    const summaryParts = [];

    for (const [bookId, quantity] of requested.entries()) {
      const rows = queryAll('SELECT id, title, price, stock FROM books WHERE id = ?', [bookId]);
      if (!rows.length) {
        db.run('ROLLBACK');
        logSecurityEvent('ORDER_REJECTED', req, { reason: 'BOOK_NOT_FOUND', bookId });
        return res.status(404).json({ error: `Book #${bookId} not found` });
      }

      const book = rows[0];
      if (Number(book.stock) < quantity) {
        db.run('ROLLBACK');
        logSecurityEvent('ORDER_REJECTED', req, {
          reason: 'INSUFFICIENT_STOCK',
          bookId,
          requested: quantity,
          available: book.stock
        });
        return res.status(409).json({ error: `Insufficient stock for ${book.title}` });
      }

      serverTotal += Number(book.price) * quantity;
      summaryParts.push(`${book.title} (x${quantity})`);
      runQuery('UPDATE books SET stock = stock - ? WHERE id = ?', [quantity, bookId]);
    }

    const roundedTotal = Number(serverTotal.toFixed(2));
    const itemsSummary = summaryParts.join(', ');

    runQuery(
      `INSERT INTO orders (user_id, items, total, shipping_address, status)
       VALUES (?, ?, ?, ?, 'Processing')`,
      [req.user.id, itemsSummary, roundedTotal, trimmedAddress]
    );

    const created = queryAll('SELECT last_insert_rowid() AS id');
    db.run('COMMIT');

    logSecurityEvent('ORDER_CREATED', req, {
      orderId: created[0]?.id || null,
      itemCount: requested.size,
      total: roundedTotal
    });

    return res.status(201).json({
      message: 'Order placed successfully',
      orderId: created[0]?.id || null,
      total: roundedTotal,
      items: itemsSummary
    });
  } catch (error) {
    try { db.run('ROLLBACK'); } catch {}
    return next(error);
  }
});

// Return a consistent JSON response for unknown API endpoints.
app.use('/api', (req, res) => {
  return res.status(404).json({
    error: 'API endpoint not found'
  });
});

// Centralised secure error handling middleware.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Malformed JSON request.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON request body'
    });
  }

  // Request exceeds the configured body size limit.
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Request body is too large'
    });
  }

  // Unsupported request encoding or character set.
  if (
    err.type === 'encoding.unsupported' ||
    err.type === 'charset.unsupported'
  ) {
    return res.status(415).json({
      error: 'Unsupported request encoding'
    });
  }

  // Avoid exposing internal errors or sensitive request data.
  console.error('Unexpected request error');

  return res.status(500).json({
    error: 'An unexpected server error occurred'
  });
});
initDatabase()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Bookshop running on port ${PORT}`);
    });
  })
  .catch(error => {
    console.error('Database initialisation failed:', error.message);
    process.exit(1);
  });
