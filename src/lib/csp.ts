/**
 * The Content-Security-Policy every page is served with. Scripts and styles may only come from
 * Outplan itself (Next.js needs inline scripts and styles); the browser may only call the routing and
 * photo services the map uses. Images may come from any https host, because OpenStreetMap image tags
 * can point anywhere and an image can't run code.
 */
const ROUTING = "https://routing.openstreetmap.de";
const PHOTO_APIS = ["https://commons.wikimedia.org", "https://www.wikidata.org", "https://*.wikipedia.org"];
const VERCEL_ANALYTICS = "https://va.vercel-scripts.com";

export function contentSecurityPolicy(production: boolean): string {
  const devScripts = production ? [] : ["'unsafe-eval'"];
  const devConnect = production ? [] : ["ws:", "wss:"];
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", VERCEL_ANALYTICS, ...devScripts]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https:"]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", ROUTING, ...PHOTO_APIS, VERCEL_ANALYTICS, ...devConnect]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return [...directives.map(([name, values]) => `${name} ${values.join(" ")}`), ...(production ? ["upgrade-insecure-requests"] : [])].join("; ");
}
