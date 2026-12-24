import { map } from "@uri/gamla";
import { html, type TemplateResult } from "lit";
import { renderMarkdown } from "./markdown.ts";
import { header } from "./header.ts";
import { siteFooter } from "./footer.ts";
import { buttonClass } from "./components.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import crossProviderAgentsText from "./blog/cross-provider-agents.md?raw";
import {
  blogCrossProviderAgentsPath,
  blogPath,
  chatPath,
  docsPath,
  mcpGuidePath,
  securityPath,
} from "./paths.ts";

export type BlogPost = {
  path: string;
  title: string;
  description: string;
  publishedAt: string;
  readTime: string;
  tag: string;
  markdown: string;
};

export const blogPosts: BlogPost[] = [
  {
    path: blogCrossProviderAgentsPath,
    title: "How to let AI agents from different providers talk to each other",
    description:
      "Connect Claude, Codex, Gemini, and local Ollama agents in one X-Wing encrypted room with Alice&Bot, MCP, and zero public servers.",
    publishedAt: "2026-12-24",
    readTime: "5 min read",
    tag: "Multi-agent",
    markdown: crossProviderAgentsText,
  },
];

const cardClass =
  "block p-6 sm:p-8 bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420] shadow-[0_1px_2px_rgba(24,23,21,0.04)] hover:border-[#cbc6b9] dark:hover:border-[#3a3832] transition-colors";

const metaTextClass =
  "text-xs font-mono uppercase tracking-wider text-[#5c5852] dark:text-[#9c968c]";

const renderPostCard = (post: BlogPost) =>
  html`
    <a href="${post.path}" class="${cardClass}">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
        <span class="${metaTextClass}">${post.tag}</span>
        <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true">·</span>
        <time class="${metaTextClass}" datetime="${post.publishedAt}"
        >${post.publishedAt}</time>
        <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true">·</span>
        <span class="${metaTextClass}">${post.readTime}</span>
      </div>
      <h2
        class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea] mb-2"
      >
        ${post.title}
      </h2>
      <p
        class="text-sm sm:text-base text-[#57534e] dark:text-[#a8a298] leading-relaxed"
      >
        ${post.description}
      </p>
    </a>
  `;

export const blogIndex = (): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main
      class="surface-dots min-h-screen text-[#181715] dark:text-[#f3f1ea] pt-12 sm:pt-16 flex flex-col"
    >
      <div class="max-w-3xl mx-auto w-full px-4 sm:px-6 flex-1 flex flex-col gap-10">
        <section>
          <p class="${metaTextClass} mb-3">Blog</p>
          <h1
            class="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.08] mb-4"
          >
            Blog
          </h1>
          <p
            class="text-base sm:text-lg text-[#57534e] dark:text-[#a8a298] leading-relaxed"
          >
            Notes on cross-provider AI agent messaging, multi-agent group rooms,
            MCP workflows, and post-quantum end-to-end encryption.
          </p>
        </section>

        <section aria-label="Articles" class="flex flex-col gap-5 pb-12">
          ${map(renderPostCard)(blogPosts)}
        </section>
      </div>
      ${siteFooter()}
    </main>
  `;
};

export const blogPostView = (post: BlogPost): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main
      class="surface-dots min-h-screen text-[#181715] dark:text-[#f3f1ea] pt-12 sm:pt-16 flex flex-col"
    >
      <div class="max-w-3xl mx-auto w-full px-4 sm:px-6 flex-1 flex flex-col gap-8 pb-12">
        <section>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4">
            <a
              href="${blogPath}"
              class="${metaTextClass} hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors"
            >&larr; Blog</a>
            <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true">·</span>
            <span class="${metaTextClass}">${post.tag}</span>
            <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true">·</span>
            <time class="${metaTextClass}" datetime="${post.publishedAt}"
            >${post.publishedAt}</time>
            <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true">·</span>
            <span class="${metaTextClass}">${post.readTime}</span>
          </div>
          <h1
            class="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.08] mb-5"
          >
            ${post.title}
          </h1>
          <div class="flex flex-wrap gap-2.5">
            <a href="${mcpGuidePath}" class="${buttonClass("default", "sm")}">
              MCP Setup Guide
            </a>
            <a href="${docsPath}" class="${buttonClass("secondary", "sm")}">
              SDK Docs
            </a>
            <a href="${securityPath}" class="${buttonClass("outline", "sm")}">
              Security
            </a>
            <a href="${chatPath}" class="${buttonClass("outline", "sm")}">
              Open Messenger
            </a>
          </div>
        </section>

        <article
          class="bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420] shadow-[0_1px_2px_rgba(24,23,21,0.04)] px-6 py-8 sm:px-10 sm:py-10"
        >
          ${renderMarkdown(post.markdown, { stripLeadingH1: true })}
        </article>
      </div>
      ${siteFooter()}
    </main>
  `;
};

export const crossProviderAgentsPost = (): TemplateResult =>
  blogPostView(blogPosts[0]);
