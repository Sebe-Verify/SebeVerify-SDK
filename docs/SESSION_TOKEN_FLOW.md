# Session Token Flow

This is how a merchant starts a verification without putting their secret API key in a browser.

## The problem it fixes

Before, the browser SDK took the merchant's `apiKey` and put it in the hosted page URL. The hosted page then called the SebeVerify API with it. Anyone could read that key from the page, the URL or the QR code, and use it as the merchant.

Now the API key stays on the merchant's server. The browser only gets a short-lived token for one session.

## How it works

```
Merchant server                 SebeVerify API                 Hosted page (browser)
      |  POST session/start           |                               |
      |  X-API-Key: <secret>          |                               |
      |------------------------------>|                               |
      |  session_id, client_token,    |                               |
      |  document_type, expires_at    |                               |
      |<------------------------------|                               |
      |                                                               |
      |  sessionId + clientToken + documentType (to the browser)      |
      |-------------------------------------------------------------->|
      |                                                               |
      |                               |  POST verification/image      |
      |                               |  X-Session-Token: <token>     |
      |                               |<------------------------------|
      |  webhook (session_id)         |                               |
      |<------------------------------|                               |
```

1. The merchant's server calls `createVerificationSession()` (from `sebeverify-sdk`). It sends `POST /projects/{project_id}/verification/session/start` with `X-API-Key`.
2. The API returns `session_id`, `client_token`, `document_type` and `expires_at`. The SDK returns them as `sessionId`, `clientToken`, `documentType` and `expiresAt`.
3. The merchant's server saves `sessionId` with its user, then sends the result to the browser. It holds no secrets.
4. The browser calls `SebeVerify({ projectId, redirectUrl }).start(session)`. The SDK opens the hosted page at `/verify/{sessionId}?projectId=…&clientToken=…&documentType=…&returnUrl=…`.
5. The hosted page uploads the photos to `POST /projects/{project_id}/verification/image` with the header `X-Session-Token: <clientToken>`. It never calls `session/start`.
6. SebeVerify sends the result to the merchant's webhook, with the same session ID.

## Rules the token follows

- It works only for its own session. Using it for another session gives `403`.
- It expires when the session expires (`expiresAt`). Then uploads give `401`.
- The session's document type is fixed at start. The hosted page only offers that document. Uploading another type gives `400 Session does not match document type`.
- Start a new session for each verification. Don't share one between users.

## Server example (Next.js route)

```javascript
import { createVerificationSession } from 'sebeverify-sdk';

export async function POST(request) {
  const user = await getCurrentUser(request); // your own auth

  const session = await createVerificationSession({
    apiKey: process.env.SEBEVERIFY_API_KEY,
    projectId: process.env.SEBEVERIFY_PROJECT_ID,
    backendUrl: process.env.SEBEVERIFY_API_URL,
    documentType: 'national-id', // or 'passport'
  });

  await saveVerificationSession(user.id, session.sessionId);
  return Response.json(session);
}
```

Keep `SEBEVERIFY_API_KEY` in a server-only environment variable. In Next.js, never give it the `NEXT_PUBLIC_` prefix.

## Browser example

```javascript
import SebeVerify from 'sebeverify-sdk';

const verifier = SebeVerify({
  projectId: 'your-project-uuid',
  redirectUrl: 'https://yourdomain.com/verification-complete',
});

async function verify() {
  const session = await fetch('/api/verification-session', { method: 'POST' }).then((r) => r.json());
  await verifier.start(session);
}
```

## How the hosted page keeps the token safe

- The QR code is made on our own server, so the URL is never sent to a QR service.
- The page sets `Referrer-Policy: no-referrer`, so the URL is not sent to other sites.
- Vercel Analytics gets the page URL with `clientToken` removed.

## Links without a session

If the page is opened without `clientToken` (or without the session ID in the path), it can't send anything. It shows "This link doesn't work" before the user takes any photos, and asks them to go back and start again.

The only exception is local mock mode, for trying the UI: it is on in `next dev`, or with `NEXT_PUBLIC_ENABLE_MOCK_MODE=true`. Never set that flag on a real deployment.

## Turning off API-key uploads on the backend

The hosted page no longer uploads with an API key. So the backend can refuse API-key uploads once this version of the hosted page is live:

```
APP_REQUIRE_SESSION_TOKEN_FOR_UPLOAD=true
```

Merchants that upload from their own server with `X-API-Key` would stop working too. Check for those first.
