# Parent Portal

## ERP authentication integration

The existing login route now switches authentication with `AUTH_MODE=demo|erp`.
ERP mode uses the existing `erp/auth.ts` adapters through `server/auth.ts`; it does
not look up parents in `demo.json`, use the demo OTP store, or need its HMAC secret.
The UI hides the development panel in ERP mode and accepts five-digit ERP OTPs.
Demo mode retains its six-digit OTP and development-only restrictions.

On review, the local `.env` selected `AUTH_MODE=demo`, `DATA_MODE=json` and
`DEMO_MODE=true`. Its session secret did not meet the demo authenticator's 32-character
minimum. Previously the route hid that exception behind ?Unable to request OTP?.
It never called ERP; the development panel followed the demo configuration. A
non-demo mobile does not receive SMS through this local implementation. The
supplied ERP base uses HTTP, which is independently blocked by the ERP client.
Actual `.env` values and credentials were not changed during this integration.

## Secure activation and testing

After ERP provides an approved, certificate-valid HTTPS base URL, set:

```dotenv
AUTH_MODE=erp
DEMO_MODE=false
DATA_MODE=json
COLLEGE_API_URL=https://APPROVED-ERP-HOST/portalapi/api/v1/
ERP_VERIFY_OTP_PATH=auth/verifyOtp.jsp
ERP_AUTH_TIMEOUT_MS=10000
```

The hostname above is a placeholder, not a discovered endpoint. Do not change the
supplied HTTP address to HTTPS and assume TLS exists. Obtain ERP HTTPS or an
approved gateway with a protected upstream connection; an HTTPS frontend proxy
that forwards credentials over an untrusted HTTP connection is insufficient.
Do not disable certificate validation or relax the client's HTTPS requirement.

Serve the browser-facing portal over HTTPS too. Both login actions reject HTTP
portal requests before sending credentials; ERP session cookies are always Secure.
When using a trusted reverse proxy, configure the adapter's public origin correctly
so SvelteKit sees the HTTPS portal origin. Restart the application after changing
configuration. Changing auth mode invalidates sessions from the other mode.
`DATA_MODE=json` preserves the unrelated legacy data configuration; it is not used
for ERP authentication or ERP child lookup. `DATA_MODE=api` expects a complete
CollegeData dataset and must not be pointed at these JSP endpoints. Leave
`COLLEGE_API_KEY`, VAPID, notification and other credentials unchanged. No permanent
parent JWT belongs in `.env`. `SESSION_SECRET` remains a demo OTP HMAC setting;
it is not needed for ERP authentication or the random opaque session cookie.

Actual authentication test sequence once secure connectivity is available:

1. Open the portal's HTTPS `/login`. Confirm the development panel is absent.
2. Submit a registered parent mobile. The server POSTs to `auth/login.jsp` using
   `parentMobileNumber` in the query with no body or Authorization header.
3. Enter the received five-digit OTP. The server POSTs `parentMobileNumber` and
   `otp` to `auth/verifyOtp.jsp`, also without a body or Authorization header.
4. Successful verification redirects to `/children`. Until ERP validates the
   student contract, the translated page says the parent is signed in but student
   information is not yet available. Student selection and direct portal access
   cannot fall back to demo membership.
5. Check logout, a rejected OTP, expiration and a second independent browser parent.
   Confirm opaque Secure/HttpOnly/SameSite=Lax cookies, never inspect or copy JWTs
   into frontend data or logs. Expired sessions require another OTP login.

The portal currently sends canonical `+91` mobile numbers (properly URL-encoded).
Confirm ERP accepts that representation when validating the secure endpoint;
returned national and `+91` values are normalized for exact identity matching.
No live ERP calls were made during implementation. `npm run test:erp` exercises the
actual login/children route functions with synthetic configuration and mocked fetch;
it never reads private environment credentials or accesses the ERP network.

For the optional local demo use `AUTH_MODE=demo`, `DEMO_MODE=true`, `DATA_MODE=json`,
a valid demo dataset and an existing `SESSION_SECRET` of at least 32 characters.
Demo OTP generation remains restricted to development. Do not reuse demo settings
as production ERP authentication.

## Identity, sessions and authorization

Verification validates the recovered success envelope, Bearer token shape, positive
integer `expiresIn`, five-digit OTP input and the returned mobile's exact normalized
match. Names, register numbers, student/office IDs, `devOtp` and arbitrary messages
are discarded. JWT claims are not used as student authorization evidence.

The portal principal is `erp:` plus the SHA-256 hash of the verified canonical
mobile, derived only after successful OTP verification. This is a local namespaced
principal, not a claimed ERP database parent ID. It does not modify any existing
demo/database keys and grants no student membership. Keep this identity convention
stable; any later mapping to upstream parent IDs needs a confirmed contract and an
explicit mapping, not replacement of existing keys.

The existing process-local session Map stores the JWT and mobile privately.
`getSession` exposes only the existing identity/selection/expiry and an ERP-mode
marker; no JWT or mobile is exposed through locals. Cookies are random opaque
identifiers; stored lookup keys are hashed. Expiry is verification request start
plus `expiresIn` seconds (currently 900), conservatively accounting for latency.
Successful login rotates the previous browser session and resets student selection.
A failed login does not replace an existing valid session. Logout clears local
credentials; no refresh or upstream revocation endpoint is invented.

