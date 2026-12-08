import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin, type ViteDevServer, type PreviewServer } from 'vite'
import axios from 'axios'
import * as cheerio from 'cheerio'
import { UAJYScraper } from './server/uajyScraper.js'
import { sessionManager } from './server/sessionManager.js'

function cleanSetCookie(cookieStr: string): string {
  return (
    cookieStr
      .replace(/Domain=[^;]+;?\s*/gi, '')
      .replace(/Secure;?\s*/gi, '')
      .replace(/SameSite=[^;]+;?\s*/gi, '')
      .trim() + '; SameSite=Lax'
  );
}

function extractPageContent(html: string, pageUrl: string): {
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
      } catch {}
    }
  });

  // Convert block boundaries into newlines for clean paragraph extraction
  $('div, p, h1, h2, h3, h4, h5, h6, li, tr, br, section, article, table').after('\n');
  const rawText = $('body').text();
  const lines = rawText
    .split('\n')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0);

  // Deduplicate consecutive lines and join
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

function registerMiddlewares(server: ViteDevServer | PreviewServer) {
      // 1. Fallback asset interceptor for direct Moodle paths (e.g. /theme/..., /lib/..., /pluginfile.php/...)
      server.middlewares.use((req, _res, next) => {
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

      // 1b. Generic App Proxy for UAJY & Custom API Endpoints (bypasses CORS & manages cookies)
      server.middlewares.use('/api/app-proxy', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', '*');
          res.end();
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });

        req.on('end', async () => {
          try {
            const payload = JSON.parse(body || '{}');
            const { url, method = 'GET', headers = {}, data, cookie, responseType } = payload;

            if (!url) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Missing target url parameter' }));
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
              url,
              method,
              headers: forwardHeaders,
              data: data !== undefined ? data : undefined,
              responseType: isBinary ? 'arraybuffer' : undefined,
              maxRedirects: 5,
              beforeRedirect: (options, { headers: resHeaders }) => {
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
              validateStatus: () => true, // return all status codes without throwing
            });

            res.statusCode = axiosRes.status;
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'application/json');

            const lastSetCookie = axiosRes.headers['set-cookie'] || [];
            const lastList = Array.isArray(lastSetCookie) ? lastSetCookie : [lastSetCookie];
            lastList.forEach((c) => {
              if (c) allSetCookies.push(c);
            });

            const resData = isBinary && Buffer.isBuffer(axiosRes.data)
              ? axiosRes.data.toString('base64')
              : axiosRes.data;

            res.end(
              JSON.stringify({
                status: axiosRes.status,
                data: resData,
                isBase64: isBinary,
                contentType: axiosRes.headers['content-type'],
                contentDisposition: axiosRes.headers['content-disposition'],
                finalUrl: axiosRes.request?.res?.responseUrl || axiosRes.config?.url || url,
                setCookie: allSetCookies,
                cookieJar: dynamicCookie,
                mcpSessionId: axiosRes.headers['mcp-session-id'],
              })
            );
          } catch (err: unknown) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            console.error('[vite.app-proxy Error]', { error: errorMsg, details: err });
            res.statusCode = 500;
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: errorMsg }));
          }
        });
      });

      // 2. Student Login Endpoint
      server.middlewares.use('/api/auth/login', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });

        req.on('end', async () => {
          try {
            const data = JSON.parse(body || '{}');
            const { username, password } = data;

            if (!username || !password) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  success: false,
                  error: 'Username dan kata sandi wajib diisi',
                })
              );
              return;
            }

            const scraper = new UAJYScraper(username, password);
            const loginResult = await scraper.login();
            const [courses, tasks] = await Promise.all([
              scraper.getCourses(),
              scraper.getTasks(),
            ]);

            // Register session in SessionManager (persisted to disk)
            await sessionManager.registerSession(loginResult.username, loginResult.fullName, scraper);

            // Extract MoodleSession cookie and set on browser response so browser iframe also has it
            const cookies = await scraper.getJar().getCookies('https://kuliah.uajy.ac.id');
            const moodleCookie = cookies.find((c) => c.key === 'MoodleSession');
            if (moodleCookie) {
              res.setHeader('Set-Cookie', `MoodleSession=${moodleCookie.value}; Path=/; SameSite=Lax; HttpOnly`);
            }

            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                success: true,
                user: {
                  username: loginResult.username,
                  fullName: loginResult.fullName,
                  role: 'Mahasiswa UAJY',
                  sesskey: loginResult.sesskey,
                  courses,
                  tasks,
                },
              })
            );
          } catch (err: unknown) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            console.error('[API Auth] Error:', errorMsg);
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                success: false,
                error:
                  errorMsg ||
                  'Login gagal. Periksa kembali username dan kata sandi kuliah.uajy.ac.id Anda.',
              })
            );
          }
        });
      });

      // 3. Student Logout Endpoint
      server.middlewares.use('/api/auth/logout', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const session = await sessionManager.getSession();
        if (session) {
          await sessionManager.removeSession(session.username);
        }
        res.setHeader('Set-Cookie', 'MoodleSession=; Path=/; Max-Age=0; SameSite=Lax');
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true }));
      });

      // 4. Assisted Web Browser Proxy Endpoint with Session Synchronization & CORS Support
      server.middlewares.use('/api/browser/proxy', async (req, res) => {
        // Handle preflight OPTIONS
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', '*');
          res.end();
          return;
        }

        try {
          const reqUrl = new URL(req.url || '', `http://${req.headers.host}`);
          const targetUrlStr = reqUrl.searchParams.get('url');
          let username = reqUrl.searchParams.get('username') || undefined;

          if (!targetUrlStr) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end('<div style="font-family:sans-serif;padding:20px;text-align:center;"><h3>Parameter URL tidak ditemukan</h3></div>');
            return;
          }

          let targetParsed: URL;
          try {
            targetParsed = new URL(targetUrlStr);
          } catch {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end('<div style="font-family:sans-serif;padding:20px;text-align:center;"><h3>Format URL tidak valid</h3></div>');
            return;
          }

          // Prevent loopback access
          const hostname = targetParsed.hostname.toLowerCase();
          if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '::1') {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end('<div style="font-family:sans-serif;padding:20px;text-align:center;color:#b91c1c;"><h3>Akses Ditolak</h3><p>Alamat loopback internal tidak dapat diakses.</p></div>');
            return;
          }

          // Read body for POST / PUT requests (e.g. Moodle AJAX calls, login forms)
          let reqBody: Buffer | undefined = undefined;
          if (req.method === 'POST' || req.method === 'PUT') {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
            }
            if (chunks.length > 0) {
              reqBody = Buffer.concat(chunks);
            }
          }

          // Check if we have an active authenticated session
          let session = await sessionManager.getSession(username);
          if (session && !username) {
            username = session.username;
          }

          // Extract cookies: from session jar and from browser request header
          let cookieHeader = '';
          if (session && targetParsed.hostname === 'kuliah.uajy.ac.id') {
            cookieHeader = await session.scraper.getMoodleCookieHeader(targetParsed.toString());
          }
          const browserCookie = req.headers['cookie'] as string | undefined;
          if (browserCookie && browserCookie.includes('MoodleSession=')) {
            if (!cookieHeader) {
              cookieHeader = browserCookie;
            }
          }

          const requestHeaders: Record<string, string> = {
            'User-Agent':
              (req.headers['user-agent'] as string) ||
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Accept: (req.headers['accept'] as string) || '*/*',
          };

          if (cookieHeader) {
            requestHeaders['Cookie'] = cookieHeader;
          }

          if (req.headers['content-type']) {
            requestHeaders['Content-Type'] = req.headers['content-type'] as string;
          }

          // Perform upstream request with maxRedirects: 0 so we intercept redirects
          const response = await axios.request({
            url: targetParsed.toString(),
            method: (req.method as 'GET' | 'POST' | 'PUT') || 'GET',
            data: reqBody,
            headers: requestHeaders,
            responseType: 'arraybuffer',
            maxRedirects: 0,
            validateStatus: () => true, // Accept all status codes (200, 302, 303, 404, 500)
          });

          // Handle Set-Cookie from upstream: save to jar & pass to browser
          const rawSetCookie = response.headers['set-cookie'];
          if (rawSetCookie) {
            const cookieList = Array.isArray(rawSetCookie) ? rawSetCookie : [rawSetCookie];
            if (session) {
              for (const c of cookieList) {
                await session.scraper.getJar().setCookie(c, targetParsed.toString());
              }
              await sessionManager.saveToFile();
            }
            res.setHeader('Set-Cookie', cookieList.map(cleanSetCookie));
          }

          // Handle redirects (301, 302, 303, 307, 308) - rewrite Location to stay within proxy
          if (response.headers['location']) {
            let redirectUrl = response.headers['location'];
            if (typeof redirectUrl === 'string') {
              if (redirectUrl.startsWith('/')) {
                redirectUrl = targetParsed.origin + redirectUrl;
              }
              const proxiedLocation = `/api/browser/proxy?url=${encodeURIComponent(redirectUrl)}${username ? `&username=${encodeURIComponent(username)}` : ''}`;
              res.setHeader('Location', proxiedLocation);
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.statusCode = response.status || 302;
              res.end();
              return;
            }
          }

          // Copy headers while removing frame-blocking and compression headers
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

          // ALWAYS permit embedding and allow CORS for fonts and AJAX
          res.removeHeader('X-Frame-Options');
          res.removeHeader('Content-Security-Policy');
          res.removeHeader('Content-Security-Policy-Report-Only');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', '*');
          res.setHeader('Timing-Allow-Origin', '*');

          const contentType = (response.headers['content-type'] as string) || '';

          // For HTML: Always send HTTP 200 to iframe so Firefox does NOT crash with about:neterror
          if (contentType.includes('text/html')) {
            res.statusCode = 200;
            let html = Buffer.from(response.data).toString('utf-8');
            const targetOrigin = targetParsed.origin;
            const userParam = username || '';

            // Mirror Proxy Script Injection (NO <base> tag! Absolute proxy routes ensure zero CORS errors)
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

                  // 1. Monkey-patch window.fetch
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

                  // 2. Monkey-patch XMLHttpRequest
                  if (window.XMLHttpRequest) {
                    var _origOpen = XMLHttpRequest.prototype.open;
                    XMLHttpRequest.prototype.open = function(method, url) {
                      var rest = Array.prototype.slice.call(arguments, 2);
                      return _origOpen.apply(this, [method, toProxiedUrl(url)].concat(rest));
                    };
                  }

                  // 3. Monkey-patch Element.prototype.setAttribute
                  var _origSetAttribute = Element.prototype.setAttribute;
                  Element.prototype.setAttribute = function(name, val) {
                    var lower = (name || '').toLowerCase();
                    if ((lower === 'src' || lower === 'href' || lower === 'action') && typeof val === 'string') {
                      val = toProxiedUrl(val);
                    }
                    return _origSetAttribute.call(this, name, val);
                  };

                  // 4. Monkey-patch window.location.assign & replace
                  var _origAssign = window.location.assign;
                  window.location.assign = function(url) {
                    return _origAssign.call(window.location, toProxiedUrl(url));
                  };
                  var _origReplace = window.location.replace;
                  window.location.replace = function(url) {
                    return _origReplace.call(window.location, toProxiedUrl(url));
                  };

                  // 5. Intercept link clicks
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

                  // 6. Intercept form submissions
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

            // Server-side rewrite of relative attributes (href, src, action)
            html = html.replace(/(href|src|action)=["'](\/[^"']*)["']/gi, (match, attr, path) => {
              if (path.startsWith('//') || path.startsWith('/api/browser/proxy')) return match;
              const full = targetOrigin + path;
              return `${attr}="${proxyBase}${encodeURIComponent(full)}${userQuery}"`;
            });

            // Server-side rewrite of absolute targetOrigin URLs
            const escapedTarget = targetOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const targetRegex = new RegExp(escapedTarget + '([^"\'\\s)]*)', 'g');
            html = html.replace(targetRegex, (_, p) => {
              return `${proxyBase}${encodeURIComponent(targetOrigin + (p || ''))}${userQuery}`;
            });

            // If upstream gave 404 or error, add top notification banner
            let errorBanner = '';
            if (response.status >= 400) {
              errorBanner = `
                <div style="background:#fff1f2;border-bottom:1px solid #fecdd3;color:#9f1239;padding:10px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;display:flex;align-items:center;justify-content:space-between;">
                  <span><strong>Info Server:</strong> Halaman mengembalikan kode ${response.status} dari ${targetParsed.hostname}. Tautan mungkin telah berubah.</span>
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

            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(html);
          } else if (contentType.includes('text/css')) {
            // For CSS: Rewrite font and image url() rules to go through proxy
            res.statusCode = response.status || 200;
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

            res.setHeader('Content-Type', 'text/css; charset=utf-8');
            res.end(css);
          } else {
            // Images, fonts (.woff2), JSON, etc.
            res.statusCode = response.status || 200;
            res.end(Buffer.from(response.data));
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn('[Browser Proxy Error]:', msg);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(`
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 20px;text-align:center;color:#475569;">
              <div style="font-size:36px;margin-bottom:12px;">🏛️</div>
              <h3 style="color:#0f172a;margin-bottom:8px;font-size:16px;">Tidak dapat memuat halaman kampus</h3>
              <p style="font-size:12px;color:#64748b;max-width:400px;margin:0 auto 16px auto;">${msg}</p>
              <button onclick="window.location.reload()" style="background:#185ba8;color:white;border:none;padding:8px 16px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">Muat Ulang</button>
            </div>
          `);
        }
      });

      // 5. Browser Content Extractor Endpoint for AI Context
      server.middlewares.use('/api/browser/content', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', '*');
          res.end();
          return;
        }

        try {
          const reqUrl = new URL(req.url || '', `http://${req.headers.host}`);
          const targetUrlStr = reqUrl.searchParams.get('url');
          let username = reqUrl.searchParams.get('username') || undefined;

          if (!targetUrlStr) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'URL parameter is required' }));
            return;
          }

          let targetParsed: URL;
          try {
            targetParsed = new URL(targetUrlStr);
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'Invalid URL format' }));
            return;
          }

          const hostname = targetParsed.hostname.toLowerCase();
          if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '::1') {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'Loopback addresses not allowed' }));
            return;
          }

          const session = await sessionManager.getSession(username);
          let cookieHeader = '';
          if (session && targetParsed.hostname === 'kuliah.uajy.ac.id') {
            cookieHeader = await session.scraper.getMoodleCookieHeader(targetParsed.toString());
          }

          const requestHeaders: Record<string, string> = {
            'User-Agent':
              (req.headers['user-agent'] as string) ||
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          };
          if (cookieHeader) {
            requestHeaders['Cookie'] = cookieHeader;
          }

          const response = await axios.get(targetParsed.toString(), {
            headers: requestHeaders,
            timeout: 15000,
            validateStatus: () => true,
          });

          const html = typeof response.data === 'string' ? response.data : Buffer.from(response.data).toString('utf-8');
          const extracted = extractPageContent(html, targetParsed.toString());

          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              success: true,
              url: targetParsed.toString(),
              statusCode: response.status,
              ...extracted,
            })
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          res.statusCode = 500;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: false, error: msg }));
        }
      });
}

function uajyAuthPlugin(): Plugin {
  return {
    name: 'uajy-auth-plugin',
    configureServer(server) {
      registerMiddlewares(server);
    },
    configurePreviewServer(server) {
      registerMiddlewares(server);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['uajy.exxo.top'],
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['uajy.exxo.top'],
  },
  plugins: [
    react(),
    tailwindcss(),
    uajyAuthPlugin(),
  ],
})

