import setup from './index.js';

// Each action runs in a fresh Deno process. Authentication traffic goes through
// the host broker. The worker never handles client bodies or API responses.
export default async function isolated(ctx, args) {
  const service = setup({ settings: args.settings, request }).services[0];
  if (args.action === 'describe') return { name: service.name };
  const method = service.authMethods.find(m => m.id === args.methodId);
  if (!method) throw new Error('Unsupported method');
  async function request(url, init = {}) {
    const headers = new Headers(init.headers);
    headers.delete('content-type'); // The host enforces the encoding per route.
    const response = await ctx.http.fetch(String(url), {
      method: init.method, body: init.body?.toString(), headers: Object.fromEntries(headers),
    });
    if (init.redirect !== 'manual' && response.status >= 300 && response.status < 400) throw new Error('Redirect denied');
    return response;
  }
  const config = { ...args.config, allowWrites: args.features.includes('write') };
  if (args.action === 'connect') return method.connect({ ...args, config });
  if (args.action === 'callback') return method.callback({ ...args, config });
  if (args.action !== 'authorize') throw new Error('Unsupported action');
  const req = { url: new URL(args.url), method: args.method, headers: new Headers() };
  const result = await method.authorize(req, { config, credentials: args.credentials }, { force: args.force });
  return { headers: Object.fromEntries(req.headers), credentials: result?.credentials };
}
