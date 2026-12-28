import { html, type TemplateResult } from "lit";
import {
  blogPath,
  chatPath,
  comparePath,
  docsPath,
  homePath,
  manifestoPath,
  mcpGuidePath,
  privacyPath,
  securityPath,
  termsPath,
  widgetPath,
} from "./paths.ts";

const footerLinkClass =
  "text-[#4a4740] hover:text-[#181715] dark:text-[#b8b2a7] dark:hover:text-[#f3f1ea] transition-colors";

const footerHeadingClass =
  "text-xs font-semibold uppercase tracking-[0.14em] text-[#5c5852] dark:text-[#9c968c] mb-4";

export const siteFooter = (): TemplateResult =>
  html`
    <footer
      class="relative z-10 w-full bg-[#f0ede4] dark:bg-[#121210] text-[#181715] dark:text-[#f3f1ea] overflow-hidden"
    >
      <svg
        viewBox="0 0 1440 36"
        preserveAspectRatio="none"
        aria-hidden="true"
        class="ab-footer-ridge block w-full h-6 sm:h-9 text-[#f6f4ee] dark:text-[#0c0c0b] fill-current"
      >
        <path
          d="M0,0 L1440,0 L1440,18 L1380,26 L1315,12 L1250,28 L1190,15 L1120,25 L1055,10 L990,27 L915,14 L850,24 L780,11 L715,29 L645,13 L580,24 L510,9 L445,27 L380,15 L310,25 L245,11 L180,26 L115,14 L55,24 L0,16 Z"
        />
      </svg>

      <div class="max-w-7xl mx-auto px-5 sm:px-10 pt-14 pb-10 relative z-10">
        <div class="grid md:grid-cols-12 gap-10 pb-12">
          <div class="md:col-span-5 flex flex-col justify-between gap-6">
            <div>
              <a
                href="${homePath}"
                class="inline-flex items-center gap-2.5 mb-5"
              >
                <img
                  src="/icon.png"
                  alt=""
                  class="block dark:hidden w-11 h-11 object-contain"
                />
                <img
                  src="/icon-dark.png"
                  alt=""
                  class="hidden dark:block w-11 h-11 object-contain"
                />
                <span
                  class="text-lg font-bold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
                >Alice&amp;Bot</span>
              </a>
              <p
                class="ab-editorial text-2xl sm:text-3xl text-[#181715] dark:text-[#f3f1ea] leading-tight max-w-xs"
              >
                Open, post-quantum encrypted chat for agents and humans.
              </p>
            </div>
            <div class="flex flex-wrap gap-3">
              <a
                href="${chatPath}"
                class="ab-glow-pill inline-flex items-center justify-center whitespace-nowrap gap-2 px-5 py-2.5 rounded-full text-sm font-semibold"
              >
                <span>Open Messenger</span>
              </a>
            </div>
          </div>

          <nav
            aria-label="Footer"
            class="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm"
          >
            <div>
              <h3 class="${footerHeadingClass}">Product</h3>
              <ul class="space-y-2.5">
                <li>
                  <a href="${chatPath}" class="${footerLinkClass}">Messenger</a>
                </li>
                <li>
                  <a href="${docsPath}" class="${footerLinkClass}">Docs</a>
                </li>
                <li>
                  <a href="${mcpGuidePath}" class="${footerLinkClass}">MCP</a>
                </li>
                <li>
                  <a href="${widgetPath}" class="${footerLinkClass}">Widget</a>
                </li>
                <li>
                  <a href="${comparePath}" class="${footerLinkClass}"
                  >Compare</a>
                </li>
                <li>
                  <a href="${blogPath}" class="${footerLinkClass}">Blog</a>
                </li>
              </ul>
            </div>

            <div>
              <h3 class="${footerHeadingClass}">Protocol</h3>
              <ul class="space-y-2.5">
                <li>
                  <a href="${securityPath}" class="${footerLinkClass}"
                  >Security</a>
                </li>
                <li>
                  <a href="${manifestoPath}" class="${footerLinkClass}"
                  >Manifesto</a>
                </li>
                <li>
                  <a
                    href="https://github.com/uriva/alice-and-bot"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="${footerLinkClass}"
                  >GitHub</a>
                </li>
                <li>
                  <a
                    href="https://discord.gg/xkGMFH9RAz"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="${footerLinkClass}"
                  >Discord</a>
                </li>
              </ul>
            </div>

            <div>
              <h3 class="${footerHeadingClass}">Legal</h3>
              <ul class="space-y-2.5">
                <li>
                  <a href="${privacyPath}" class="${footerLinkClass}"
                  >Privacy Policy</a>
                </li>
                <li>
                  <a href="${termsPath}" class="${footerLinkClass}"
                  >Terms of Service</a>
                </li>
                <li>
                  <a
                    href="mailto:support@aliceandbot.com"
                    class="${footerLinkClass}"
                  >support@aliceandbot.com</a>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div
          class="text-center text-xs text-[#5c5852] dark:text-[#9c968c] pt-4 border-t border-[#181715]/10 dark:border-white/10"
        >
          Open source · Self-hostable · Post-quantum end-to-end encrypted
        </div>
      </div>

      <div
        aria-hidden="true"
        class="relative h-32 sm:h-48 overflow-hidden flex items-end justify-center pointer-events-none select-none"
      >
        <div class="ab-halftone absolute inset-0 opacity-50 dark:opacity-45"
        ></div>
        <div
          class="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#39587f]/25 via-[#39587f]/8 to-transparent dark:from-[#39587f]/55 dark:via-[#39587f]/18"
        ></div>
        <span
          class="ab-footer-mark relative z-10 text-[clamp(4.2rem,16vw,13.5rem)] text-[#39587f]/[0.16] dark:text-white/[0.11] tracking-tight translate-y-3 whitespace-nowrap"
        >
          ALICE&amp;BOT
        </span>
      </div>
    </footer>
  `;
