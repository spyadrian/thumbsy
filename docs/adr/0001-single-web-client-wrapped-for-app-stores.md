---
status: accepted
---

# One web client, wrapped with Capacitor for the app stores

Thumbsy must run on the web, iOS and Android, launches on the web first, and is built by one maintainer directing AI agents who wants as little duplicated code as possible. We build a single React + TypeScript web client in one repository with the TypeScript server, and later wrap that same client with Capacitor to publish it in the app stores.

## Considered Options

- **Expo / React Native for all three platforms**: native UI and animations on mobile, but the web is its secondary target, and the web is what ships first.
- **Flutter**: the most consistent animations, but the weakest web output (heavy load, limited search indexing and accessibility) and a second language next to the TypeScript server.
- **A separate website and native apps**: best native feel, but every screen is written twice or three times, and every new interactive question type, which is the product's main axis of growth, would have to be built and kept in sync on each client.

## Consequences

- Scoring logic and types are written once and shared by client and server.
- The store apps must add real native features (haptics, notifications): Apple can reject apps that are only a wrapped website.
- If the wrapped app feels insufficiently native, the mobile client can be rewritten in React Native while keeping the server and the shared TypeScript logic.
