# adr 0001: stateless service and local documents

Status: accepted; API-key handling amended by [ADR 0002](0002-browser-held-api-key-cookie.md)
Date: 2026-12-08

## Context

Action Relationship Management (ARM) helps a user turn a goal into an action tree. Maintaining accounts, sessions, and persistent server storage would add infrastructure cost and retain users' goals and prompts on the application server. The product instead places durable document storage on the user's local machine.

## Decision

- The application service is stateless. Each generation request contains what it needs, is handled transiently, and leaves no application session or saved user content on the server.
- No user needs an application account. There is no sign-in, sign-out, account recovery, or session-expiry flow, and no authentication or session library.
- The server maintains no session, session cookie, session token, database, or persistent document store.
- The current goal and action tree live in browser memory while the page is open. The user downloads a JSON document to keep progress and imports it to continue later. The local file is the durable copy.
- The user supplies an OpenAI API key when requesting generation. The key is not saved in the JSON document or on the application server.

The application must not log or retain user goals, prompts, keys, generated responses, or imported documents. Sending a generation request to OpenAI remains necessary when the user asks for it; this decision concerns the application's own storage.

## Immediate consequences

The user controls the file and its storage or backup cost. Unexported changes are lost when the page is closed, and there is no automatic cross-device sync. These consequences must be visible in the product workflow.

The detailed request flow, JSON format, import/export behavior, and verification criteria are specified in the [solution architecture](../SOLUTION_ARCHITECTURE.md) and subsequent design work.
