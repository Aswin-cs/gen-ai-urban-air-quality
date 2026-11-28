import { logger } from "./logger";

export interface EnvValidationResult {
  ok: boolean;
  missing: string[];
}

const REQUIRED_ENV_VARS = [
  "NEXTAUTH_SECRET",
  "MONGODB_URI",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
] as const;

function collectMissingEnv(env: Record<string, string | undefined>): string[] {
  const missing: string[] = REQUIRED_ENV_VARS.filter((key) => !env[key]);
  if (!env.GEMINI_API_KEY && !env.GOOGLE_API_KEY) {
    missing.push("GEMINI_API_KEY (or GOOGLE_API_KEY)");
  }
  return missing;
}

/**
 * Validates that required production secrets and configuration exist.
 * Skips throwing during `next build` (`NEXT_PHASE=phase-production-build`) so CI
 * builds without runtime secrets remain clean, while logging a clear error at runtime.
 */
export function validateProductionEnv(options?: {
  env?: Record<string, string | undefined>;
  throwOnMissing?: boolean;
}): EnvValidationResult {
  const env = options?.env ?? process.env;
  const skipCheck = env.NODE_ENV !== "production" || env.NEXT_PHASE === "phase-production-build";
  if (skipCheck) return { ok: true, missing: [] };

  const missing = collectMissingEnv(env);
  if (missing.length === 0) return { ok: true, missing: [] };

  const message = `[Env] Missing required production environment variable(s): ${missing.join(", ")}`;
  logger.error(message);
  if (options?.throwOnMissing) {
    throw new Error(message);
  }
  return { ok: false, missing };
}
