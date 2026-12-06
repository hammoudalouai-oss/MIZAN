export const PBKDF2_ITERATIONS = 210_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array | null {
  try {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeSha256Hex(salt: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}:mizan_vault_v1`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(digest));
}

async function computePbkdf2Base64(
  salt: Uint8Array,
  pin: string,
  iterations: number
): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toBase64(new Uint8Array(bits));
}

export async function hashVaultPin(pin: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hashB64 = await computePbkdf2Base64(salt, pin, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${hashB64}`;
}

export async function verifyVaultPinWithStatus(
  inputPin: string,
  storedPin: string | null | undefined
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedPin) return { valid: false, needsRehash: false };

  if (storedPin.startsWith('pbkdf2$')) {
    const parts = storedPin.split('$');
    if (parts.length !== 4) return { valid: false, needsRehash: false };
    const iterations = Number.parseInt(parts[1], 10);
    const salt = fromBase64(parts[2]);
    const expectedB64 = parts[3];
    if (!Number.isFinite(iterations) || iterations < 10_000 || !salt || !expectedB64) {
      return { valid: false, needsRehash: false };
    }
    const actualB64 = await computePbkdf2Base64(salt, inputPin, iterations);
    const valid = constantTimeEqual(actualB64, expectedB64);
    return {
      valid,
      needsRehash: valid && iterations < PBKDF2_ITERATIONS,
    };
  }

  if (storedPin.startsWith('sha256$')) {
    const parts = storedPin.split('$');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, expectedHex] = parts;
    const actualHex = await computeSha256Hex(salt, inputPin);
    const valid = constantTimeEqual(actualHex, expectedHex);
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}

export async function verifyVaultPin(
  inputPin: string,
  storedPin: string | null | undefined
): Promise<boolean> {
  const res = await verifyVaultPinWithStatus(inputPin, storedPin);
  return res.valid;
}
