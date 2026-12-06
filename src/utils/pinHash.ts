function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function computeSha256Hex(salt: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}:mizan_vault_v1`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(digest));
}

export async function hashVaultPin(pin: string): Promise<string> {
  const salt = generateSaltHex();
  const sha = await computeSha256Hex(salt, pin);
  return `sha256$${salt}$${sha}`;
}

export async function verifyVaultPin(
  inputPin: string,
  storedPin: string | null | undefined
): Promise<boolean> {
  if (!storedPin || !storedPin.startsWith('sha256$')) return false;
  const parts = storedPin.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const actualHex = await computeSha256Hex(salt, inputPin);
  return actualHex === expectedHex;
}
