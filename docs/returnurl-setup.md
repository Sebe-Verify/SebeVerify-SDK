# SebeVerify SDK - ReturnUrl Setup Guide

## Problem: "Failed to fetch" after clicking Done

When verification completes and you click "Done", the SDK needs to know where to redirect back to. Without a proper `returnUrl`, you'll get redirect errors.

## Solution: Include returnUrl in your verification setup

### Using the `sebeverify-sdk` package:

Pass `redirectUrl` when you create the SDK. It becomes the hosted page's `returnUrl`.

```typescript
import SebeVerify from 'sebeverify-sdk';

const verifier = SebeVerify({
  projectId: 'your-project-id',
  redirectUrl: `${window.location.origin}/verification-complete`, // ⭐ REQUIRED
});

// `session` comes from your server, which calls createVerificationSession().
// See SESSION_TOKEN_FLOW.md. Never put your API key in browser code.
await verifier.start(session);
```

### Building the URL yourself:

```typescript
// ✅ CORRECT - includes returnUrl. sessionId and clientToken come from
// createVerificationSession() on your server.
const verifyUrl = `http://localhost:3003/verify/${session.sessionId}?` +
  `projectId=${PROJECT_ID}` +
  `&clientToken=${encodeURIComponent(session.clientToken)}` +
  `&documentType=${session.documentType}` +
  `&returnUrl=${encodeURIComponent('https://your-app.ngrok.io/dashboard')}`; // ⭐ REQUIRED
```

The hosted page reads the backend URL from its own `NEXT_PUBLIC_BACKEND_URL`, not from the link.

## Testing with ngrok

When testing locally with ngrok, use these commands:

```bash
# Terminal 1: Start the Python backend
ngrok http 8000 --subdomain your-backend  # Exposes localhost:8000

# Terminal 2: Start the SebeVerify-SDK Next.js app  
cd SebeVerify-SDK
pnpm dev  # Runs on localhost:3003

# Terminal 3: Start your merchant app
ngrok http 3000 --subdomain your-app  # If merchant app runs on 3000
```

Then access your merchant app through `https://your-app.ngrok.io` and the SDK through `https://subdomain-3003.ngrok.io`.

## Debugging Tips

After clicking "Done", check the browser console for:
- `[SebeVerify] Done clicked` with parameters
- `[SebeVerify] Redirecting to returnUrl:` with the actual URL
- Any network errors or CORS warnings

If you see "No returnUrl provided", you need to add it to your SDK initialization.

## Common Issues

1. **CORS errors**: Use the same ngrok subdomain for both merchant app and SDK
2. **Missing returnUrl**: Always include `returnUrl` in SDK config or URL params
3. **Invalid returnUrl**: Must be a valid HTTP/HTTPS URL (not relative paths)
4. **Blocked by browser**: Some browsers block redirects from HTTPS to HTTP. Use HTTPS URLs.

## Quick Test URL

Use this template to generate a test verification URL:

```
http://localhost:3003/verify/SESSION_ID?projectId=YOUR_PROJECT_ID&clientToken=CLIENT_TOKEN&documentType=national-id&returnUrl=https://your-app.ngrok.io/dashboard
```

Get `SESSION_ID` and `CLIENT_TOKEN` from `createVerificationSession()` (or `POST /projects/{project_id}/verification/session/start` with your API key). Replace `YOUR_PROJECT_ID` and the ngrok URL with your own values.
