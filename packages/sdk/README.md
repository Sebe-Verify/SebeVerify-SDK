# SebeVerify Web SDK

The official client SDK for [SebeVerify](https://www.sebeverify.et) – the seamless, state-of-the-art Identity Verification and KYC platform.

This hyper-lightweight, zero-dependency vanilla JavaScript SDK allows merchants to easily embed the SebeVerify Identity Capture flow directly into their websites. It seamlessly manages the "Desktop-to-Mobile" QR code handoff for high-quality document scanning and facial liveness checks.

## Installation

You can install the SDK via your preferred package manager:

```bash
npm install sebeverify-sdk
# or
yarn add sebeverify-sdk
# or
pnpm add sebeverify-sdk
```

Alternatively, you can include it directly in your HTML via a CDN:
```html
<script src="https://unpkg.com/sebeverify-sdk"></script>
```

## Quick Start

Verification has two parts. Your **server** starts a session. Your **browser** code opens the flow for that session.

Your secret API key stays on your server. The browser only gets a short-lived `clientToken`. That token works for one session and expires with it.

### 1. On your server: start a session

Call `createVerificationSession` from your own server, for example an API route. Never call it from browser code: it needs your secret API key.

```javascript
// app/api/verification-session/route.js (Next.js), or any server route
import { createVerificationSession } from 'sebeverify-sdk';

export async function POST() {
  const session = await createVerificationSession({
    apiKey: process.env.SEBEVERIFY_API_KEY,       // secret: server only
    projectId: process.env.SEBEVERIFY_PROJECT_ID,
    backendUrl: 'https://api.sebeverify.et',
    documentType: 'national-id',                  // or 'passport'
  });

  // Save session.sessionId with the current user, so you can match the
  // webhook SebeVerify sends when the check is done.
  // await db.users.update(currentUser.id, { verificationSessionId: session.sessionId });

  // The result holds no secrets. It is safe to send to the browser.
  return Response.json(session);
}
```

It returns:

| Field | What it is |
| --- | --- |
| `sessionId` | The session ID. The webhook uses the same ID. |
| `clientToken` | Short-lived token for this one session. Safe to give to the browser. |
| `documentType` | `"national-id"` or `"passport"`. Fixed for the session: the user can't pick another one. |
| `expiresAt` | When the session and its token stop working (ISO date). |

### 2. In the browser: open the flow

```javascript
import SebeVerify from 'sebeverify-sdk';

const verifier = SebeVerify({
  projectId: 'your-project-uuid',
  // Where to send the user when the flow ends
  redirectUrl: 'https://yourdomain.com/dashboard',
  // (Optional) Only for self-hosting or dev
  // webAppUrl: 'https://verify.yourdomain.com',
});

document.getElementById('verify-button').addEventListener('click', async () => {
  try {
    // Ask your server for a session, then open the flow with it
    const res = await fetch('/api/verification-session', { method: 'POST' });
    const session = await res.json();
    await verifier.start(session);
  } catch (error) {
    console.error('Verification failed to start:', error);
  }
});
```

Start a new session each time a user begins verification. Don't reuse one across users.

### Never put your API key in browser code

The browser SDK has no `apiKey` option. If your API key ever reached a browser, revoke it and make a new one.

## How It Works

1. **Trigger:** Your server starts a session. Calling `verifier.start(session)` overlays a modal on your website (or opens the flow directly on a phone).
2. **Desktop-to-Mobile Handoff:** If the user is on a desktop, a QR code is generated. They scan it with their phone to securely transfer the session to their mobile device.
3. **Capture:** The user photographs their Government ID and completes a fast, 60fps local AI liveness challenge.
4. **Verification:** The hosted page uploads the photos with the session's `clientToken`. SebeVerify then runs OCR and face matching.
5. **Webhook Delivery:** Once approved, SebeVerify automatically fires a secure Webhook back to your server's database to approve the user!

## TypeScript Support

This package is written in TypeScript and includes full type definitions out of the box.

## License

MIT License
