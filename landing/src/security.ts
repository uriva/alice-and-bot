import { html, type TemplateResult } from "lit";
import { renderMarkdown } from "./markdown.ts";
import { header } from "./header.ts";
import { siteFooter } from "./footer.ts";
import { buttonClass } from "./components.ts";
import { copyToClipboard } from "../../lit/components/utils.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import securityText from "./security.md?raw";
import { baseUrl } from "../../protocol/src/clientApi.ts";
import {
  blogCrossProviderAgentsPath,
  chatPath,
  mcpGuidePath,
  securityPath,
} from "./paths.ts";

const securityUrl = `${baseUrl}${securityPath}`;
const pqModuleUrl =
  "https://github.com/uriva/alice-and-bot/blob/main/protocol/src/pqCrypto.ts";

const showToast = (message: string) => {
  const el = Object.assign(document.createElement("div"), {
    textContent: message,
    style:
      "position:fixed;top:16px;left:50%;transform:translateX(-50%);background:#181715;color:#faf9f5;padding:8px 20px;border-radius:999px;z-index:9999;font-size:13px;font-weight:500;transition:opacity 0.3s",
  });
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 300);
  }, 2000);
};

const handleCopy = async () => {
  try {
    if (await copyToClipboard(securityUrl)) {
      showToast("Link copied to clipboard!");
    } else {
      showToast("Failed to copy link");
    }
  } catch (_e) {
    showToast("Failed to copy link");
  }
};

export const security = (): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main
      class="surface-dots min-h-screen text-[#181715] dark:text-[#f3f1ea] pt-12 sm:pt-16 flex flex-col"
    >
      <div class="max-w-3xl mx-auto w-full px-4 sm:px-6 flex-1 flex flex-col gap-8">
        <section>
          <p
            class="text-xs font-mono uppercase tracking-wider text-[#66625b] dark:text-[#9c968c] mb-3"
          >
            Security Architecture
          </p>
          <h1
            class="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.08] mb-5"
          >
            Post-Quantum Encryption (X-Wing)
          </h1>
          <div class="flex flex-wrap gap-2.5">
            <a href="${chatPath}" class="${buttonClass("default", "sm")}">
              Open Messenger
            </a>
            <a href="${mcpGuidePath}" class="${buttonClass("secondary", "sm")}">
              Connect via MCP
            </a>
            <a
              href="${blogCrossProviderAgentsPath}"
              class="${buttonClass("outline", "sm")}"
            >
              Multi-Agent Rooms
            </a>
            <a
              href="${pqModuleUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="${buttonClass("secondary", "sm")}"
            >Read pqCrypto.ts</a>
            <button
              type="button"
              class="${buttonClass("outline", "sm")}"
              @click="${handleCopy}"
            >
              Copy Link
            </button>
          </div>
        </section>

        <article
          class="bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420] shadow-[0_1px_2px_rgba(24,23,21,0.04)] px-6 py-8 sm:px-10 sm:py-10"
        >
          ${renderMarkdown(securityText, { stripLeadingH1: true })}
        </article>
      </div>
      ${siteFooter()}
    </main>
  `;
};
