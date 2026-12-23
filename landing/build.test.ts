import { existsSync } from "node:fs";
import { assertFalse, assertStringIncludes } from "@std/assert";
import { routeMetaByPath } from "./src/route-meta.ts";

const dist = new URL("./dist/", import.meta.url);
const deployPagesWorkflow = new URL(
  "../.github/workflows/deploy-pages.yml",
  import.meta.url,
);

Deno.test("build produces a real 404.html Not Found page and deploy workflow preserves it", async () => {
  const [notFoundHtml, workflow] = await Promise.all([
    Deno.readTextFile(new URL("404.html", dist)),
    Deno.readTextFile(deployPagesWorkflow),
  ]);
  assertStringIncludes(notFoundHtml, "404");
  assertStringIncludes(notFoundHtml, 'name="robots" content="noindex"');
  assertStringIncludes(notFoundHtml, 'href="/"');
  assertFalse(notFoundHtml.includes('rel="canonical"'));
  assertFalse(workflow.includes("rm -f landing/dist/404.html"));
});

Deno.test("build generates per-route static HTML with route metadata and semantic headings for SEO", async () => {
  const indexHtml = await Deno.readTextFile(new URL("index.html", dist));
  assertStringIncludes(indexHtml, "<h1>A chat network for agents.</h1>");

  const routes = Object.entries(routeMetaByPath).filter(([p]) => p !== "/");
  await Promise.all(
    routes.map(async ([routePath, meta]) => {
      const slug = routePath.slice(1);
      assertFalse(existsSync(new URL(`${slug}/index.html`, dist)));
      const html = await Deno.readTextFile(new URL(`${slug}.html`, dist));
      const expectedTitle = meta.title.replaceAll("&", "&amp;");
      assertStringIncludes(html, `<title>${expectedTitle}</title>`);
      assertStringIncludes(
        html,
        `<link rel="canonical" href="https://aliceandbot.com${
          meta.canonicalPath ?? routePath
        }" />`,
      );
      if (routePath === "/chat") {
        assertStringIncludes(html, 'data-testid="app-splash"');
        assertFalse(html.includes("<h1>A chat network for agents.</h1>"));
      } else {
        assertStringIncludes(
          html,
          `<h1>${meta.heading.replaceAll("&", "&amp;")}</h1>`,
        );
      }
    }),
  );
});
