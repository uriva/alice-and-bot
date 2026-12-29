import { XWing } from "@noble/post-quantum/hybrid.js";
import type { EncryptedAsymmetric } from "./crypto.ts";

export const pqKeyPrefix = "pq1:";
export const pqRefPrefix = "pq1-ref:";
export const pqSeedBytes: number = XWing.lengths.seed ?? 32;
export const pqPublicKeyBytes: number = XWing.lengths.publicKey ?? 1216;
export const pqSecretKeyBytes: number = XWing.lengths.secretKey ?? 32;
export const pqCiphertextBytes: number = XWing.lengths.cipherText ?? 1120;

const aesAlgo = { name: "AES-GCM", length: 256 };
const aesIvLength = 12;
const aesGcmTagLength = 16;
const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/;

const base64ToBytes = (base64: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));

const bytesToBase64 = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));

const decodePqBytes = (
  value: string,
  expectedLength?: number,
): Uint8Array<ArrayBuffer> | null => {
  if (!value.startsWith(pqKeyPrefix)) return null;
  const body = value.slice(pqKeyPrefix.length);
  if (!body || body.length % 4 !== 0 || !base64Pattern.test(body)) return null;
  const bytes = base64ToBytes(body);
  if (expectedLength !== undefined && bytes.length !== expectedLength) {
    return null;
  }
  return bytes;
};

const importRawAesKey = (
  rawKey: Uint8Array,
  usage: KeyUsage[],
): Promise<CryptoKey> =>
  crypto.subtle.importKey(
    "raw",
    new Uint8Array(rawKey),
    aesAlgo,
    false,
    usage,
  );

export const isPqPublicKey = (value: unknown): value is string =>
  typeof value === "string" &&
  decodePqBytes(value, pqPublicKeyBytes) !== null;

export const isPqPrivateKey = (value: unknown): value is string =>
  typeof value === "string" &&
  decodePqBytes(value, pqSecretKeyBytes) !== null;

export const isPqCiphertext = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith(pqKeyPrefix);

export const isPqOnlyPublicKey = (value: unknown): boolean =>
  typeof value === "string" &&
  (value.startsWith(pqRefPrefix) || isPqPublicKey(value));

export const isValidPqCiphertext = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  const raw = decodePqBytes(value);
  return raw !== null &&
    raw.length >= pqCiphertextBytes + aesIvLength + aesGcmTagLength;
};

export const generatePqKeyPair = (): {
  publicKey: string;
  privateKey: string;
} => {
  const { publicKey, secretKey } = XWing.keygen(
    crypto.getRandomValues(new Uint8Array(pqSeedBytes)),
  );
  return {
    publicKey: `${pqKeyPrefix}${bytesToBase64(publicKey)}`,
    privateKey: `${pqKeyPrefix}${bytesToBase64(secretKey)}`,
  };
};

export const derivePqPublicKey = (privateKey: string): string => {
  const secretKey = decodePqBytes(privateKey, pqSecretKeyBytes);
  if (!secretKey) throw new Error("Invalid PQ private key");
  return `${pqKeyPrefix}${bytesToBase64(XWing.getPublicKey(secretKey))}`;
};

export const encryptPq = async <T>(
  publicKey: string,
  data: T,
): Promise<EncryptedAsymmetric<T>> => {
  const pk = decodePqBytes(publicKey, pqPublicKeyBytes);
  if (!pk) throw new Error("Invalid PQ public key");
  const { cipherText, sharedSecret } = XWing.encapsulate(pk);
  const kemBytes = new Uint8Array(cipherText);
  const iv = crypto.getRandomValues(new Uint8Array(aesIvLength));
  const aesKey = await importRawAesKey(sharedSecret, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { ...aesAlgo, iv, additionalData: kemBytes },
      aesKey,
      new TextEncoder().encode(JSON.stringify(data)),
    ),
  );
  const combined = new Uint8Array(
    kemBytes.length + iv.length + ciphertext.length,
  );
  combined.set(kemBytes, 0);
  combined.set(iv, kemBytes.length);
  combined.set(ciphertext, kemBytes.length + iv.length);
  return `${pqKeyPrefix}${bytesToBase64(combined)}` as EncryptedAsymmetric<T>;
};

export const decryptPq = async <T>(
  privateKey: string,
  encrypted: EncryptedAsymmetric<T>,
): Promise<T> => {
  const sk = decodePqBytes(privateKey, pqSecretKeyBytes);
  if (!sk) throw new Error("Invalid PQ private key");
  const raw = decodePqBytes(encrypted);
  if (!raw || raw.length < pqCiphertextBytes + aesIvLength + aesGcmTagLength) {
    throw new Error("Invalid PQ ciphertext");
  }
  const kemBytes = raw.slice(0, pqCiphertextBytes);
  const iv = raw.slice(pqCiphertextBytes, pqCiphertextBytes + aesIvLength);
  const body = raw.slice(pqCiphertextBytes + aesIvLength);
  const sharedSecret = XWing.decapsulate(kemBytes, sk);
  const aesKey = await importRawAesKey(sharedSecret, ["decrypt"]);
  const decrypted = await crypto.subtle.decrypt(
    { ...aesAlgo, iv, additionalData: kemBytes },
    aesKey,
    body,
  );
  return JSON.parse(new TextDecoder().decode(decrypted));
};
