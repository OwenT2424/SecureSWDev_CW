# Bookshop Automated Security Testing

## 1. Overview

This automated security test suite was developed by Nilay Oral
as part of the Secure Software Development coursework.

The suite evaluates selected security requirements and supports
repeatable before-and-after remediation testing.

- Framework: Node.js native test runner
- Assertions: Node.js strict assertion module
- Additional dependencies: None
- Application baseline: 8f4f6f8
- Development branch: nilay/security-testing

## 2. Test Coverage

| ID | Security Requirement | Baseline Result |
|---|---|---|
| SEC-01 | Unauthenticated user data access | FAIL |
| SEC-02 | Unauthenticated order access | FAIL |
| SEC-03 | Invalid authentication token rejection | FAIL |
| SEC-04 | Essential HTTP security headers | FAIL |
| SEC-05 | CORS policy restrictions | FAIL |
| SEC-06 | Invalid login input rejection | PASS |
| SEC-07 | Secure error handling | FAIL |
| SEC-08 | Controlled rejection of invalid order data | FAIL |

## 3. Test Environment

Testing must only be performed against the authorised local
Bookshop coursework application.

Two separate application instances are required:

- Primary application: http://127.0.0.1:3001
- Disposable test instance: http://127.0.0.1:3002

Both instances should use the same application version.

SEC-08 may modify application data if the request is accepted.
It must therefore be executed against a disposable test instance,
never against production or shared application data.

## 4. Environment Configuration

The following environment variables are supported:

| Variable | Default |
|---|---|
| BOOKSHOP_BASE_URL | http://127.0.0.1:3001 |
| BOOKSHOP_ISOLATED_URL | http://127.0.0.1:3002 |

Use only authorised loopback addresses and ensure that the
isolated instance is separate from the primary application.

## 5. Running the Tests

From the repository root:

```bash
node --test --test-reporter=tap bookshop/tests/security.test.js
```

To configure the local application addresses explicitly:

```bash
BOOKSHOP_BASE_URL=http://127.0.0.1:3001 \
BOOKSHOP_ISOLATED_URL=http://127.0.0.1:3002 \
node --test --test-reporter=tap bookshop/tests/security.test.js
```

Both application instances must be running before execution.

## 6. Baseline Results

Assessment date: 15 December 2026.

- Total tests: 8
- Passed: 1
- Failed: 7
- Test pass rate: 12.5%

The failures reflect unmet security requirements in the initial
application. They do not necessarily represent seven independent
vulnerabilities.

SEC-07 was additionally verified through manual HTTP testing,
which confirmed disclosure of internal stack traces and paths.

SEC-08 returned HTTP 500 instead of a controlled client error.
This demonstrates inadequate handling of the tested invalid
order request, not successful creation of an invalid order.

## 7. Limitations

- SEC-06 only verifies rejection of empty login credentials.
- SEC-03 does not establish comprehensive JWT validation.
- SEC-04 checks header presence rather than policy strength.
- SEC-05 evaluates one selected untrusted origin.
- SEC-08 does not independently verify price integrity or
  authenticated order ownership.
- Authentication rejection may prevent SEC-08 from reaching
  server-side order validation.
- The test pass rate is not an overall application security score.
- This suite supplements rather than replaces the formal
  threat model and security assessment.

## 8. Post-Remediation Verification

Following approved security improvements:

1. Deploy the improved application in both local instances.
2. Execute the same automated security tests.
3. Record the complete results.
4. Compare results against the initial baseline.
5. Investigate remaining failures.
6. Document residual risks and supporting evidence.

A security requirement should only be considered satisfied
within the scope of its verified test conditions.

## 9. AI Assistance

Generative AI was used to assist with test design, code drafting,
debugging and technical documentation.

The tests were executed locally by the student, and the
observed results were reviewed and recorded as coursework
evidence.