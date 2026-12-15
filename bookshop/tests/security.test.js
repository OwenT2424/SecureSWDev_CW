const { test } = require('node:test');
const assert = require('node:assert/strict');

const BASE_URL = process.env.BOOKSHOP_BASE_URL || 'http://127.0.0.1:3001';

const ISOLATED_URL = process.env.BOOKSHOP_ISOLATED_URL || 'http://127.0.0.1:3002';
// SEC-01: Unauthenticated user data access
test('SEC-01: User data requires authentication', async () => {
    const response = await fetch(`${BASE_URL}/api/users`);

    assert.ok(
        [401, 403].includes(response.status),
        `Expected 401 or 403, received ${response.status}`
    );
});

// SEC-02: Unauthenticated order access
test('SEC-02: Order data requires authentication', async () => {
    const response = await fetch(`${BASE_URL}/api/orders`);

    assert.ok(
        [401, 403].includes(response.status),
        `Expected 401 or 403, received ${response.status}`
    );
});

// SEC-03: Invalid JWT rejection
test('SEC-03: Invalid authentication token is rejected', async () => {
    const response = await fetch(`${BASE_URL}/api/orders`, {
        headers: {
            Authorization: 'Bearer invalid-test-token'
        }
    });

    assert.ok(
        [401, 403].includes(response.status),
        `Expected 401 or 403, received ${response.status}`
    );
});
// SEC-04: HTTP security headers
test('SEC-04: Essential security headers are present', async () => {
    const response = await fetch(BASE_URL);

    assert.equal(response.status, 200);

    const requiredHeaders = [
        'content-security-policy',
        'x-content-type-options',
        'x-frame-options'
    ];

    const missingHeaders = requiredHeaders.filter(
        header => !response.headers.has(header)
    );

    assert.equal(
        missingHeaders.length,
        0,
        `Missing security headers: ${missingHeaders.join(', ')}`
    );
});

// SEC-05: CORS policy validation
test('SEC-05: Untrusted origins are not permitted', async () => {
    const response = await fetch(`${BASE_URL}/api/books`, {
        headers: {
            Origin: 'https://untrusted.example'
        }
    });

    assert.equal(response.status, 200);

    const allowedOrigin = response.headers.get(
        'access-control-allow-origin'
    );

    assert.ok(
        allowedOrigin !== '*' &&
        allowedOrigin !== 'https://untrusted.example',
        `Unsafe CORS policy: ${allowedOrigin}`
    );
});
// SEC-06: Server-side input validation
test('SEC-06: Invalid login input is rejected safely', async () => {
    const response = await fetch(`${BASE_URL}/api/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            email: '',
            password: ''
        })
    });

    assert.ok(
        [400, 401, 422].includes(response.status),
        `Unexpected status for invalid input: ${response.status}`
    );
});

// SEC-07: Secure error handling
test('SEC-07: Malformed requests do not expose internal errors', async () => {
    const response = await fetch(`${BASE_URL}/api/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: '{"email":'
    });

    assert.equal(response.status, 400);

    const body = await response.text();

    assert.doesNotMatch(
        body,
        /SyntaxError|node_modules|stack trace|\/app\/|at\s+\S+\s*\(/i,
        'Internal implementation details were exposed'
    );
});
// SEC-08: Order input validation in an isolated environment
test('SEC-08: Invalid order data is rejected', async () => {
    const response = await fetch(`${ISOLATED_URL}/api/orders`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            items: [],
            shipping_address: ''
        })
    });

    assert.ok(
        [400, 401, 403, 422].includes(response.status),
        `Expected a controlled rejection, received ${response.status}`
    );
});