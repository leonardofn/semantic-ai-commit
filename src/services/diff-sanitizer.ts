const SENSITIVE_FILE =
  /(^|\/)(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|\.htpasswd|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|credentials(?:\.[^/]*)?|secrets?(?:\.[^/]*)?|[^/]+\.(?:pem|key|p12|pfx|keystore))$/i;

export function isSensitiveFile(path: string): boolean {
  return SENSITIVE_FILE.test(path.replace(/\\/g, '/'));
}

export function redactSecrets(diff: string): { text: string; redacted: boolean } {
  let redacted = false;
  const replace = (text: string): string => {
    redacted = true;
    return text.startsWith('\n') ? '\n[REDACTED]' : '[REDACTED]';
  };
  let text = diff.replace(
    /(?:^|\n)[ +-]?-----BEGIN [^\n-]*PRIVATE KEY-----[\s\S]*?(?:^|\n)[ +-]?-----END [^\n-]*PRIVATE KEY-----/gm,
    replace
  );
  text = text.replace(
    /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|AKIA[0-9A-Z]{16})\b/g,
    replace
  );
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, replace);
  text = text.replace(/\bhttps?:\/\/[^/\s:@]+:[^/\s@]+@/gi, replace);
  text = text.replace(
    /((?:["']?(?:api[_-]?key|(?:access|auth|refresh)[_-]?token|token|(?:client|aws)[_-]?secret(?:[_-]?access[_-]?key)?|private[_-]?key|secret(?:[_-]?(?:key|token))?|password|passwd|authorization)["']?)\s*[:=]\s*)(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;]+)/gi,
    (_match, prefix: string) => {
      redacted = true;
      return `${prefix}[REDACTED]`;
    }
  );
  return { text, redacted };
}
