# adr 0002: browser-held api key cookie

Status: accepted
Date: 2026-12-08

## Context

Entering the OpenAI API key again for each page visit interrupts generation across action branches. The action document must remain local and the service must remain stateless.

## Decision

Place one key control at the top of the application. When the user saves a key, the key route sets a persistent HTTP-only, same-site browser cookie scoped to `/api` for up to 30 days. Use the Secure attribute over HTTPS. The route reports only whether a key is configured and supports replacing or clearing it. Generation requests read the cookie and do not include the key in the JSON body.

The cookie is a browser-held credential, not an app account or server session. The server keeps no key record, database, or session. The key is excluded from action-document JSON, logs, URLs, and client-side storage APIs. This amends only the key-persistence part of [ADR 0001](0001-stateless-local-documents.md); goals and action trees still require local JSON export for durability.

## Consequences

The user can generate actions after a reload without re-entering the key. Anyone able to use the browser profile while the cookie remains valid may be able to generate with that key. Clearing the cookie removes that access on the current browser. Production deployments require HTTPS.
