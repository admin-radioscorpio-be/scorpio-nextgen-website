/// <reference types="@cloudflare/workers-types" />
import handler from "@astrojs/cloudflare/entrypoints/server";

// To add EmDash CMS back: also export PluginBridge from "@emdash-cms/cloudflare/sandbox"

interface Env {
	ASSETS: Fetcher;
	FORMS?: Fetcher;
}

interface FormInfo {
	title: string;
	kicker: string | null;
	preview?: boolean;
	embed_only?: boolean;
}

/**
 * Files in public/ never get here. What does is mostly bots asking for pages that do not exist,
 * and the form pages: www.radioscorpio.be/<slug>, for a published form in my-scorpio → Formulieren.
 * Both get the page that was built once at deploy time (pages/404.astro); for a form
 * the title and description are filled in. The browser fetches the form itself.
 */
export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		if (url.pathname.startsWith("/_")) return handler.fetch(request, env, ctx); // Astro's own addresses

		const isVisit = request.method === "GET" || request.method === "HEAD";
		const slug = isVisit ? /^\/([a-z0-9-]{2,60})\/?$/i.exec(url.pathname)?.[1].toLowerCase() : undefined;
		const [page, form] = await Promise.all([
			env.ASSETS.fetch(new URL("/404", url)),
			slug && slug !== "404" ? findForm(slug, url.searchParams.get("test") ?? "", env) : null,
		]);
		if (!page.ok) return handler.fetch(request, env, ctx);

		const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" };
		if (!slug || !form) return new Response(page.body, { status: 404, headers });
		return fillIn(new Response(page.body, { headers }), slug, form === "unknown" ? null : form);
	},
} satisfies ExportedHandler<Env>;

/** The form with this slug; null if there is none, "unknown" if the forms worker gave no answer. */
async function findForm(slug: string, test: string, env: Env): Promise<FormInfo | null | "unknown"> {
	const path = `/api/form/public/${slug}${/^[a-f0-9]{8,64}$/.test(test) ? `?test=${test}` : ""}`;
	try {
		const res = env.FORMS
			? await env.FORMS.fetch(`https://forms.internal${path}`)
			: await fetch(`https://public.radioscorpio.be${path}`);
		if (res.status === 404) return null;
		if (!res.ok) return "unknown";
		const form = await res.json<FormInfo>();
		// "Alleen ingebed": lives inside another page and has no address of its own.
		return form.embed_only ? null : form;
	} catch (e) {
		console.error("forms lookup failed", e);
		return "unknown";
	}
}

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Without form (forms worker unreachable) it is still a form page: the browser tries again. */
function fillIn(page: Response, slug: string, form: FormInfo | null): Response {
	const title = form ? `${form.title} — Radio Scorpio 106 FM` : "Radio Scorpio 106 FM";
	const meta: string[] = [];
	if (!form || form.preview) meta.push('<meta name="robots" content="noindex, nofollow">');
	if (form?.kicker) {
		const kicker = escapeAttr(form.kicker);
		meta.push(
			`<meta name="description" content="${kicker}">`,
			`<meta property="og:title" content="${escapeAttr(title)}">`,
			`<meta property="og:description" content="${kicker}">`,
		);
	}
	return new HTMLRewriter()
		.on("title", {
			element(el) {
				el.setInnerContent(title);
				el.after(meta.join(""), { html: true });
			},
		})
		.on("head", {
			element(el) {
				// After the 404 page's own setting; the slug is only letters, digits and dashes.
				el.append(`<script>window.__FORCE_ROUTE__ = "formulier"; window.__FORCE_PARAM__ = "${slug}";</script>`, { html: true });
			},
		})
		.transform(page);
}
