FROM denoland/deno:2.9.8 AS builder

WORKDIR /src
COPY . .

RUN deno bundle --config mcp/deno.json --minify --format esm mcp/cli.ts --output /tmp/raw.js \
 && printf 'import { createRequire as __abCreateRequire } from "node:module";\nconst require = __abCreateRequire(import.meta.url);\n' > /tmp/alice-and-bot-mcp.js \
 && cat /tmp/raw.js >> /tmp/alice-and-bot-mcp.js \
 && chmod 0644 /tmp/alice-and-bot-mcp.js \
 && rm /tmp/raw.js

FROM node:22-slim

WORKDIR /app

RUN npm install -g --omit=dev mcp-proxy@6 \
 && npm cache clean --force \
 && printf '{"type":"module"}\n' > /app/package.json \
 && mkdir -p /data \
 && chown node:node /data

COPY --from=builder /tmp/alice-and-bot-mcp.js /app/alice-and-bot-mcp.js

ENV ALICEANDBOT_MCP_CONFIG_DIR=/data

USER node

EXPOSE 8080

CMD ["mcp-proxy", "--host", "0.0.0.0", "--port", "8080", "--", "node", "/app/alice-and-bot-mcp.js"]