`authorization.ts` rechecks the live session and auth mode before child access.
ERP membership must come from `getParentLinkedStudents` using only that cookie's
stored mobile and JWT. The student adapter remains disabled for live requests even
when ERP authentication is enabled. Only injected contract tests can exercise its
transport; the mapper rejects the unconfirmed JSON schema. Its HTTP 401 handling
deletes only the affected session; authorization clears the cookie and redirects
to login. HTTP 403 grants no access and triggers no credential fallback.

## Diagnostics and remaining work

English/Tamil messages distinguish configuration, HTTPS requirements, connection
failures/timeouts, rate limits, ERP rejection and invalid/unavailable upstream
responses. They contain no upstream URL, response body, OTP or token. Login forms
retain the submitted mobile for the user's flow. The ERP client enforces HTTPS,
no redirects, no caching, omitted cookies, bounded timeout, a 1 MiB response limit,
and valid JSON while tolerating leading JSP blank lines. It never logs requests.

Before student integration, obtain the real linked-student GET/Bearer authorization
and success/error schema and verify cross-parent denial. Implement only the existing
mapper. The observed STUDENT role and verification student ID are insufficient.
Also confirm ERP OTP throttling, attempt limits and single-use enforcement, arrange
portal/edge abuse controls before production exposure, and redact OTP/mobile query
parameters in ERP server, proxy and APM logs. The local demo limiter does not apply
to the ERP adapters. Injected fetch is a test seam; routes use configured transport.

Process-local session limitations remain: restarts/deployments discard sessions;
multiple workers/instances do not share them; sticky routing cannot solve failover.
Production must accept single-process reauthentication or provision a protected
shared store before scaling. JWTs live in process memory. Expired records are removed
lazily. There is a 1,000-session cap; rotation at capacity can fail because replacement
allocation precedes deletion. Other devices are not signed out by a new login.

The login and children routes are now integrated. `authorization.ts` is the shared
student access boundary. `src/routes/(portal)/+layout.server.ts`,
`src/routes/(portal)/dashboard/+page.server.ts` and
`src/routes/(portal)/inbox/+page.server.ts` still need confirmed notice/academic data
contracts. The classes, exams, fees and hostel `+page.server.ts` routes share
`src/lib/server/portal.ts`; linked-student JSON alone supplies none of that data.
Existing layouts, English/Tamil entries, notifications, VAPID configuration, database
keys, disabled query route and incoming notification HMAC verifier are preserved.

Run `npm run test:erp`, `npm run check`, and `npm run build` for validation.
Tests use Node's native TypeScript stripping and module hooks (Node 22.18+).

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@1.7.1 create --template minimal --types ts --install npm parent-portal-web
```

## Adding features

Add features to your project with `sv add`:

```sh
npx sv add
```

For example, to add Tailwind CSS:

```sh
npx sv add tailwindcss
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.


## Connectivity diagnosis and development mock

Credential-free HEAD probes on 2026-12-04 returned HTTP 404 from port 8091 and
SEC_E_INVALID_TOKEN for HTTPS. This strongly indicates a plain HTTP listener,
not a TLS certificate trust problem. Local portal HTTPS does not secure its
separate outbound ERP connection. The exact blocking condition is
`base.protocol !== 'https:'` in `src/lib/server/erp/client.ts`.

Request a certificate-valid HTTPS hostname/base URL from ERP, or an approved
TLS gateway whose upstream link is itself protected (TLS or an authenticated,
encrypted private tunnel). A public HTTPS proxy with a public plain-HTTP upstream
is insufficient. Ask ERP to confirm the gateway owner, upstream protection,
certificate hostname/trust chain and query-log redaction. No approved gateway
address has been supplied; none is assumed or provisioned here.

For local synthetic testing, use these values in your local environment file,
leaving notification/VAPID credentials and existing keys unchanged:

```dotenv
AUTH_MODE=erp
ERP_MOCK_ENABLED=true
DEMO_MODE=false
DATA_MODE=json
COLLEGE_API_URL=https://erp-mock.invalid/
ERP_VERIFY_OTP_PATH=auth/verifyOtp.jsp
ERP_AUTH_TIMEOUT_MS=10000
```

Run from the project directory:

```powershell
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `https://localhost:5173/login` using the existing local HTTPS setup. Use only
synthetic mobile `9000000001` or `9000000002`, request an OTP, then enter `12345`.
No SMS is sent. The existing route verifies the five-digit OTP, matches the parent,
stores a unique JWT-shaped synthetic credential server-side for 900 seconds and
loads one distinct synthetic child per parent. Other mobile numbers are rejected.
Wrong OTP and OTP replay fail; selecting the other parent's child is denied.
Use separate browser profiles for the two parents. Do not log or expose tokens.
Academic/notice endpoints are not mocked; this mode tests authentication and child
retrieval, not a complete ERP dashboard.

The mock is an in-process fetch implementation: no DNS or HTTP requests occur.
It requires SvelteKit development mode; production rejects the mock configuration.
Its explicitly synthetic student envelope is not a proposed real ERP schema;
the real mapper and live linked-student authorization remain blocked. Existing
UI routes and the separate local demo mode remain in place.

For real ERP set `ERP_MOCK_ENABLED=false`, retain `AUTH_MODE=erp`, and replace
`COLLEGE_API_URL` with the ERP-approved HTTPS base. Restart the server and log in
again after mode changes. For the original demo use `AUTH_MODE=demo`,
`ERP_MOCK_ENABLED=false`, `DEMO_MODE=true`, `DATA_MODE=json` and a demo session
secret of at least 32 characters. No actual credentials were changed.

Validation commands:

```powershell
npm run test:erp
npm run check
```
