import {
  blogCrossProviderAgentsPath,
  blogPath,
  chatPath,
  comparePath,
  docsPath,
  mcpGuidePath,
  securityPath,
  widgetPath,
} from "./paths.ts";

export type CtaClickPayload = {
  cta: string;
  source_path: string;
  target_path: string;
};

export type AnalyticsProps = Record<string, string>;

type QueuedAnalyticsEvent = {
  eventName: string;
  properties?: AnalyticsProps;
  originPath: string;
};

type AnalyticsSink = (
  eventName: string,
  properties?: AnalyticsProps,
  originPath?: string,
) => void;

export type PosthogEventLike = {
  event?: string;
  properties?: Record<string, unknown>;
};

type AnalyticsState = {
  pending: QueuedAnalyticsEvent[];
  sink: AnalyticsSink | null;
};

export const maxQueuedAnalyticsEvents = 20;

const trackedInternalTargets = new Set<string>([
  chatPath,
  docsPath,
  mcpGuidePath,
  comparePath,
  blogPath,
  blogCrossProviderAgentsPath,
  securityPath,
  widgetPath,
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

export const filterPosthogEvent = <T extends PosthogEventLike>(
  event: T | null,
  currentPathname: string,
  origin: string,
): T | null => {
  if (!event) return null;
  const cleanCurrent = sanitizePath(currentPathname);
  if (!isChatRoute(cleanCurrent)) {
    const eventPath = typeof event.properties?.$pathname === "string"
      ? sanitizePath(event.properties.$pathname)
      : null;
    return eventPath && isChatRoute(eventPath) ? null : event;
  }
  if (event.event === "$pageview" || event.event === "$pageleave") {
    return null;
  }
  const rawSource = typeof event.properties?.source_path === "string"
    ? event.properties.source_path
    : null;
  if (!rawSource) return null;
  const cleanSource = sanitizePath(rawSource);
  if (isChatRoute(cleanSource)) return null;
  return {
    ...event,
    properties: {
      ...event.properties,
      $pathname: cleanSource,
      $current_url: `${origin}${cleanSource}`,
    },
  };
};

const captureMarketingEvent = (
  state: AnalyticsState,
  getPathname: () => string,
  maxQueueSize: number,
) =>
(eventName: string, properties?: AnalyticsProps) => {
  const pathname = getPathname();
  if (isChatRoute(pathname)) return;
  const originPath = sanitizePath(pathname);
  if (state.sink) {
    state.sink(eventName, properties, originPath);
    return;
  }
  if (state.pending.length < maxQueueSize) {
    state.pending.push({ eventName, properties, originPath });
  }
};

const attachMarketingSink =
  (state: AnalyticsState) => (sink: AnalyticsSink) => {
    state.sink = sink;
    state.pending.splice(0).forEach(({ eventName, properties, originPath }) => {
      if (isChatRoute(originPath)) return;
      sink(eventName, properties, originPath);
    });
  };

export const createMarketingAnalytics = (
  getPathname: () => string,
  maxQueueSize = maxQueuedAnalyticsEvents,
) => {
  const state: AnalyticsState = { pending: [], sink: null };
  return {
    capture: captureMarketingEvent(state, getPathname, maxQueueSize),
    attach: attachMarketingSink(state),
    hasPending: () => state.pending.length > 0,
  };
};
