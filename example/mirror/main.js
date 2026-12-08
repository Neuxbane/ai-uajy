import express from 'express';
import { createProxyMiddleware, responseInterceptor } from 'http-proxy-middleware';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const TARGET_HOST = 'youtube.com';
const TARGET_URL = `https://${TARGET_HOST}`;
const LOCAL_HOST = "10.1.9.2:3000"
const LOCAL_URL = `http://${LOCAL_HOST}`;
const SCRIPTS_DIR = path.join(__dirname, 'scripts');

// 1. Serve your custom scripts under an isolated local path
// Any request starting with /__local_scripts/ won't hit the upstream proxy
app.use('/__local_scripts', express.static(SCRIPTS_DIR));

// Helper: Read all .js files in ./scripts and generate corresponding <script> tags
function getCustomScriptTags() {
    if (!fs.existsSync(SCRIPTS_DIR)) return '';

    const files = fs.readdirSync(SCRIPTS_DIR);
    return files
    .filter((file) => file.endsWith('.js'))
    .map((file) => `<script src="/__local_scripts/${file}" defer></script>`)
    .join('\n');
}

// 2. Client-side monkey patching (must run before any other script)
const INJECTED_PATCH = `
<script>
(() => {
    const TARGET = "${TARGET_HOST}";
    const LOCAL = "${LOCAL_HOST}";

    function rewrite(url) {
        if (typeof url !== 'string') return url;
        return url.replace(new RegExp('(https?:)?//' + TARGET, 'g'), window.location.origin)
        .replace(new RegExp('(wss?:)?//' + TARGET, 'g'), 'ws://' + LOCAL);
    }

    const origFetch = window.fetch;
    window.fetch = function(resource, init) {
        if (typeof resource === 'string') resource = rewrite(resource);
        else if (resource instanceof Request) resource = new Request(rewrite(resource.url), resource);
        return origFetch.call(this, resource, init);
    };

    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        return origOpen.call(this, method, rewrite(url), ...rest);
    };

    const origWS = window.WebSocket;
    window.WebSocket = function(url, protocols) {
        return new origWS(rewrite(url), protocols);
    };
    Object.assign(window.WebSocket, origWS);
    window.WebSocket.prototype = origWS.prototype;

    const origAssign = window.location.assign;
    window.location.assign = (url) => origAssign.call(window.location, rewrite(url));

    const origReplace = window.location.replace;
    window.location.replace = (url) => origReplace.call(window.location, rewrite(url));

    const origSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, val) {
        if ((name === 'src' || name === 'href') && typeof val === 'string') {
            val = rewrite(val);
        }
        return origSetAttribute.call(this, name, val);
    };
})();
</script>
`;

// 3. Configure the upstream proxy
const mirrorProxy = createProxyMiddleware({
    target: TARGET_URL,
    changeOrigin: true,
    ws: true,
    secure: true,
    selfHandleResponse: true,
    cookieDomainRewrite: LOCAL_HOST,

    on: {
        proxyReq: (proxyReq) => {
            proxyReq.setHeader('Accept-Encoding', 'identity');
        },

        proxyRes: responseInterceptor(async (responseBuffer, proxyRes, req, res) => {
            // Catch HTTP redirect headers (301, 302, 307, 308)
            if (proxyRes.headers['location']) {
                let redirectUrl = proxyRes.headers['location'];
                redirectUrl = redirectUrl.replaceAll(TARGET_URL, LOCAL_URL);
                redirectUrl = redirectUrl.replaceAll(`http://${TARGET_HOST}`, LOCAL_URL);
                res.setHeader('location', redirectUrl);
            }

            // Drop CSP to allow local scripts to execute
            delete proxyRes.headers['content-security-policy'];
            delete proxyRes.headers['content-security-policy-report-only'];
            delete proxyRes.headers['x-frame-options'];

            const contentType = proxyRes.headers['content-type'] || '';
            const isHtml = contentType.includes('text/html');
            const isText = isHtml || /application\/javascript|text\/css|application\/json/.test(contentType);

            if (isText && responseBuffer.length > 0) {
                let content = responseBuffer.toString('utf8');

                // Textual URL rewrites
                content = content.replaceAll(TARGET_URL, LOCAL_URL);
                content = content.replaceAll(`http://${TARGET_HOST}`, LOCAL_URL);
                content = content.replaceAll(`wss://${TARGET_HOST}`, `wss://${LOCAL_HOST}`);
                content = content.replaceAll(`ws://${TARGET_HOST}`, `ws://${LOCAL_HOST}`);
                content = content.replaceAll(`//${TARGET_HOST}`, `//${LOCAL_HOST}`);

                // Inject monkey patches at the top of <head> and custom scripts at the end
                if (isHtml) {
                    const customScripts = getCustomScriptTags();
                    const injectionPayload = `${INJECTED_PATCH}\n${customScripts}`;

                    if (content.includes('<head>')) {
                        content = content.replace('<head>', `<head>${injectionPayload}`);
                    } else {
                        content = injectionPayload + content;
                    }
                }

                return content;
            }

            return responseBuffer;
        }),

        error: (err, req, res) => {
            console.error('Proxy Error:', err.message);
            if (!res.headersSent) res.status(502).send('Gateway Error');
        }
    }
});

// Pass everything else to the upstream proxy
app.use('/', mirrorProxy);

const server = app.listen(PORT, () => {
    console.log(`Mirror running on ${LOCAL_URL}`);
});

server.on('upgrade', mirrorProxy.upgrade);
