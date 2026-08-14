---
name: manage-api-key-safely
description: Safely design, implement, review, or operate API key and model credential workflows. Use whenever a developer, administrator, CI job, server, desktop app, web app, or visitor needs to enter, transmit, store, validate, rotate, delete, or recover from exposure of an API key, token, model provider credential, webhook secret, or similar secret.
---

# Safely manage API keys

Treat every API key as a secret with financial and data-access impact. Prevent the secret from entering chat, source control, command arguments, shell history, browser storage, analytics, logs, screenshots, or model context.

## Apply the non-negotiable rules

1. Never ask the user to paste a secret into chat.
2. Never repeat, inspect, transform, summarize, or quote a secret that appears accidentally.
3. Never assume a hidden terminal has focus. Require a visible interactive TTY and verify both stdin and stdout with `-t` before secret input.
4. Never place a secret in a command argument, URL, query string, filename, process environment printed by diagnostics, or generated `.env` committed to Git.
5. Never expose a long-lived provider key to browser JavaScript. Browser-to-provider calls require provider-issued short-lived scoped tokens; otherwise call through the authenticated backend.
6. Never report success by printing the value. Verify only key presence, provider response, masked identifier, scope, and an end-to-end non-sensitive operation.
7. Stop before mutation if the destination, tenant, environment, provider, or visible input surface is ambiguous.

## Choose the workflow

### Developer or administrator configures a server

1. Resolve the exact target: provider, server, environment, tenant, variable name, and consuming service.
2. Confirm a rollback path and whether an old credential must be revoked first.
3. Use, in preference order:
   - a cloud secret manager or deployment platform secret input;
   - an authenticated CLI that reads the value from stdin;
   - a visible TTY script using hidden `read`, then piping stdin to the target CLI.
4. Keep the value out of argv. Do not use `tool secret set NAME "$KEY"`; use the tool's stdin or `--from-file` mechanism with a mode-600 temporary file and guaranteed cleanup.
5. Disable command tracing before input (`set +x`) and do not enable verbose HTTP logging.
6. Validate the provider endpoint without logging request headers or bodies.
7. Verify the secret name exists and run one harmless API request. Report only status, model, latency, and sanitized error class.
8. Remove temporary credentials and tunnels. Do not leave admin keys in project files.

Use the project's reviewed entry script when one exists. Do not improvise a second secret path.

### A visitor configures their own model and API key (BYOK)

Read [references/byok-product-requirements.md](references/byok-product-requirements.md) before changing the product.

Implement this minimum architecture:

1. Collect the key in a password-style field with paste support, no default reveal, no autocomplete, and an explicit provider/account label.
2. Send it once over HTTPS to an authenticated backend endpoint. Apply CSRF protection, rate limits, request-size limits, and a provider allowlist.
3. Validate against the selected provider using a low-cost request. Do not retain an invalid key.
4. Encrypt at rest with a server-managed KMS/master key using envelope encryption. Store ciphertext, nonce/version, owner ID, provider, timestamps, and last four characters only.
5. Keep each user's credentials tenant-isolated. Authorize every read/use/delete operation by server-side owner checks.
6. Never return plaintext after submission. The UI displays provider, status, last four characters, last validation time, and buttons for replace/delete.
7. Route model calls through the backend. Inject the decrypted key only for the outbound provider request, then release it; never put it into prompts, traces, NPC memory, knowledge records, error reports, or analytics.
8. Provide rotation and immediate deletion. Revoke or replace compromised keys and invalidate cached credentials.
9. Offer platform-managed models as a separate mode; do not silently switch billing identities.

Do not store a provider key in `localStorage`, `sessionStorage`, IndexedDB, cookies, service-worker caches, frontend state persistence, crash reports, or URL state. A masked key is display metadata, not a recoverable copy.

### CI/CD configures a key

1. Prefer workload identity/OIDC and short-lived credentials over static keys.
2. Use the CI platform's protected secret store and environment approval controls.
3. Prevent secrets from reaching forks, untrusted pull requests, build artifacts, cache keys, test snapshots, or debug logs.
4. Masking is defense in depth, not permission to echo a secret.
5. Scope production secrets to protected branches and least-privilege deployment jobs.

### A secret may have been exposed

Treat terminal output, chat, screenshots, logs, Git commits, browser storage, and CI artifacts as disclosure surfaces.

1. Stop further use and do not copy the exposed value again.
2. Revoke or rotate at the provider first. Deleting local evidence does not make a key safe.
3. Identify affected surfaces without displaying the value. Match a strict secret shape or provider key ID and report counts only.
4. Remove only the exact exposed records; preserve unrelated history and data. Make a backup only if it can be protected as strongly as the original secret, and delete it after remediation.
5. Purge Git history or shared logs only with explicit authorization and coordinated rotation; assume clones and caches retain the old value.
6. Review provider usage, billing, IPs, scopes, and audit logs for abuse.
7. Issue a new least-privilege key through the normal safe workflow.
8. Document cause, affected systems, rotation time, verification, and preventive control without recording the secret.

## Prevent accidental disclosure in code

- Centralize redaction at HTTP, application, job, and error-reporting boundaries.
- Redact authorization headers and fields matching `api_key`, `token`, `secret`, `credential`, and provider-specific names.
- Avoid logging full request/response bodies for provider adapters.
- Use secret scanners in pre-commit and CI, but never rely on scanners as the only control.
- Keep test fixtures obviously fake and rejected by production validation.
- Ensure config dumps, health endpoints, support exports, admin pages, and exception serialization expose names/status only.
- Ensure backups and database replicas preserve encryption and access controls.

## Verify before declaring completion

Require evidence for every applicable item:

- Secret never appeared in chat, argv, Git diff, logs, browser storage, analytics, or frontend bundles.
- Input occurred only after visible-TTY or authenticated-web-form verification.
- Transport used HTTPS/SSH and the exact target environment was shown before entry.
- At-rest storage is a secret manager or encrypted tenant-scoped vault.
- Plaintext cannot be fetched back through UI or API.
- Validation, replacement, deletion, and revoked-key behavior were tested.
- Logs and errors were inspected using synthetic credentials, not a production secret.
- A harmless end-to-end provider call passed, while sanitized failure behavior also passed.
- The final report contains no secret or reversible fragment.

If any item is unverified, say so and do not label the credential workflow production-ready.
