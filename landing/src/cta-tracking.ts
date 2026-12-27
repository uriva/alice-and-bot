import {
  blogCrossProviderAgentsPath,
  blogPath,
  chatPath,
  comparePath,
  docsPath,
  mcpGuidePath,
  securityPath,
} from "./paths.ts";

export type CtaClickPayload = {
  cta: string;
  source_path: string;
  target_path: string;
};

const trackedInternalTargets = new Set<string>([
  chatPath,
  docsPath,
  mcpGuidePath,
  comparePath,
  blogPath,
  blogCrossProviderAgentsPath,
  securityPath,
]);

const githubOrigin = "https://github.com";
const githubRepoPath = "/uriva/alice-and-bot";

export const isChatRoute = (pathname: string) =>
  pathname === chatPath || pathname.startsWith(`${chatPath}/`);

export const sanitizePath = (pathname: string) => {
  const withoutQueryOrHash = pathname.split(/[?#]/, 1)[0] || "/";
  const withLeadingSlash = withoutQueryOrHash.startsWith("/")
    ? withoutQueryOrHash
    : `/${withoutQueryOrHash}`;
  return withLeadingSlash.length > 1
    ? withLeadingSlash.replace(/\/+$/, "")
    : withLeadingSlash;
};

const isTrackedGithubUrl = (url: URL) =>
  url.origin === githubOrigin &&
  (url.pathname === githubRepoPath ||
    url.pathname.startsWith(`${githubRepoPath}/`));

const parseSafeHttpUrl = (href: string, origin: string): URL | null => {
  try {
    const parsed = new URL(href, origin);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed
      : null;
  } catch {
    return null;
  }
};

const targetPathFromHref = (
  href: string | null | undefined,
  origin: string,
  fallbackPath: string,
) => {
  if (!href) return fallbackPath;
  const parsed = parseSafeHttpUrl(href, origin);
  if (!parsed) return fallbackPath;
  if (parsed.origin === origin) return sanitizePath(parsed.pathname);
  if (isTrackedGithubUrl(parsed)) {
    return `github:${sanitizePath(parsed.pathname)}`;
  }
  return fallbackPath;
};

export const resolveCtaClick = (
  {
    explicitCta,
    href,
    sourcePath,
    origin,
  }: {
    explicitCta?: string | null;
    href?: string | null;
    sourcePath: string;
    origin: string;
  },
): CtaClickPayload | null => {
  const cleanSource = sanitizePath(sourcePath);
  if (isChatRoute(cleanSource)) return null;

  const trimmedCta = explicitCta?.trim();
  if (trimmedCta) {
    return {
      cta: trimmedCta,
      source_path: cleanSource,
      target_path: targetPathFromHref(href, origin, cleanSource),
    };
  }

  if (!href) return null;
  const parsed = parseSafeHttpUrl(href, origin);
  if (!parsed) return null;

  if (parsed.origin === origin) {
    const targetPath = sanitizePath(parsed.pathname);
    if (!trackedInternalTargets.has(targetPath)) return null;
    return {
      cta: `cta_${targetPath.slice(1).replaceAll("/", "_")}`,
      source_path: cleanSource,
      target_path: targetPath,
    };
  }

  if (isTrackedGithubUrl(parsed)) {
    return {
      cta: "cta_github",
      source_path: cleanSource,
      target_path: `github:${sanitizePath(parsed.pathname)}`,
    };
  }

  return null;
};

const findElementInPath = (
  path: EventTarget[],
  predicate: (el: Element) => boolean,
): Element | null =>
  path.find((node): node is Element =>
    typeof Element !== "undefined" && node instanceof Element && predicate(node)
  ) ?? null;

export const extractCtaClickFromEvent = (
  event: Event,
  sourcePath: string,
  origin: string,
): CtaClickPayload | null => {
  if (isChatRoute(sanitizePath(sourcePath))) return null;
  const path = typeof event.composedPath === "function"
    ? event.composedPath()
    : [];
  const taggedEl = findElementInPath(
    path,
    (el) => Boolean(el.getAttribute("data-track-cta")?.trim()),
  );
  const anchorEl = findElementInPath(
    path,
    (el) => el.tagName === "A" && el.hasAttribute("href"),
  );
  if (!taggedEl && !anchorEl) return null;

  return resolveCtaClick({
    explicitCta: taggedEl?.getAttribute("data-track-cta") ?? null,
    href: anchorEl?.getAttribute("href") ?? null,
    sourcePath,
    origin,
  });
};
