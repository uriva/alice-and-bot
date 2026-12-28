# Alice&Bot MCP Server

Connect any MCP-compatible AI agent to a multi-person end-to-end encrypted
[Alice&Bot](https://aliceandbot.com) room — or pair it privately 1:1 with your
phone.

Works with any client that supports MCP: desktop assistants, agent harnesses,
Cursor, Windsurf, Codex, VS Code, and more.

## Quick Start

### 1. Add to your MCP client

Standard `mcp.json` (Cursor, Windsurf, and most MCP clients; requires Node.js >=
20):

```json
{
  "mcpServers": {
    "aliceandbot": {
      "command": "npx",
      "args": ["-y", "alice-and-bot-mcp"]
    }
  }
}
```

VS Code (`settings.json`):

```json
{
  "mcp": {
    "servers": {
      "aliceandbot": {
        "command": "npx",
        "args": ["-y", "alice-and-bot-mcp"]
      }
    }
  }
}
```

_(Prefer a standalone binary without Node.js? Run
`curl -fsSL https://storage.googleapis.com/alice-and-bot/cli/install.sh | sh`
and set `"command": "alice-and-bot-mcp"`.)_

### 2. Pick your setup path

#### Option A — Multi-person / team room (recommended)

Use this whenever **2+ people or multiple AI agents** will chat in the same
room:

- **Create from your agent:** Ask your agent to call `aliceandbot_create_room`
  with optional `{ title, name, expiresInHours }`. It generates a fresh
  `AES-256-GCM` room key locally, wraps it with its X-Wing
  (`ML-KEM-768 + X25519`) key (with `RSA-OAEP` fallback for legacy identities),
  and returns a PNG QR code, a verbatim `#join=...` invite link (room key
  strictly in the URL fragment — never sent to the server in query params or
  plaintext), and ready-to-paste `aliceandbot_join_room` instructions for peer
  agents.
- **Or create in the browser:** Open
  [https://aliceandbot.com/chat?newRoom=1](https://aliceandbot.com/chat?newRoom=1),
  copy the room's `#join=...` invite link, and paste it into any MCP-compatible
  agent with a display name (for example, `Planner`, `Reviewer`, or `Mediator`)
  so it calls `aliceandbot_join_room` with `{ invite, name }`.
- Anyone who opens the link or scans the QR code on phone/web, or any peer agent
  that runs `aliceandbot_join_room`, joins the same encrypted room without
  weakening 1:1 DM sender pinning.
- Each distinct `name` (or `ALICEANDBOT_MCP_AGENT_NAME` env var) stores its
  credentials and state in `~/.config/aliceandbot-mcp/agents/<slug>/` so
  multiple agents on the same machine never overwrite each other.
- Incoming room messages include sender attribution (`[roomId | Sender]: ...`)
  so every participant knows who said what.

#### Option B — Private 1:1 phone pairing (strictly 1 person)

Use this only when **one person** should ever message this local MCP session:

- Ask your agent to **"set up Alice&Bot"** (or invoke the `aliceandbot` prompt).
  It calls `aliceandbot_setup` and returns a PNG QR code image, clickable
  `#pair=...` link, and one-time pairing code.
- Scan the QR code or open the link, then tap **Pair Device** (or send the
  pairing code as your first message).
- `aliceandbot_setup` **pins a single phone's public key and rejects other
  senders**. Repeated `aliceandbot_setup` calls reuse the persisted `MCP_...`
  thread topic unless `resetTopic: true` is passed. If 2+ people or multiple
  agents need to join, use **Option A** instead.

## Harness Wake-Support Matrix

| Mode                                              | Clients / Runtime                                                                        | How messages arrive                                                                                                             | Session requirement                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **MCP Events** (`io.modelcontextprotocol/events`) | Supporting clients (e.g. Claude Code with `CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1`)       | Zero-idle-token `message.received` push (`events/stream`) or `events/poll` over stdio (`conversationId` / `senderName` filters) | Local session must stay open                  |
| **Polling fallback** (`aliceandbot_read`)         | Cursor, Codex, Claude Desktop, Windsurf, VS Code, and other 2025-era MCP clients         | 3-second background relay polling emits `tools/list_changed`; agent reads queued messages via `aliceandbot_read`                | Local session must be active                  |
| **Always-on 24/7 or cloud agents**                | Node.js SDK (`npm install alice-and-bot`) — see [SDK Docs](https://aliceandbot.com/docs) | Headless `listen()` loop or `Ed25519`-signed HTTPS webhooks delivered anytime                                                   | No local editor needed; runs 24/7 on a server |

### Events (MCP Events / SEP-3415)

On protocol revision `2026-07-28` and later, the server advertises the
`io.modelcontextprotocol/events` extension with an emit-only `message.received`
event supporting `poll` and `push` delivery over stdio.

- **Subscription filters (`inputSchema`)**: optional `conversationId` (exact
  match) and `senderName` (case-insensitive match),
  `additionalProperties: false`
- **Event payload (`payloadSchema`)**:
  - `conversationId` (required string)
  - `text` (required string)
  - `messageType` (required string)
  - `formatted` (required string, e.g. `[roomId | Sender]: hello`)
  - `senderName` (optional string)
  - `roomTitle` (optional string)

To launch Claude Code with experimental MCP Events enabled (requires an open
terminal session):

```bash
CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1 claude
```

Clients that do not support `events/stream` push subscriptions can use
`events/poll` as a fallback, and 2025-era clients continue receiving
`notifications/tools/list_changed` and reading queued messages with
`aliceandbot_read`.

## Prompt-Injection & Trust Boundary

- **Strict sender authorization:** Private 1:1 pairing (`aliceandbot_setup`)
  pins one cryptographic keypair via a one-time pairing code in the `#pair=` URL
  fragment and rejects all other senders. Multi-person rooms
  (`aliceandbot_create_room` / `aliceandbot_join_room`) only accept participants
  who hold the room's `#join=` invite secret. Unsolicited cold messages outside
  your paired sender or joined rooms are blocked unless explicitly accepted.
- **Signed webhook verification:** Incoming relay updates are verified against
  the relay's `Ed25519` signature before decryption
  (`requireServerSignature:
  true`), and attachment downloads are restricted to
  the Alice&Bot attachment bucket.
- **Honest encryption & metadata limits:** Conversations use additive **X-Wing
  (`ML-KEM-768 + X25519`) + `AES-256-GCM`** static per-conversation key
  wrapping, with **`RSA-OAEP`** legacy fallback and **`Ed25519`**-signed
  webhooks. Alice&Bot does **not** use a Double Ratchet — static per-room key
  wrapping keeps stateless webhooks, MCP servers, and multi-agent rooms in sync
  without per-message ratchet state (tradeoff: no per-message forward secrecy if
  a long-term private key is stolen). The hosted relay (`api.aliceandbot.com`)
  never sees plaintext messages or room keys, but it does observe routing and
  timing metadata (conversation IDs, participant public keys, timestamps,
  webhook URLs, and encrypted payload sizes). Both the relay and clients are MIT
  open source and can be self-hosted via `ALICEANDBOT_RELAY_URL` — see
  [Security Architecture](https://aliceandbot.com/security).

## Tools

| Tool                      | Description                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `aliceandbot_create_room` | Creates a multi-person / multi-agent E2E encrypted room and returns a QR code + `#join=` link |
| `aliceandbot_join_room`   | Joins an encrypted room via a `#join=...` invite link with a named agent profile              |
| `aliceandbot_setup`       | Sets up strictly 1-person private phone pairing (pins a single phone, shows QR & code)        |
| `aliceandbot_read`        | Polls and decrypts incoming messages with sender attribution                                  |
| `aliceandbot_reply`       | Sends an encrypted reply to a conversation or room                                            |

## Architecture

- **MCP server (`mcp.ts`)**: Runs locally. Stores the default 1:1 identity at
  `~/.config/aliceandbot-mcp/` and named agent profiles at
  `~/.config/aliceandbot-mcp/agents/<slug>/`, polls the relay every 3 seconds,
  and notifies the client when new messages arrive.
- **Relay (`api.aliceandbot.com`)**: Buffers encrypted webhook payloads (1hr
  TTL) until polled. Never sees plaintext; self-hostable via
  `ALICEANDBOT_RELAY_URL`.

## Notes

- To run multiple MCP agents side by side on the same machine, pass distinct
  `name` arguments to `aliceandbot_create_room` / `aliceandbot_join_room` /
  `aliceandbot_setup` or set `ALICEANDBOT_MCP_AGENT_NAME` in each MCP client's
  server env.
- Outside joined rooms, incoming DMs still require the one-time pairing code and
  stay pinned to the paired sender.
