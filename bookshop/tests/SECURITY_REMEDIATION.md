# Bookshop - Round 2 Security Remediation

## 1. Project Information

- Module: Secure Software Development
- Institution: University of Roehampton
- Group: Friends?2
- Contributor: Nilay Oral
- Role: Software Engineering
- Branch: nilay/security-remediation
- Verification date: 25 December 2026
- Tested application version: v3

## 2. Scope and Objectives

This contribution addresses three assigned security remediation tasks:

- Task 6: Cross-Site Scripting (XSS) prevention.
- Task 9: HTTP security headers.
- Task 10: Secure error handling.

The objectives were to reduce unsafe rendering of untrusted data,
strengthen browser security controls, improve error responses,
and preserve existing functionality through regression testing.

This implementation builds upon Oleksii's authentication and
authorisation remediation associated with pull request #16.

Authentication, password hashing and role-based authorisation
implemented by Oleksii are acknowledged as existing team contributions.

## 3. Cross-Site Scripting Prevention

Unsafe rendering of user-controlled content was replaced with
safer DOM construction techniques.

Implementation techniques:

- textContent for untrusted text.
- document.createElement() for DOM elements.
- append() and replaceChildren() for rendering.
- Explicit event handling instead of inline event attributes.

These changes were applied to relevant search results, book
catalogues, reviews, basket content and order information.

Benign HTML markers were used to verify reflected and stored
HTML rendering behaviour.

Post-remediation tests demonstrated that the tested HTML markers
were displayed as literal text rather than interpreted as HTML.

These changes reduce XSS exposure in the reviewed rendering
paths but do not establish the absence of every XSS vulnerability.

## 4. HTTP Security Headers

Security header middleware was implemented in server.js.

| Header or control | Configuration |
| --- | --- |
| Content-Security-Policy | Restricted resource loading and inline execution |
| X-Content-Type-Options | nosniff |
| X-Frame-Options | DENY |
| Referrer-Policy | no-referrer |
| Permissions-Policy | Camera, microphone and geolocation disabled |
| X-Powered-By | Disabled |

JavaScript and CSS were separated into external files to support
the Content Security Policy without unsafe-inline or unsafe-eval.

Inline event handlers were replaced with explicitly registered
JavaScript event handlers.

The verified policy restricts script and style sources to the
application origin and prevents inline script and style attributes.

The policy also restricts framing, object loading, base URLs
and form submissions.

SEC-04 previously failed because security headers were missing.
It passed following remediation.

HTTPS and HSTS were not validated in the local HTTP environment.

## 5. Secure Error Handling

Centralised server-side error handling was introduced to provide
consistent JSON responses without exposing internal stack traces
or implementation details in the tested error responses.

Frontend improvements include:

- Controlled authentication and session verification errors.
- Retry functionality following session verification failure.
- Review submission error handling and input preservation.
- Prevention of repeated review submission while a request is pending.
- Checkout error handling and controlled basket clearing.
- Order retrieval error handling.
- Generic messages for unexpected server errors.
- Validation of relevant API response formats.

Final targeted error handling results:

| ID | Test case | Expected HTTP status | Result |
| --- | --- | --- | --- |
| EH-01 | Malformed JSON | 400 | PASS |
| EH-02 | Oversized request body | 413 | PASS |
| EH-03 | Unknown API endpoint | 404 | PASS |
| EH-04 | Missing login credentials | 400 | PASS |
| EH-05 | Unsupported character set | 415 | PASS |

These tests verified HTTP status codes, JSON response formats
and expected error messages.

An unexpected internal HTTP 500 failure was not deliberately
triggered during runtime verification.

## 6. Files Changed

| File | Purpose |
| --- | --- |
| bookshop/server.js | Security headers and API error handling |
| bookshop/public/index.html | Removal of inline scripts, styles and event handlers |
| bookshop/public/app.js | Safe DOM rendering and frontend error handling |
| bookshop/public/styles.css | External styling compatible with CSP |
| bookshop/tests/api.test.js | Configurable API test base URL |

The existing security regression test suite was retained.

## 7. Test Environment

- Docker image: nilay-bookshop-remediation:v3
- Primary application: http://127.0.0.1:3009
- Isolated application: http://127.0.0.1:3010
- Runtime environment: development
- Application availability: HTTP 200 on both instances.

Separate local containers were used to support isolated testing.
The application ports were bound to the local loopback interface.

