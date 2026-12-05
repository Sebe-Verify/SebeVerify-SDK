# Merchant Integration Guide: SebeVerify Web SDK

This guide explains how to integrate the SebeVerify verification flow into your existing website or application.

## 1. Installation

The SDK is available as a bundled JavaScript file that can be included via CDN or installed via NPM.

### CDN / HTML Script Tag
```html
<script src="https://cdn.sebeverify.com/v1/sebeverify-sdk.js"></script>
```

### NPM / Yarn
```bash
npm install @sebeverify/web-sdk
```

## 2. Start a Session on Your Server

Your server starts each verification with your secret API key. The browser never sees the key. It gets a short-lived `clientToken` that works for one session only. Full details: [Session Token Flow](./SESSION_TOKEN_FLOW.md).

```javascript
// On your server
import { createVerificationSession } from 'sebeverify-sdk';

const session = await createVerificationSession({
  apiKey: process.env.SEBEVERIFY_API_KEY,
  projectId: process.env.SEBEVERIFY_PROJECT_ID,
  backendUrl: 'https://api.sebeverify.com',
  documentType: 'national-id', // or 'passport'
});
// Send `session` to the browser: { sessionId, clientToken, documentType, expiresAt, ... }
```

## 3. Launching the Flow

```javascript
import SebeVerify from 'sebeverify-sdk';

const verifier = SebeVerify({
  projectId: 'your-project-uuid',
  redirectUrl: 'https://yourwebsite.com/dashboard', // Where to send user after the flow
});

verifier.on('started', () => console.log('Verification started'));
verifier.on('cancelled', () => console.log('User closed the dialog'));
verifier.on('error', (error) => console.error('Verification failed:', error.message));

document.getElementById('verify-button').addEventListener('click', async () => {
  const session = await fetch('/api/verification-session', { method: 'POST' }).then((r) => r.json());
  await verifier.start(session);
});
```

On mobile, `start(session)` sends the user straight to the SebeVerify page. On desktop, it opens a dialog that leads to a QR code for the phone.

### Planned: QR Code Embed (Custom Desktop UI)
If you want to display the QR code directly on your own page instead of in a modal:

```javascript
verifier.renderQRCode(document.getElementById('qr-container'));
```

## 4. Branding & Customization (planned)

You can customize the appearance of the SDK via the initialization options:

```javascript
SebeVerify({
  projectId: 'your-project-uuid',
  redirectUrl: 'https://yourwebsite.com/dashboard',
  theme: {
    primaryColor: '#6366f1',
    borderRadius: '12px',
    fontFamily: 'Inter, sans-serif'
  },
  language: 'en'
});
```

## 5. Security Best Practices

1. **Never put your secret API key in frontend code.** Call `createVerificationSession()` on your server and send only its result to the browser.
2. **Always use HTTPS** on your integration domain.
3. **Handle all events**: Ensure your UI provides feedback if the user experiences an error or if processing takes longer than expected.
4. **Backend Verification**: Do not rely solely on the `on('success')` event to unlock sensitive features. Always verify the verification status via your backend using **Webhooks**.
