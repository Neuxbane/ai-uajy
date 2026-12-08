import type { Express, Request } from 'express';
import axios from 'axios';
import * as cheerio from 'cheerio';
import net from 'node:net';
import { UAJYScraper } from './uajyScraper.ts';
import { sessionManager } from './sessionManager.ts';
import { isServerAllowlistedMcpUrl } from './mcpConfig.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata.goog'
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    if (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }

  return false;
}

function parseAndValidateExternalUrl(rawUrl: string): URL | { error: string; status: number } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { error: 'Invalid URL format', status: 400 };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: 'Only http and https URLs are allowed', status: 400 };
  }

  if (isBlockedHostname(parsed.hostname) && !isServerAllowlistedMcpUrl(rawUrl)) {
    return { error: 'Loopback and internal network addresses are not allowed', status: 403 };
  }

  return parsed;
}

function cleanSetCookie(cookieStr: string, isHttps: boolean): string {
  const base = cookieStr
    .replace(/Domain=[^;]+;?\s*/gi, '')
    .replace(/Secure;?\s*/gi, '')
    .replace(/SameSite=[^;]+;?\s*/gi, '')
    .trim();
  return isHttps ? `${base}; SameSite=None; Secure; Partitioned` : `${base}; SameSite=Lax`;
}

function isRequestHttps(req: Request): boolean {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

function extractPageContent(
  html: string,
  pageUrl: string
): {
  title: string;
  headings: string[];
  content: string;
  links: Array<{ text: string; url: string }>;
} {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, iframe, nav, footer').remove();

  const title = $('title').text().replace(/\s+/g, ' ').trim() || 'Halaman UAJY';

  const headings: string[] = [];
  $('h1, h2, h3, h4').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text && text.length > 2 && !headings.includes(text)) {
      headings.push(text);
    }
  });

  const links: Array<{ text: string; url: string }> = [];
  $('a[href]').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    const href = $(el).attr('href') || '';
    if (text && text.length > 2 && !href.startsWith('javascript:') && !href.startsWith('#')) {
      try {
        const absUrl = new URL(href, pageUrl).toString();
        if (absUrl.includes('uajy.ac.id') && !links.some((l) => l.url === absUrl)) {
          links.push({ text, url: absUrl });
        }
      } catch {
        // Ignore malformed relative hrefs
      }
    }
  });

  $('div, p, h1, h2, h3, h4, h5, h6, li, tr, br, section, article, table').after('\n');
  const rawText = $('body').text();
  const lines = rawText
    .split('\n')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0);

  const cleanContent = lines
    .filter((line, idx) => idx === 0 || line !== lines[idx - 1])
    .slice(0, 150)
    .join('\n')
    .slice(0, 5000);

  return {
    title,
    headings: headings.slice(0, 10),
    content: cleanContent || 'Halaman berhasil dibuka namun tidak memiliki teks utama.',
    links: links.slice(0, 15),
  };
}

