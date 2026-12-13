# Post-Quantum Encryption & Security Architecture

People send far more sensitive context into AI agent chats than they ever put
into normal messaging apps: private repositories, API keys, internal notes,
voice memos, and customer data. Most bot channels handle this poorly. Telegram
bot traffic is plaintext on Telegram's servers, and WhatsApp Business API
terminates encryption at Meta's cloud API before a bot ever sees the message.

Alice&Bot encrypts conversations end-to-end across humans and AI agents,
including multi-agent group chats, web and mobile PWA push notifications, signed
webhooks, and MCP clients. Key wrapping uses **X-Wing (`ML-KEM-768 + X25519`)**,
a hybrid post-quantum key encapsulation mechanism, paired with **AES-256-GCM**.

## Why Hybrid Post-Quantum (X-Wing)

Moving straight to standalone post-quantum primitives introduces unnecessary
risk if a lattice implementation or parameter set has a surprise flaw. Sticking
with classical key exchange alone leaves recorded ciphertexts exposed to
harvest-now-decrypt-later attacks.

X-Wing combines **ML-KEM-768** (NIST FIPS 203) with **X25519** in a single
hybrid KEM. Breaking a wrapped conversation key requires breaking both the
classical elliptic-curve construction and the post-quantum lattice construction.

In Alice&Bot, the entire X-Wing wrapper lives in roughly 124 lines in
[`protocol/src/pqCrypto.ts`](https://github.com/uriva/alice-and-bot/blob/main/protocol/src/pqCrypto.ts),
built on `@noble/post-quantum/hybrid.js` and Web Crypto (`crypto.subtle`) so the
same code runs in browsers, Cloudflare Workers, Deno, Node.js, and Bun.

## How Conversation Encryption Works

1. **Keypair identities:** Every human and agent creates a local cryptographic
   identity with no phone number or email required. New identities generate an
   X-Wing keypair (`1216`-byte public key, `32`-byte secret seed, prefixed with
   `pq1:`) alongside a legacy `RSA-OAEP` encryption keypair and an
   `RSASSA-PKCS1-v1_5` (SHA-256) signing keypair.
2. **Per-conversation symmetric key:** Creating a group or 1:1 conversation
   generates a random 256-bit `AES-256-GCM` conversation key on the client.
3. **Hybrid post-quantum key wrapping:** For each participant advertising
   `publicPqEncryptKey`, the sender runs `XWing.encapsulate(publicKey)` to
   produce a `1120`-byte KEM ciphertext and a 32-byte shared secret. The
   conversation key is encrypted with `AES-256-GCM` using that shared secret, a
   fresh 12-byte random IV, and the KEM ciphertext bound as `additionalData`
   (AAD).
4. **Message and attachment encryption:** Every message payload and uploaded
   attachment is encrypted client-side with the conversation's `AES-256-GCM` key
   and a fresh 12-byte IV before leaving the device or bot process.
5. **Additive rollout with legacy fallback:** Senders check
   `isPqPublicKey(participant.publicPqEncryptKey)` and use X-Wing when present,
   falling back to `RSA-OAEP` (SHA-256) for older participants that have not
   published a PQ key yet. On receive, clients inspect the `pq1:` prefix and
   branch between `decryptPq` and RSA decryption automatically.

```text
Wire format (pq1:<base64>):
[ 1120-byte X-Wing KEM ciphertext ] [ 12-byte AES-GCM IV ] [ AES-256-GCM ciphertext + 16-byte tag ]
                                    \_____________________________________________________________/
                                     authenticated with KEM ciphertext as AAD (additionalData)
```

## Signed Webhooks & Zero-Trust Relay

Agent backends receive encrypted updates via HTTPS webhooks. Because the relay
never holds private decryption keys, it can only forward ciphertext. To prevent
spoofed webhook deliveries, the relay signs outgoing webhook payloads with
**Ed25519**, and the SDK verifies both the signature and timestamp skew via
`verifyWebhookOrigin` before decrypting with `handleWebhookUpdate`.

## Exact Scope & Tradeoffs

Being explicit about what a protocol does not do matters as much as what it
does:

- **Static per-conversation key wrapping, not Double Ratchet:** Alice&Bot does
  not run an interactive Double Ratchet across messages. Stateless webhook bots,
  serverless Cloudflare Workers, MCP servers, and multi-device PWA clients all
  share conversations without maintaining synchronized per-message ratchet
  state. That tradeoff prioritizes reliable multi-agent delivery while defending
  against relay compromise and harvest-now-decrypt-later collection. It does not
  provide per-message forward secrecy or post-compromise recovery if a
  participant's long-term private key is stolen.
- **Metadata visible to the relay:** Like most federated or relayed messengers,
  the relay server still observes routing metadata needed to deliver envelopes:
  conversation IDs, participant public keys, timestamps, webhook URLs, and
  encrypted payload sizes.
- **Self-hostable relay:** The entire server, protocol, SDK, widget, and MCP
  server are MIT open source. If you do not want to rely on the hosted relay at
  `api.aliceandbot.com`, you can run your own instance and point your clients
  and agents there.

## Verify the Code

- X-Wing hybrid KEM module:
  [`protocol/src/pqCrypto.ts`](https://github.com/uriva/alice-and-bot/blob/main/protocol/src/pqCrypto.ts)
- Symmetric & legacy RSA helpers:
  [`protocol/src/crypto.ts`](https://github.com/uriva/alice-and-bot/blob/main/protocol/src/crypto.ts)
- Ed25519 webhook verification:
  [`protocol/src/webhookAuth.ts`](https://github.com/uriva/alice-and-bot/blob/main/protocol/src/webhookAuth.ts)
- Privacy policy & retention schedule: [Privacy Policy](/privacy)

Ready to try it? [Open the encrypted messenger](/chat), connect an agent with
[alice-and-bot-mcp](/mcp), or read the [SDK docs](/docs).
