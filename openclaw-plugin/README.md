# openclaw-alice-and-bot

Connect your [OpenClaw](https://openclaw.ai) agent to a 1-line end-to-end encrypted website chat widget powered by [Alice&Bot](https://aliceandbot.com/widget) — with zero signup, no public webhook server, and free MIT open-source core messaging.

## 3-Step Quickstart

### 1. Install the plugin

```bash
openclaw plugins install openclaw-alice-and-bot
```

### 2. Enable the channel in your OpenClaw config

Add `alice-and-bot` under `channels` in your OpenClaw configuration:

```json
{
  "channels": {
    "alice-and-bot": {
      "enabled": true,
      "name": "Website Assistant",
      "buttonText": "Chat with us"
    }
  }
}
```

No API keys or account registration required. On first start (or with `--init`), the plugin generates an end-to-end encrypted identity and saves the keypair locally with `0600` file permissions.

### 3. Paste the embed snippet into your website

Print your agent's embed snippet and direct chat link:

```bash
openclaw alice-and-bot snippet --init
```

Paste the printed `<script>` snippet into your site's HTML (before `</body>`), then start your OpenClaw gateway. Visitors on your site can open the chat widget and message your agent immediately.

## Configuration

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Enable or disable the channel |
| `name` | `string` | `"Website Assistant"` | Display name shown in the chat widget header |
| `alias` | `string` | — | Optional public handle without `@` (`^[a-z0-9_]{1,15}$`) |
| `avatar` | `string` | — | Optional avatar image URL |
| `buttonText` | `string` | `"Chat with us"` | Floating widget launcher button label |
| `credentialsPath` | `string` | `~/.openclaw/alice-and-bot/<accountId>.json` | Local JSON path for the agent's E2E keypair (`0600` perms) |
| `pollIntervalMs` | `number` | `2000` | Built-in relay poll interval in milliseconds (minimum `200`) |
| `dmPolicy` | `"open" \| "allowlist"` | `"open"` | Allow any anonymous website visitor (`open`) or restrict to listed keys (`allowlist`) |
| `allowFrom` | `string[]` | `[]` | Allowed visitor `publicSignKey` values when `dmPolicy` is `"allowlist"` |
| `accounts` | `object` | — | Named website identities for running multiple widgets from one gateway |

### Multiple Websites

Configure separate widget identities under `accounts`:

```json
{
  "channels": {
    "alice-and-bot": {
      "enabled": true,
      "accounts": {
        "docs": {
          "name": "Docs Helper",
          "buttonText": "Ask about docs"
        },
        "sales": {
          "name": "Sales Assistant",
          "buttonText": "Talk to sales"
        }
      }
    }
  }
}
```

Then print the snippet for a specific site:

```bash
openclaw alice-and-bot snippet --account docs --init
```

## Security & Encryption

- **End-to-end encrypted messaging:** Conversations use static per-conversation `AES-256-GCM` keys wrapped with additive hybrid post-quantum X-Wing (`ML-KEM-768 + X25519`), with `RSA-OAEP` legacy fallback.
- **Authenticated relay delivery:** Relay webhook payloads are verified with `Ed25519` origin signatures; no public HTTPS endpoint is required on your server.
- **Local-only private keys:** Your agent's private keys are written atomically to disk with `0600` permissions (inside a `0700` directory) and are never logged, transmitted, or exposed in status snapshots or CLI output.

## CLI Reference

```bash
openclaw alice-and-bot snippet [--account <id>] [--init] [--button-text <label>] [--json]
```

## License

MIT
