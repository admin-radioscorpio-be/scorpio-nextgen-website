/// <reference types="@cloudflare/workers-types" />
import handler from "@astrojs/cloudflare/entrypoints/server";

// To add EmDash CMS back: also export PluginBridge from "@emdash-cms/cloudflare/sandbox"

interface Env {
	ASSETS: Fetcher;
	FORMS?: Fetcher;
}

/**
 * Files in public/ never get here. What does is mostly bots asking for pages that do not exist,
 * and building the 404 page for each of them was nearly all the work of this worker.
 * So only a form page (/<slug>, see pages/[slug].astro) is built; the rest gets the ready-made 404 page.
 */
async function needsAstro(url: URL, env: Env): Promise<boolean> {
	if (url.pathname.startsWith("/_")) return true; // Astro's own addresses
	const slug = /^\/([a-z0-9-]{2,60})\/?$/i.exec(url.pathname)?.[1].toLowerCase();
	if (!slug || slug === "404") return false;
	if (!env.FORMS || url.searchParams.has("test")) return true;
	try {
		const res = await env.FORMS.fetch(`https://forms.internal/api/form/public/${slug}`);
		return res.status !== 404;
	} catch {
		return true; // the form page copes with an unreachable forms worker
	}
}

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		if (await needsAstro(url, env)) return handler.fetch(request, env, ctx);

		const page = await env.ASSETS.fetch(new URL("/404", url));
		if (!page.ok) return handler.fetch(request, env, ctx);
		return new Response(page.body, {
			status: 404,
			headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
		});
	},
} satisfies ExportedHandler<Env>;
