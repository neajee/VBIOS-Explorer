# Security model

VBIOS Explorer is a static, read-only browser application. There is no authentication, API token, server-side session or ROM upload endpoint. BIT tokens are firmware table identifiers, not credentials.

ROM files are untrusted input. Imports are limited to 32 MiB, parsing occurs in a dedicated worker with a 30-second timeout, and obsolete imports are cancelled. Parser limits and range checks reduce resource exhaustion risk but do not constitute a full formal audit. React renders data as text; do not introduce raw HTML rendering for ROM-derived values. The production build blocks network connections via Content Security Policy and permits inline scripts/styles needed for self-contained delivery. Dependencies are installed at build time.

The parser does not verify cryptographic firmware signatures, does not execute init scripts, and does not write firmware. Never flash the synthetic demo ROM. Some legacy parser layouts are experimental and may produce incomplete or inaccurate results.

Report a reproducible security issue privately to the repository maintainer. Include a minimal synthetic input where possible; do not publish proprietary firmware or personal data.
