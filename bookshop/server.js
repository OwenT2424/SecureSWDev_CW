const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const initSqlJs = require('sql.js');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// VULNERABILITY (A04 / A07): Weak hardcoded JWT secret and no token expiration
const JWT_SECRET = 'bookshop-secret-key-123';

// VULNERABILITY (A02): Overly permissive wildcard CORS and missing security headers
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db;

function md5(text) {
  return crypto.createHash('md5').update(text).digest('hex');
}

function queryAll(sql) {
  const result = db.exec(sql);
  if (!result.length) return [];
  const { columns, values } = result[0];
  return values.map((row) =>
    Object.fromEntries(columns.map((col, idx) => [col, row[idx]]))
  );
}

async function initDatabase() {
  const SQL = await initSqlJs();
  db = new SQL.Database();

  db.run(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT UNIQUE,
      password TEXT,
      role TEXT DEFAULT 'customer',
      address TEXT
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

  // Seed users (VULNERABILITY A04: Passwords hashed with weak MD5)
  db.run(
    `INSERT INTO users (name, email, password, role, address) VALUES
      ('Admin Librarian', 'admin@bookshop.local', '${md5('admin123')}', 'admin', '1 Server Room, London'),
      ('Alice Reader', 'alice@bookshop.local', '${md5('password123')}', 'customer', '221B Baker Street, London'),
      ('Bob Buyer', 'bob@bookshop.local', '${md5('qwerty')}', 'customer', '42 Tech Park, Manchester')`
  );

  // Seed books
  db.run(`
    INSERT INTO books (title, author, category, price, stock, description) VALUES
      ('The Web Application Hacker''s Handbook', 'Dafydd Stuttard', 'Cybersecurity', 39.99, 14, 'Comprehensive guide to discovering and exploiting security flaws in modern web apps.'),
      ('Designing Data-Intensive Applications', 'Martin Kleppmann', 'Software Engineering', 44.50, 9, 'Deep dive into the principles behind reliable, scalable, and maintainable data systems.'),
      ('Threat Modeling: Designing for Security', 'Adam Shostack', 'Cybersecurity', 34.00, 12, 'Practical frameworks including STRIDE and attack trees for system architects.'),
      ('Clean Code', 'Robert C. Martin', 'Programming', 29.99, 20, 'A handbook of agile software craftsmanship and maintainable code practices.'),
      ('The Phoenix Project', 'Gene Kim', 'DevOps', 24.99, 18, 'A novel about IT, DevOps, and helping your business win.'),
      ('Neuromancer', 'William Gibson', 'Sci-Fi', 14.99, 25, 'Classic cyberpunk novel that coined cyberspace and inspired modern security culture.')
  `);

  // Seed reviews
  db.run(`
    INSERT INTO reviews (book_id, author, rating, comment) VALUES
      (1, 'Alice Reader', 5, 'Essential reading before starting any web penetration test!'),
      (3, 'Bob Buyer', 5, 'Great breakdown of STRIDE methodology for threat modelling.')
  `);

  // Seed sensitive orders
  db.run(`
    INSERT INTO orders (user_id, items, total, shipping_address, status) VALUES
      (1, 'Threat Modeling: Designing for Security (x1)', 34.00, '1 Server Room, London', 'Delivered'),
      (2, 'The Web Application Hacker''s Handbook (x1)', 39.99, '221B Baker Street, London', 'Dispatched'),
      (3, 'Clean Code (x2)', 59.98, '42 Tech Park, Manchester', 'Processing')
  `);
}

// --- API ENDPOINTS ---

// 1. Get all books
app.get('/api/books', (req, res) => {
  const books = queryAll('SELECT * FROM books');
  res.json(books);
});

// 2. Search books
// VULNERABILITY (A05 Injection): Unsanitized string concatenation allows SQL Injection
app.get('/api/books/search', (req, res, next) => {
  try {
    const q = req.query.q || '';
    const sql = `SELECT * FROM books WHERE title LIKE '%${q}%' OR author LIKE '%${q}%' OR category LIKE '%${q}%'`;
    const results = queryAll(sql);
    res.json({ query: q, results });
  } catch (err) {
    next(err);
  }
});

// 3. Get & Post book reviews
app.get('/api/books/:id/reviews', (req, res) => {
  const reviews = queryAll(`SELECT * FROM reviews WHERE book_id = ${Number(req.params.id)}`);
  res.json(reviews);
});

// VULNERABILITY (A05 Stored XSS): Stores raw HTML/JS payloads without sanitization
app.post('/api/books/:id/reviews', (req, res, next) => {
  try {
    const bookId = Number(req.params.id);
    const { author = 'Anonymous', rating = 5, comment = '' } = req.body;
    const escapedAuthor = author.replace(/'/g, "''");
    const escapedComment = comment.replace(/'/g, "''");
    db.run(
      `INSERT INTO reviews (book_id, author, rating, comment) VALUES (${bookId}, '${escapedAuthor}', ${Number(rating)}, '${escapedComment}')`
    );
    res.status(201).json({ message: 'Review added' });
  } catch (err) {
    next(err);
  }
});

// 4. Authentication (Login)
// VULNERABILITY (A05 SQL Injection & A07 Auth Failures): Bypassable via "' OR 1=1 --"
app.post('/api/login', (req, res, next) => {
  try {
    const { email = '', password = '' } = req.body;
    const hashed = md5(password);
    const sql = `SELECT id, name, email, role, address FROM users WHERE email = '${email}' AND password = '${hashed}'`;
    const users = queryAll(sql);

    if (!users.length) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = users[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET
    );
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

// 5. Registration
// VULNERABILITY (A01 Broken Access Control / Mass Assignment): Accepts user-supplied "role"
app.post('/api/register', (req, res, next) => {
  try {
    const { name, email, password, role = 'customer', address = '' } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    const sql = `INSERT INTO users (name, email, password, role, address) VALUES ('${name.replace(/'/g, "''")}', '${email.replace(/'/g, "''")}', '${md5(password)}', '${role.replace(/'/g, "''")}', '${address.replace(/'/g, "''")}')`;
    db.run(sql);
    res.status(201).json({ message: 'User registered', assignedRole: role });
  } catch (err) {
    next(err);
  }
});

// 6. Unauthenticated Sensitive API Endpoints
// VULNERABILITY (A01 Broken Access Control): Exposes all user records & MD5 hashes without auth
app.get('/api/users', (req, res) => {
  const users = queryAll('SELECT id, name, email, role, password, address FROM users');
  res.json(users);
});

// VULNERABILITY (A01 BOLA / IDOR): Exposes all customer orders & addresses without auth
app.get('/api/orders', (req, res) => {
  const orders = queryAll('SELECT * FROM orders');
  res.json(orders);
});

// 7. Checkout / Create Order
app.post('/api/orders', (req, res, next) => {
  try {
    const { user_id = 2, items, total, shipping_address = 'Unknown Address' } = req.body;
    db.run(
      `INSERT INTO orders (user_id, items, total, shipping_address, status) VALUES (${Number(user_id)}, '${String(items).replace(/'/g, "''")}', ${Number(total)}, '${String(shipping_address).replace(/'/g, "''")}', 'Processing')`
    );
    res.status(201).json({ message: 'Order placed successfully' });
  } catch (err) {
    next(err);
  }
});

// VULNERABILITY (A02 / A10): Verbose stack trace exposure in error responses
app.use((err, req, res, next) => {
  res.status(500).json({
    error: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

initDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bookshop running on http://127.0.0.1:${PORT}`);
  });
});