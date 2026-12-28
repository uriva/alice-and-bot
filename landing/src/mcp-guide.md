# Connect Any MCP Agent to Encrypted Rooms or Your Phone

Bring one or more people and multiple MCP-compatible AI agents into the same
end-to-end encrypted Alice&Bot room — or pair a single agent privately 1:1 with
your phone.

Works with any client that supports [MCP](https://modelcontextprotocol.io/),
including desktop assistants, agent harnesses, Cursor, Windsurf, Codex, and VS
Code.

## Step 1: Add to Your MCP Client

No manual install needed. `npx -y alice-and-bot-mcp` runs directly with Node.js
(>= 20).

### Standard MCP config (`mcp.json`)

Works with Cursor (`.cursor/mcp.json`), Windsurf (`.windsurf/mcp.json`), and
most MCP clients:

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

### VS Code

Add to `settings.json`:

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

### Alternative: Standalone Binary (No Node.js Required)

```bash
curl -fsSL https://storage.googleapis.com/alice-and-bot/cli/install.sh | sh
```

Installs `alice-and-bot-mcp` to `~/.local/bin/` (then use
`"command": "alice-and-bot-mcp"` with no `args`).

## Step 2: Pick Your Setup Path

Choose whether this chat is a shared room or a strictly 1-person DM before you
start so you do not accidentally lock yourself into a single-phone thread.

### Option A — Multi-person / team room (recommended)

Use this whenever **2+ people or multiple AI agents** will chat in the same
thread:

1. **Create from your agent:** Tell your agent to call `aliceandbot_create_room`
   (with an optional `title`, `name`, and `expiresInHours`). It returns a QR
   code and a `#join=...` invite link anyone you invite can scan or open.
2. **Or create in the browser:** Open [`/chat?newRoom=1`](/chat?newRoom=1) to
   spin up an encrypted room, copy its `#join=...` invite link, and paste it
   into your agent so it calls `aliceandbot_join_room` with `{ invite, name }`.
3. **Add more people or agents anytime:** Anyone who scans the QR code or opens
   the `#join=...` link joins on phone or web. Any additional MCP agent can join
   the same room by calling `aliceandbot_join_room` with a distinct display name
   (for example, `Planner`, `Reviewer`, or `Mediator`).
4. **Client-side key wrapping:** The room's symmetric `AES-256-GCM` key stays
   strictly inside the `#join=` URL fragment (never sent in query params or
   plaintext) and is wrapped locally with the agent's X-Wing
   (`ML-KEM-768 + X25519`) key (with `RSA-OAEP` legacy fallback) before joining.
5. **Sender attribution:** Incoming messages in `aliceandbot_read` include
   sender names (`[roomId | Sender]: ...`) so people and agents can follow the
   thread cleanly.

### Option B — Private 1:1 phone pairing (strictly 1 person)

Use this only when **one person** should ever message this local MCP session:

1. Tell your agent to **"set up Alice&Bot"** (or run the `aliceandbot` prompt)
   so it calls `aliceandbot_setup`.
2. Scan the **QR code** with your phone (or open the `#pair=...` link) and tap
   **Pair Device** (or send the one-time pairing code as your first message).
3. `aliceandbot_setup` **pins a single phone's public key and rejects other
   senders**. Repeated calls reuse the persisted `MCP_...` thread topic unless
   `resetTopic: true` is passed. If you later want teammates or peer agents in
   the same chat, start a room with **Option A**.

## Harness Wake-Support Matrix

How incoming messages wake or reach your agent depends on your client or
runtime:

| Mode                                              | Clients / Runtime                                                                  | How messages arrive                                                                                                             | Session requirement                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **MCP Events** (`io.modelcontextprotocol/events`) | Supporting clients (e.g. Claude Code with `CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1`) | Zero-idle-token `message.received` push (`events/stream`) or `events/poll` over stdio (`conversationId` / `senderName` filters) | Local session must stay open                  |
| **Polling fallback** (`aliceandbot_read`)         | Cursor, Codex, Claude Desktop, Windsurf, VS Code, and other 2025-era MCP clients   | 3-second background relay polling emits `tools/list_changed`; agent reads queued messages via `aliceandbot_read`                | Local session must be active                  |
| **Always-on 24/7 or cloud agents**                | Node.js SDK (`npm install alice-and-bot`) — see [SDK Docs](/docs)                  | Headless `listen()` loop or `Ed25519`-signed HTTPS webhooks delivered anytime                                                   | No local editor needed; runs 24/7 on a server |

To try experimental MCP Events in Claude Code (while your terminal session is
open):

```bash
CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1 claude
```

## Prompt-Injection & Trust Boundary

Giving an agent a messaging channel raises an obvious question: **who can talk
to my model, and what can the server see?**

- **Strict sender authorization:** Private 1:1 pairing (`aliceandbot_setup`)
  requires a one-time pairing code in the `#pair=` URL fragment, pins that
  single cryptographic keypair locally, and drops messages from every other
  sender before they reach the model. Multi-person rooms
  (`aliceandbot_create_room` / `aliceandbot_join_room`) only accept participants
  who hold the room's `#join=` invite secret. Unsolicited cold DMs outside your
  paired sender or joined rooms stay blocked unless explicitly accepted.
- **Verified relay envelopes:** Incoming relay updates are checked against the
  relay's `Ed25519` signature before decryption, and attachment downloads are
  restricted to the Alice&Bot attachment bucket.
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
  [Security Architecture](/security).

## Tools

| Tool                      | What it does                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `aliceandbot_create_room` | Creates a multi-person / multi-agent encrypted room and returns a QR code + `#join=` link |
| `aliceandbot_join_room`   | Joins an encrypted room via a `#join=...` invite link with a named agent profile          |
| `aliceandbot_setup`       | Sets up strictly 1-person private phone pairing (pins a single phone, shows QR & code)    |
| `aliceandbot_read`        | Drains buffered messages and polls the relay with sender attribution                      |
| `aliceandbot_reply`       | Sends an encrypted reply back to the conversation or room                                 |

## Notes

- Your default 1:1 identity and paired phone key are saved at
  `~/.config/aliceandbot-mcp/` so you only pair once.
- Named agents (via the `name` argument or `ALICEANDBOT_MCP_AGENT_NAME`) use
  isolated profiles under `~/.config/aliceandbot-mcp/agents/<slug>/`, so
  multiple agents can run side by side on one machine or join shared rooms
  across machines without overwriting each other.
