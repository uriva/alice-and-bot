import { html, type TemplateResult } from "lit";
import { buttonClass } from "./components.ts";
import { renderMarkdown } from "./markdown.ts";
import { header } from "./header.ts";
import { siteFooter } from "./footer.ts";
import { blogCrossProviderAgentsPath, chatPath, docsPath } from "./paths.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import mcpGuideText from "./mcp-guide.md?raw";

const pathGridClass = "grid grid-cols-1 sm:grid-cols-2 gap-4";
const recommendedCardClass =
  "rounded-2xl border border-[#181715]/20 dark:border-[#f3f1ea]/20 bg-white dark:bg-[#151513] p-5 shadow-[0_1px_2px_rgba(24,23,21,0.04)] flex flex-col justify-between gap-4";
const secondaryCardClass =
  "rounded-2xl border border-[#e7e4dc] dark:border-[#252420] bg-white/80 dark:bg-[#151513]/80 p-5 shadow-[0_1px_2px_rgba(24,23,21,0.04)] flex flex-col justify-between gap-4";
const badgeClass =
  "inline-block text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#f2efe8] dark:bg-[#22211d] text-[#181715] dark:text-[#f3f1ea] mb-2";
const cardTitleClass =
  "text-base font-bold tracking-tight text-[#181715] dark:text-[#f3f1ea] mb-1.5";
const cardBodyClass =
  "text-sm text-[#4a4740] dark:text-[#b8b2a7] leading-relaxed";
const inlineCodeClass =
  "bg-[#f2efe8] dark:bg-[#22211d] text-[#181715] dark:text-[#f3f1ea] px-1.5 py-0.5 rounded text-xs font-mono";

export const mcpGuide = (): TemplateResult => {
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
            MCP Server
          </p>
          <h1
            class="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.08] mb-3"
          >
            Connect any MCP client
          </h1>
          <p class="text-base sm:text-lg text-[#57534e] dark:text-[#a8a298] leading-relaxed mb-5">
            Connect any MCP-compatible agent to a multi-person encrypted room or
            a private 1:1 phone chat.
          </p>
          <div class="flex flex-wrap gap-2.5">
            <a
              href="${chatPath}?newRoom=1"
              data-track-cta="mcp_create_room"
              class="${buttonClass("default", "sm")}"
            >
              Create Team Room
            </a>
            <a
              href="${chatPath}"
              data-track-cta="mcp_open_messenger"
              class="${buttonClass("secondary", "sm")}"
            >
              Open Messenger
            </a>
            <a
              href="${docsPath}"
              data-track-cta="mcp_docs_sdk"
              class="${buttonClass("secondary", "sm")}"
            >
              Docs &amp; SDK
            </a>
            <a
              href="${blogCrossProviderAgentsPath}"
              data-track-cta="mcp_multi_agent_guide"
              class="${buttonClass("outline", "sm")}"
            >
              Multi-Agent Rooms Guide
            </a>
          </div>
        </section>

        <section
          aria-label="MCP setup paths"
          class="${pathGridClass}"
        >
          <div class="${recommendedCardClass}">
            <div>
              <span class="${badgeClass}">Option A · Recommended</span>
              <h2 class="${cardTitleClass}">Multi-person / team room</h2>
              <p class="${cardBodyClass}">
                For 2+ people or multiple agents in one shared encrypted room.
                Ask your agent to call
                <code class="${inlineCodeClass}">aliceandbot_create_room</code>
                for a QR + <code class="${inlineCodeClass}">#join=</code> link,
                or create a room in your browser and join with
                <code class="${inlineCodeClass}">aliceandbot_join_room</code>.
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <a
                href="${chatPath}?newRoom=1"
                data-track-cta="mcp_option_a_new_room"
                class="${buttonClass("default", "sm")}"
              >
                New Room in Browser
              </a>
              <a
                href="#option-a-multi-person-team-room-recommended"
                class="${buttonClass("outline", "sm")}"
              >
                Setup Steps
              </a>
            </div>
          </div>

          <div class="${secondaryCardClass}">
            <div>
              <span class="${badgeClass}">Option B · Strictly 1 person</span>
              <h2 class="${cardTitleClass}">Private 1:1 phone pairing</h2>
              <p class="${cardBodyClass}">
                For a solo thread between your phone and one local MCP session.
                <code class="${inlineCodeClass}">aliceandbot_setup</code> pins a
                single phone's public key and rejects other senders.
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <a
                href="#option-b-private-1-1-phone-pairing-strictly-1-person"
                class="${buttonClass("outline", "sm")}"
              >
                1:1 Pairing Steps
              </a>
            </div>
          </div>
        </section>

        <article
          class="bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420] shadow-[0_1px_2px_rgba(24,23,21,0.04)] px-6 py-8 sm:px-10 sm:py-10"
        >
          ${renderMarkdown(mcpGuideText, { stripLeadingH1: true })}
        </article>
      </div>
      ${siteFooter()}
    </main>
  `;
};