## 8. Regression Testing Results

| Test category | Total | Passed | Failed |
| --- | ---: | ---: | ---: |
| Security regression | 8 | 8 | 0 |
| API regression | 6 | 6 | 0 |
| Targeted error handling | 5 | 5 | 0 |
| Total | 19 | 19 | 0 |

All 19 executed automated checks passed.

The results describe the tested scope and do not guarantee
that the entire application is free from vulnerabilities.

### Reproducing the regression tests

Run from the repository root while the appropriate Docker
test instances are running.

Security regression:

    BOOKSHOP_BASE_URL=http://127.0.0.1:3009 BOOKSHOP_ISOLATED_URL=http://127.0.0.1:3010 node --test --test-reporter=tap bookshop/tests/security.test.js

API regression:

    BOOKSHOP_BASE_URL=http://127.0.0.1:3009 node --test --test-reporter=tap bookshop/tests/api.test.js

Fresh isolated test environments should be used where required
to avoid interference from previously generated test data.

## 9. Before and After Comparison

| Control | Before remediation on inherited branch | After remediation |
| --- | --- | --- |
| Security regression | 7/8 passed | 8/8 passed |
| Security headers SEC-04 | FAIL | PASS |
| Oversized request handling | HTTP 500 | HTTP 413 |
| Unknown API endpoint | HTML error response | JSON error response |
| Tested untrusted HTML rendering | HTML interpretation observed | Literal text displayed |
| Session network failure | Unclear session state | Explicit retry state |

The final v3 session recovery test demonstrated that the
application returned to its normal guest interface after
connectivity was restored and session verification was retried.

## 10. Evidence Index

The associated evidence is maintained in the
Nilay_Security_Evidence folder outside the source repository.

| Evidence file | Purpose |
| --- | --- |
| 01_Before_Remediation_23Dec2026.txt | Pre-remediation security regression |
| 02_Reflected_XSS_Before.png | Reflected HTML rendering before remediation |
| 03_Reflected_XSS_After.png | Reflected HTML rendering after remediation |
| 05_Stored_XSS_After.png | Stored HTML rendering after remediation |
| 07_SEC04_After_Remediation.txt | Security header regression retest |
| 09_Error_Handling_Before.txt | Baseline API error responses |
| 13_Error_Handling_After.txt | Post-remediation API error responses |
| 30_Final_HTTP_Headers.txt | Verified v2 HTTP response headers |
| 32_Oleksii_PR16_Dependency_Verification.webp | Authentication branch dependency |
| 33_Final_V3_Security_Regression.txt | Final security regression output |
| 34_Final_V3_Security_Regression_PASS.webp | Security regression screenshot |
| 35_Final_V3_API_Regression.txt | Final API regression output |
| 36_Final_V3_API_Regression_PASS.webp | API regression screenshot |
| 37_Final_V3_Review_Verification_PASS.webp | Review rendering verification |
| 38_Final_V3_Session_Network_Error_PASS.webp | Session network failure verification |
| 39_Final_V3_Session_Recovery_PASS.webp | Session recovery verification |
| 40_Final_V3_Error_Handling.txt | Final error handling output |
| 41_Final_V3_Error_Handling_PASS.webp | Error handling screenshot |

Evidence files are maintained separately to avoid committing
unnecessary screenshots, local data and backup files.

## 11. Limitations and Remaining Team Responsibilities

Testing was conducted against local Docker instances rather
than a production deployment.

The inherited authentication and authorisation implementation
remains a dependency of this contribution.

SQL injection remediation, server-side order integrity, stock
validation, rate limiting and comprehensive security logging
remain separate team responsibilities.

The security regression results do not independently establish
authenticated order input validation or complete XSS protection.

Network failures may leave uncertainty over whether a request
reached the server. Client-side button disabling does not provide
server-side idempotency.

Missing or unverified screenshots are not treated as
independent evidence of successful testing.

Further integration testing is recommended after the remaining
team remediation branches have been merged.

## 12. Conclusion

The assigned Round 2 remediation work improved the reviewed
Bookshop rendering paths, browser security headers and
server-side and frontend error handling.

Final v3 verification achieved 19 successful automated checks
with no failures across the executed test categories.

The implementation and associated evidence are prepared for
team review and subsequent integration.

AI-assisted guidance was used during implementation,
troubleshooting and documentation preparation. The contributor
executed the local tests and collected the verification evidence.
