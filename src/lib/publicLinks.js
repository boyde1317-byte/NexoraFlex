/**
 * publicLinks.js — the bot's own public URLs, in one place.
 *
 * The web surfaces (currently the self-service /pair page) are served by the
 * same Express app as the API, so their absolute URL depends on where the bot
 * runs. Resolve it from the environment instead of hardcoding a host:
 *
 *   PUBLIC_BASE_URL     explicit override — custom domain, tunnel, anything
 *   FLY_APP_NAME        → https://<app>.fly.dev      (Fly.io)
 *   RENDER_EXTERNAL_URL → the Render-assigned URL    (Render)
 *
 * Every helper returns '' when nothing is configured, so callers can skip the
 * link rather than ship a dead button.
 */

const trimBase = (value) => String(value || '').trim().replace(/\/+$/, '');

/** Absolute base URL of this deployment, without a trailing slash. */
export function publicBaseUrl() {
  const explicit = trimBase(process.env.PUBLIC_BASE_URL || process.env.PUBLIC_URL);
  if (/^https?:\/\//i.test(explicit)) return explicit;

  const fly = String(process.env.FLY_APP_NAME || '').trim();
  if (fly) return `https://${fly}.fly.dev`;

  const render = trimBase(process.env.RENDER_EXTERNAL_URL);
  if (/^https?:\/\//i.test(render)) return render;

  return '';
}

/** Join a path onto the base URL. Returns '' when no base is known. */
export function publicUrl(path = '/') {
  const base = publicBaseUrl();
  if (!base) return '';
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

/** The self-service pairing page (src/web/pairWeb.js), or '' when unknown. */
export function pairPageUrl() {
  return publicUrl('/pair');
}
