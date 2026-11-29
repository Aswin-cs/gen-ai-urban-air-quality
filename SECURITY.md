# Security Policy

## Supported Versions

Security updates are applied to the active `master` branch of VayuPulse (`0.1.x`).

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes       |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

- Use GitHub **Private Vulnerability Reporting** (Security → Advisories → Report a vulnerability) for this repository.
- Include a clear description of the issue, reproduction steps or proof of concept, and potential impact.

### Response Expectations

- **Initial acknowledgment:** within 48 hours
- **Triage and severity assessment:** within 5 business days
- **Fix / advisory target:** critical and high-severity issues prioritized for immediate patch release

## Implemented Security Controls

- **Authentication & Authorization (`lib/apiHandler.ts`, `lib/apiAuth.ts`):** All user-scoped API routes use `withAuthApiHandler`, verifying the NextAuth session (`getServerSession`) and scoping database queries/mutations strictly to the authenticated caller's email/user ID.
- **Rate Limiting (`lib/rateLimit.ts`, `lib/constants.ts`):** Per-user and per-IP fixed-window rate limiters with `429 Too Many Requests` and `Retry-After` headers, including strict `5 req/hour` IP limits and `32 KB` payload size caps on the public guest plan route (`POST /api/ai/plan/guest`). Note that the current in-memory limiter is per server instance; in a multi-instance production deployment, replace it with a shared store such as Redis or Upstash.
- **Input Validation & Schema Enforcement (`lib/validation.ts`, `lib/aiPlanValidation.ts`, `lib/onboardingValidation.ts`):** Strict coordinate bounds, length limits, prototype-pollution guards (`__proto__`/`constructor`/`prototype` rejection), MIME/size checks for image uploads, and schema validation on AI outputs.
- **Security Headers & CSP (`next.config.ts`):** `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **Prompt-Injection Hardening (`lib/gemini/prompts.ts`, `lib/chatService.ts`, `lib/tripPlanService.ts`):** User-controlled inputs are stripped of control characters and delimiter look-alikes, length-bounded, and isolated inside delimited `<user_data>` blocks with explicit system-instruction boundaries.
