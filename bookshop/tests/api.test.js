
const { test } = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.BOOKSHOP_BASE_URL || 'http://127.0.0.1:3001';

async function getJSON(path) {
    const response = await fetch(`${BASE_URL}${path}`, {
        signal: AbortSignal.timeout(5000)
    });

    assert.equal(response.status, 200);
    return response.json();
}

// API-01: Application availability
test('API-01: Application is available', async () => {
    const response = await fetch(BASE_URL, {
        signal: AbortSignal.timeout(5000)
    });

    assert.equal(response.status, 200);
    assert.match(
        response.headers.get('content-type') || '',
        /text\/html/
    );
});

// API-02: Book catalogue retrieval
test('API-02: Book catalogue is returned', async () => {
    const books = await getJSON('/api/books');

    assert.ok(Array.isArray(books));
    assert.ok(books.length > 0);
});

// API-03: Book data structure
test('API-03: Books contain valid required fields', async () => {
    const books = await getJSON('/api/books');

    assert.ok(books.length > 0);

    for (const book of books) {
        assert.ok(Number.isInteger(book.id));
        assert.equal(typeof book.title, 'string');
        assert.equal(typeof book.author, 'string');
        assert.equal(typeof book.price, 'number');
        assert.ok(book.title.trim().length > 0);
        assert.ok(book.author.trim().length > 0);
        assert.ok(Number.isFinite(book.price));
        assert.ok(book.price >= 0);
    }
});

// API-04: Book search
test('API-04: Search returns matching books', async () => {
    const data = await getJSON(
        '/api/books/search?q=Clean%20Code'
    );

    assert.equal(data.query, 'Clean Code');
    assert.ok(Array.isArray(data.results));
    assert.ok(
        data.results.some(book => book.title === 'Clean Code')
    );
});

// API-05: Search with no matching results
test('API-05: Unmatched search returns an empty array', async () => {
    const data = await getJSON(
        '/api/books/search?q=NonExistingBookXYZ123'
    );

    assert.equal(data.query, 'NonExistingBookXYZ123');
    assert.ok(Array.isArray(data.results));
    assert.equal(data.results.length, 0);
});


// API-06: Book reviews retrieval
test('API-06: Book reviews can be retrieved', async () => {
    const books = await getJSON('/api/books');

    assert.ok(books.length > 0);

    const bookId = books[0].id;
    const reviews = await getJSON(
        `/api/books/${bookId}/reviews`
    );

    assert.ok(Array.isArray(reviews));
});