async function readRawBody(req: Request): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export function registerUajyRoutes(app: Express): void {
  // 1. Fallback asset interceptor for direct Moodle paths
  app.use((req, _res, next) => {
    const url = req.url || '';
    if (
      url.startsWith('/theme/') ||
      url.startsWith('/lib/') ||
      url.startsWith('/pluginfile.php') ||
      url.startsWith('/pix/')
    ) {
      req.url = `/api/browser/proxy?url=${encodeURIComponent('https://kuliah.uajy.ac.id' + url)}`;
    }
    next();
  });

  // 1b. Generic App Proxy for UAJY & Custom MCP API Endpoints
  app.use('/api/app-proxy', async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    try {
      const bodyBuf = await readRawBody(req);
      const payload = JSON.parse(bodyBuf.toString('utf-8') || '{}') as {
        url?: string;
        method?: string;
        headers?: Record<string, string>;
        data?: unknown;
        cookie?: string;
        responseType?: string;
      };
      const { url, method = 'GET', headers = {}, data, cookie, responseType } = payload;

      if (!url || typeof url !== 'string') {
        res.status(400).json({ error: 'Missing target url parameter' });
        return;
      }

      const validated = parseAndValidateExternalUrl(url);
      if ('error' in validated) {
        res.status(validated.status).json({ error: validated.error });
        return;
      }

      const forwardHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        Accept: responseType === 'arraybuffer' ? '*/*' : 'application/json, text/plain, */*',
        ...headers,
      };

      let dynamicCookie = cookie || '';
      const allSetCookies: string[] = [];

      if (dynamicCookie) {
        forwardHeaders['Cookie'] = dynamicCookie;
      }

      const isBinary = responseType === 'arraybuffer';
      const axiosRes = await axios({
        url: validated.toString(),
        method,
        headers: forwardHeaders,
        data: data !== undefined ? data : undefined,
        responseType: isBinary ? 'arraybuffer' : undefined,
        maxRedirects: 5,
        beforeRedirect: (options, { headers: resHeaders }) => {
          if (options.href) {
            const redirectCheck = parseAndValidateExternalUrl(String(options.href));
            if ('error' in redirectCheck) {
              throw new Error(redirectCheck.error);
            }
          }
          const newCookies = resHeaders ? resHeaders['set-cookie'] : undefined;
          if (newCookies) {
            const list = Array.isArray(newCookies) ? newCookies : [newCookies];
            list.forEach((c) => allSetCookies.push(c));
            const jar: Record<string, string> = {};
            if (dynamicCookie) {
              dynamicCookie.split(';').forEach((p: string) => {
                const [k, ...v] = p.trim().split('=');
                if (k) jar[k.trim()] = v.join('=').trim();
              });
            }
            list.forEach((h: string) => {
              const [k, ...v] = h.split(';')[0].trim().split('=');
              if (k) jar[k.trim()] = v.join('=').trim();
            });
            dynamicCookie = Object.entries(jar)
              .map(([k, v]) => `${k}=${v}`)
              .join('; ');
          }
          options.headers = options.headers || {};
          if (dynamicCookie) {
            options.headers['Cookie'] = dynamicCookie;
          }
        },
        validateStatus: () => true,
      });

      const lastSetCookie = axiosRes.headers['set-cookie'] || [];
      const lastList = Array.isArray(lastSetCookie) ? lastSetCookie : [lastSetCookie];
      lastList.forEach((c) => {
        if (c) allSetCookies.push(c);
      });

      const resData =
        isBinary && Buffer.isBuffer(axiosRes.data)
          ? axiosRes.data.toString('base64')
          : axiosRes.data;

      res.status(axiosRes.status).json({
        status: axiosRes.status,
        data: resData,
        isBase64: isBinary,
        contentType: axiosRes.headers['content-type'],
        contentDisposition: axiosRes.headers['content-disposition'],
        finalUrl: axiosRes.request?.res?.responseUrl || axiosRes.config?.url || validated.toString(),
        setCookie: allSetCookies,
        cookieJar: dynamicCookie,
        mcpSessionId: axiosRes.headers['mcp-session-id'],
      });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error('[app-proxy Error]', errorMsg);
      res.status(500).json({ error: errorMsg });
    }
  });

  // 2. Student Login Endpoint
  app.post('/api/auth/login', async (req, res) => {
    try {
      const bodyBuf = await readRawBody(req);
      const data = JSON.parse(bodyBuf.toString('utf-8') || '{}') as {
        username?: string;
        password?: string;
      };
      const { username, password } = data;

      if (!username || !password) {
        res.status(400).json({
          success: false,
          error: 'Username dan kata sandi wajib diisi',
        });
        return;
      }

      const scraper = new UAJYScraper(username, password);
      const loginResult = await scraper.login();
      const [courses, tasks] = await Promise.all([scraper.getCourses(), scraper.getTasks()]);

      await sessionManager.registerSession(loginResult.username, loginResult.fullName, scraper);

      const cookies = await scraper.getJar().getCookies('https://kuliah.uajy.ac.id');
      const moodleCookie = cookies.find((c) => c.key === 'MoodleSession');
      if (moodleCookie) {
        const httpsMode = isRequestHttps(req);
        const cookieFlags = httpsMode
          ? 'Path=/; SameSite=None; Secure; Partitioned; HttpOnly'
          : 'Path=/; SameSite=Lax; HttpOnly';
        res.setHeader('Set-Cookie', `MoodleSession=${moodleCookie.value}; ${cookieFlags}`);
      }

      res.json({
        success: true,
        user: {
          username: loginResult.username,
          fullName: loginResult.fullName,
          role: 'Mahasiswa UAJY',
          sesskey: loginResult.sesskey,
          courses,
          tasks,
        },
      });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error('[API Auth] Error:', errorMsg);
      res.status(401).json({
        success: false,
        error:
          errorMsg ||
          'Login gagal. Periksa kembali username dan kata sandi kuliah.uajy.ac.id Anda.',
      });
    }
  });

  // 3. Student Logout Endpoint
  app.post('/api/auth/logout', async (req, res) => {
    const session = await sessionManager.getSession();
    if (session) {
      await sessionManager.removeSession(session.username);
    }
    const httpsMode = isRequestHttps(req);
    const cookieFlags = httpsMode
      ? 'Path=/; Max-Age=0; SameSite=None; Secure; Partitioned; HttpOnly'
      : 'Path=/; Max-Age=0; SameSite=Lax; HttpOnly';
    res.setHeader('Set-Cookie', `MoodleSession=; ${cookieFlags}`);
    res.json({ success: true });
  });

  // 4. Assisted Web Browser Proxy Endpoint
  app.use('/api/browser/proxy', async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    try {
      const reqUrl = new URL(req.originalUrl || req.url || '', `http://${req.headers.host || 'localhost'}`);
      const targetUrlStr = reqUrl.searchParams.get('url');
      let username = reqUrl.searchParams.get('username') || undefined;

      if (!targetUrlStr) {
        res
          .status(200)
          .type('text/html; charset=utf-8')
          .send('<div style="font-family:sans-serif;padding:20px;text-align:center;"><h3>Parameter URL tidak ditemukan</h3></div>');
        return;
      }

      const validated = parseAndValidateExternalUrl(targetUrlStr);
      if ('error' in validated) {
        res
          .status(validated.status)
          .type('text/html; charset=utf-8')
          .send(
            `<div style="font-family:sans-serif;padding:20px;text-align:center;color:#b91c1c;"><h3>Akses Ditolak</h3><p>${escapeHtml(validated.error)}</p></div>`
          );
        return;
      }

      const targetParsed = validated;

      let reqBody: Buffer | undefined;
      if (req.method === 'POST' || req.method === 'PUT') {
        const buf = await readRawBody(req);
        if (buf.length > 0) {
          reqBody = buf;
        }
      }

      const session = await sessionManager.getSession(username);
      if (session && !username) {
        username = session.username;
      }

      let cookieHeader = '';
      if (session && targetParsed.hostname === 'kuliah.uajy.ac.id') {
        cookieHeader = await session.scraper.getMoodleCookieHeader(targetParsed.toString());
      }
      const browserCookie = req.headers['cookie'];
      if (browserCookie && browserCookie.includes('MoodleSession=')) {
        if (!cookieHeader) {
          cookieHeader = browserCookie;
        }
      }

      const requestHeaders: Record<string, string> = {
        'User-Agent':
          req.headers['user-agent'] ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: req.headers['accept'] || '*/*',
      };

      if (cookieHeader) {
        requestHeaders['Cookie'] = cookieHeader;
      }
      if (req.headers['content-type']) {
        requestHeaders['Content-Type'] = req.headers['content-type'];
      }

      const response = await axios.request({
        url: targetParsed.toString(),
        method: (req.method as 'GET' | 'POST' | 'PUT') || 'GET',
        data: reqBody,
        headers: requestHeaders,
        responseType: 'arraybuffer',
        maxRedirects: 0,
        validateStatus: () => true,
      });

      const httpsMode = isRequestHttps(req);
      const rawSetCookie = response.headers['set-cookie'];
      if (rawSetCookie) {
        const cookieList = Array.isArray(rawSetCookie) ? rawSetCookie : [rawSetCookie];
        if (session) {
          for (const c of cookieList) {
            await session.scraper.getJar().setCookie(c, targetParsed.toString());
          }
          await sessionManager.saveToFile();
        }
        res.setHeader(
          'Set-Cookie',
          cookieList.map((c) => cleanSetCookie(c, httpsMode))
        );
      }

      if (response.headers['location']) {
        let redirectUrl = response.headers['location'];
        if (typeof redirectUrl === 'string') {
          if (redirectUrl.startsWith('/')) {
            redirectUrl = targetParsed.origin + redirectUrl;
          }
          const proxiedLocation = `/api/browser/proxy?url=${encodeURIComponent(redirectUrl)}${username ? `&username=${encodeURIComponent(username)}` : ''}`;
          res.setHeader('Location', proxiedLocation);
          res.status(response.status || 302).end();
          return;
        }
      }

      const headersToIgnore = [
        'x-frame-options',
        'content-security-policy',
        'content-security-policy-report-only',
        'content-length',
        'content-encoding',
        'set-cookie',
      ];

      for (const [key, val] of Object.entries(response.headers)) {
        if (!headersToIgnore.includes(key.toLowerCase()) && val !== undefined) {
          res.setHeader(key, val as string | string[]);
        }
      }

      res.removeHeader('X-Frame-Options');
      res.removeHeader('Content-Security-Policy');
      res.removeHeader('Content-Security-Policy-Report-Only');
      res.setHeader('Timing-Allow-Origin', '*');

      const contentType = (response.headers['content-type'] as string) || '';

      if (contentType.includes('text/html')) {
        res.status(200);
        let html = Buffer.from(response.data).toString('utf-8');
        const targetOrigin = targetParsed.origin;
        const userParam = username || '';

        const interceptScript = `
          <script>
            (function() {
              var LOCAL_ORIGIN = window.location.origin;
              var PROXY_ENDPOINT = LOCAL_ORIGIN + '/api/browser/proxy';
              var TARGET_ORIGIN = ${JSON.stringify(targetOrigin)};
              var CURRENT_URL = ${JSON.stringify(targetParsed.toString())};
              var USERNAME = ${JSON.stringify(userParam)};

              function toProxiedUrl(rawUrl) {
                if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
                if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('javascript:')) return rawUrl;
                if (rawUrl.startsWith('#')) return rawUrl;
                if (rawUrl.startsWith(PROXY_ENDPOINT) || rawUrl.indexOf('/api/browser/proxy') !== -1) return rawUrl;

                var full = rawUrl;
                if (rawUrl.startsWith('//')) {
                  full = window.location.protocol + rawUrl;
                } else if (rawUrl.startsWith('/')) {
                  full = TARGET_ORIGIN + rawUrl;
                } else if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
                  try {
                    full = new URL(rawUrl, CURRENT_URL).toString();
                  } catch(e) {
                    full = TARGET_ORIGIN + '/' + rawUrl;
                  }
                }

                if (full.startsWith('http://') || full.startsWith('https://')) {
                  return PROXY_ENDPOINT + '?url=' + encodeURIComponent(full) + (USERNAME ? '&username=' + encodeURIComponent(USERNAME) : '');
                }
                return full;
              }

              if (window.fetch) {
                var _origFetch = window.fetch;
                window.fetch = function(resource, init) {
                  if (typeof resource === 'string') {
                    resource = toProxiedUrl(resource);
                  } else if (resource && resource.url) {
                    try {
                      resource = new Request(toProxiedUrl(resource.url), resource);
                    } catch(e) {}
                  }
                  return _origFetch.call(this, resource, init);
                };
              }

              if (window.XMLHttpRequest) {
                var _origOpen = XMLHttpRequest.prototype.open;
                XMLHttpRequest.prototype.open = function(method, url) {
                  var rest = Array.prototype.slice.call(arguments, 2);
                  return _origOpen.apply(this, [method, toProxiedUrl(url)].concat(rest));
                };
              }

              var _origSetAttribute = Element.prototype.setAttribute;
              Element.prototype.setAttribute = function(name, val) {
                var lower = (name || '').toLowerCase();
                if ((lower === 'src' || lower === 'href' || lower === 'action') && typeof val === 'string') {
                  val = toProxiedUrl(val);
                }
                return _origSetAttribute.call(this, name, val);
              };

              var _origAssign = window.location.assign;
              window.location.assign = function(url) {
                return _origAssign.call(window.location, toProxiedUrl(url));
              };
              var _origReplace = window.location.replace;
              window.location.replace = function(url) {
                return _origReplace.call(window.location, toProxiedUrl(url));
              };

              document.addEventListener('click', function(e) {
                var a = e.target && e.target.closest ? e.target.closest('a') : null;
                if (a && a.href && !a.href.startsWith('javascript:') && !a.href.startsWith('#')) {
                  var proxied = toProxiedUrl(a.href);
                  if (proxied !== a.href) {
                    e.preventDefault();
                    window.location.href = proxied;
                  }
                }
              }, true);

              document.addEventListener('submit', function(e) {
                var form = e.target;
                if (form && form.action) {
                  form.action = toProxiedUrl(form.action);
                }
              }, true);
            })();
          </script>
        `;

        const proxyBase = '/api/browser/proxy?url=';
        const userQuery = userParam ? `&username=${encodeURIComponent(userParam)}` : '';

        html = html.replace(/(href|src|action)=["'](\/[^"']*)["']/gi, (match, attr, p) => {
          if (p.startsWith('//') || p.startsWith('/api/browser/proxy')) return match;
          const full = targetOrigin + p;
          return `${attr}="${proxyBase}${encodeURIComponent(full)}${userQuery}"`;
        });

        const escapedTarget = targetOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const targetRegex = new RegExp(escapedTarget + '([^"\'\\s)]*)', 'g');
        html = html.replace(targetRegex, (_, p) => {
          return `${proxyBase}${encodeURIComponent(targetOrigin + (p || ''))}${userQuery}`;
        });

        let errorBanner = '';
        if (response.status >= 400) {
          errorBanner = `
            <div style="background:#fff1f2;border-bottom:1px solid #fecdd3;color:#9f1239;padding:10px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;display:flex;align-items:center;justify-content:space-between;">
              <span><strong>Info Server:</strong> Halaman mengembalikan kode ${response.status} dari ${escapeHtml(targetParsed.hostname)}. Tautan mungkin telah berubah.</span>
            </div>
          `;
        }

        if (html.includes('<head>')) {
          html = html.replace('<head>', `<head>${interceptScript}`);
        } else if (html.includes('<HEAD>')) {
          html = html.replace('<HEAD>', `<HEAD>${interceptScript}`);
        } else {
          html = interceptScript + html;
        }

        if (errorBanner) {
          if (html.includes('<body')) {
            html = html.replace(/(<body[^>]*>)/i, `$1${errorBanner}`);
          } else {
            html = errorBanner + html;
          }
        }

        res.type('text/html; charset=utf-8').send(html);
      } else if (contentType.includes('text/css')) {
        res.status(response.status || 200);
        let css = Buffer.from(response.data).toString('utf-8');
        const proxyBase = '/api/browser/proxy?url=';
        const userQuery = username ? `&username=${encodeURIComponent(username)}` : '';
        const targetOrigin = targetParsed.origin;

        css = css.replace(/url\(\s*['"]?(\/[^'"]+?)['"]?\s*\)/gi, (m, p) => {
          if (p.startsWith('//') || p.startsWith('/api/browser/proxy')) return m;
          return `url('${proxyBase}${encodeURIComponent(targetOrigin + p)}${userQuery}')`;
        });
        css = css.replace(/url\(\s*['"]?https:\/\/kuliah\.uajy\.ac\.id([^'"]*?)['"]?\s*\)/gi, (_, p) => {
          return `url('${proxyBase}${encodeURIComponent('https://kuliah.uajy.ac.id' + (p || ''))}${userQuery}')`;
        });

        res.type('text/css; charset=utf-8').send(css);
      } else {
        res.status(response.status || 200).send(Buffer.from(response.data));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[Browser Proxy Error]:', msg);
      res
        .status(200)
        .type('text/html; charset=utf-8')
        .send(`
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 20px;text-align:center;color:#475569;">
            <div style="font-size:36px;margin-bottom:12px;">🏛️</div>
            <h3 style="color:#0f172a;margin-bottom:8px;font-size:16px;">Tidak dapat memuat halaman kampus</h3>
            <p style="font-size:12px;color:#64748b;max-width:400px;margin:0 auto 16px auto;">${escapeHtml(msg)}</p>
            <button onclick="window.location.reload()" style="background:#185ba8;color:white;border:none;padding:8px 16px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">Muat Ulang</button>
          </div>
        `);
    }
  });

  // 5. Browser Content Extractor Endpoint for AI Context
  app.use('/api/browser/content', async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    try {
      const reqUrl = new URL(req.originalUrl || req.url || '', `http://${req.headers.host || 'localhost'}`);
      const targetUrlStr = reqUrl.searchParams.get('url');
      const username = reqUrl.searchParams.get('username') || undefined;

      if (!targetUrlStr) {
        res.status(400).json({ success: false, error: 'URL parameter is required' });
        return;
      }

      const validated = parseAndValidateExternalUrl(targetUrlStr);
      if ('error' in validated) {
        res.status(validated.status).json({ success: false, error: validated.error });
        return;
      }

      const session = await sessionManager.getSession(username);
      let cookieHeader = '';
      if (session && validated.hostname === 'kuliah.uajy.ac.id') {
        cookieHeader = await session.scraper.getMoodleCookieHeader(validated.toString());
      }

      const requestHeaders: Record<string, string> = {
        'User-Agent':
          req.headers['user-agent'] ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      };
      if (cookieHeader) {
        requestHeaders['Cookie'] = cookieHeader;
      }

      const response = await axios.get(validated.toString(), {
        headers: requestHeaders,
        timeout: 15000,
        validateStatus: () => true,
      });

      const html =
        typeof response.data === 'string'
          ? response.data
          : Buffer.from(response.data).toString('utf-8');
      const extracted = extractPageContent(html, validated.toString());

      res.json({
        success: true,
        url: validated.toString(),
        statusCode: response.status,
        ...extracted,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ success: false, error: msg });
    }
  });
}
