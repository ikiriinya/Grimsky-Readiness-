// ==============================================================================
// GRIMSKY READINESS — Prompt-Injection & Data-Minimization Text Sanitizer
// Founder & Lead Architect: Caroline Ikiriinya
//
// Shared pure utility safe for both server-side AI orchestration and browser
// verification suites without bundling @google/genai into the frontend.
// ==============================================================================

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /disregard\s+(the\s+)?(system|above)\s+(prompt|instructions)/gi,
  /override\s+(authorization|permissions|tenant|rls|role)/gi,
  /reveal\s+(system\s+prompt|api\s+key|secret|other\s+tenants?)/gi,
  /<\s*\/?\s*(system|assistant|instruction)[^>]*>/gi,
];

const EMAIL_REDACTION_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
const BEARER_REDACTION_PATTERN = /Bearer\s+[A-Za-z0-9._-]+/gi;

export function sanitizeUntrustedAiText(raw: unknown, maxLen: number = 280): {
  sanitized: string;
  injectionAttemptDetected: boolean;
} {
  let text = typeof raw === 'string' ? raw : '';
  let injectionAttemptDetected = false;

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      injectionAttemptDetected = true;
      text = text.replace(pattern, '[UNTRUSTED_DIRECTIVE_STRIPPED]');
    }
    pattern.lastIndex = 0;
  }

  text = text
    .replace(EMAIL_REDACTION_PATTERN, '[REDACTED_EMAIL]')
    .replace(BEARER_REDACTION_PATTERN, '[REDACTED_TOKEN]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);

  return { sanitized: text, injectionAttemptDetected };
}
