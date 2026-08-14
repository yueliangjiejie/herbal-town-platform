# BYOK product requirements

Use this checklist when users can configure their own model provider and API key.

## Data model

Persist only:

- credential ID and owner/tenant ID;
- provider and optional model allowlist;
- encrypted key bytes, nonce, encryption-key version, and algorithm version;
- non-sensitive last four characters;
- created, validated, last-used, rotated, and revoked timestamps;
- validation state and sanitized provider error code.

Do not persist prompts or personal health data with the credential record.

## API contract

- `POST /credentials`: accept provider and plaintext key once; validate, encrypt, and return metadata only.
- `GET /credentials`: return metadata only; never plaintext or ciphertext.
- `PUT /credentials/{id}`: replace through a new one-time value; do not patch/reveal the old value.
- `DELETE /credentials/{id}`: revoke locally, delete encrypted material, and invalidate caches.
- Model invocation endpoints reference `credential_id`; clients never resend stored keys.

Return a uniform sanitized error shape. Do not pass raw provider errors containing headers, URLs, account IDs, or request bodies to clients.

## Browser controls

- Use `<input type="password">`; label it clearly and allow paste.
- Set `autocomplete="off"`, `autocapitalize="none"`, and `spellcheck="false"`.
- Do not mirror the value into URL parameters, DOM attributes, telemetry events, Redux/Vue persistence, or form replay tools.
- Clear component state immediately after a successful or failed submission.
- Disable session replay and analytics capture for the entire credential form.
- A temporary reveal control may show the current input before submission; never reveal a stored key.

## Server controls

- Authenticate and authorize before parsing or using the key.
- Allow only known HTTPS provider origins; reject user-supplied arbitrary base URLs unless an administrator approves them to prevent SSRF.
- Enforce per-user quotas and provider/model allowlists.
- Use KMS/HSM-backed envelope encryption; separate encryption keys by environment.
- Restrict decryption to the model-proxy service identity.
- Redact secrets before logs, traces, metrics labels, exception tracking, and support exports.
- Keep plaintext only in process memory for the shortest possible interval.

## Product communication

Explain who pays the provider, what data is sent to that provider, how the key is stored, how to delete it, and that project administrators cannot display it after submission. Link to the provider's key-revocation page. Do not claim “zero knowledge” unless the architecture has been independently verified.

## Tests

- Cross-tenant read/use/delete requests fail.
- Invalid and revoked keys return sanitized failures.
- API responses, logs, traces, analytics, database exports, and browser storage contain no test-secret value.
- Rotation makes the old credential unusable and the new one usable.
- Deletion removes encrypted material and cache entries.
- Provider timeout and quota errors do not leak request headers or bodies.
