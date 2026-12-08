/**
 * API Gateway & Dynamic Tool Engine for Agnostic MCP & OpenAPI/NXP Endpoints
 *
 * Endpoints are decoupled and managed as an editable list (seeded from server
 * `MCP_SERVERS` via `/api/mcp/defaults` or customized directly in the MCP panel).
 */

import type { ToolFunctionDeclaration, ToolSchemaType } from './toolTypes';

export interface UserCredentials {
  username: string;
  password?: string;
  savedAt: number;
}

export interface McpEndpointConfig {
  id: string;
  name: string;
  baseUrl: string;
  schemaUrl: string;
  description: string;
  isBuiltIn?: boolean; // Optional visual hint only; never blocks editing or deleting
  enabled: boolean;    // Can be activated / deactivated
  requiresAuth: boolean;
  loginPath?: string;
  discoveredToolsCount?: number;
  lastTested?: number;
}

export interface SchemaNode {
  path: string;
  name: string;
  description: string;
  method: string;
  isScopeRoot?: boolean;
  enforcesGuardHere?: boolean;
  inheritedGuards?: string[];
  isLeaf?: boolean;
  schema?: Record<string, {
    type?: string;
    required?: boolean;
    description?: string;
    default?: unknown;
  }>;
  children?: Record<string, SchemaNode>;
}

export interface DiscoveredEndpoint {
  apiId: string;
  apiName: string;
  path: string;
  name: string;
  description: string;
  method: string;
  requiresAuth: boolean;
  paramsSchema: Record<string, unknown>;
  protocol?: 'mcp' | 'nxp';
  mcpUrl?: string;
}

interface ServerMcpPresetDTO {
  id: string;
  name: string;
  url: string;
  description?: string;
  enabled?: boolean;
  requiresAuth?: boolean;
  loginPath?: string;
}

const FALLBACK_DEFAULT_ENDPOINTS: McpEndpointConfig[] = [
  {
    id: 'kuliah',
    name: 'Kuliah UAJY (MCP)',
    baseUrl: 'https://kuliah.uajy-api.exxo.top',
    schemaUrl: 'https://kuliah.uajy-api.exxo.top/mcp',
    description: 'Endpoint MCP akademik untuk mata kuliah, tugas, materi, dan aktivitas kelas.',
    enabled: true,
    requiresAuth: true,
    loginPath: 'kuliah_login',
  },
  {
    id: 'sikma',
    name: 'SIKMA UAJY (MCP)',
    baseUrl: 'https://sikma.uajy-api.exxo.top',
    schemaUrl: 'https://sikma.uajy-api.exxo.top/mcp',
    description: 'Endpoint MCP kemahasiswaan untuk beasiswa, poin SKPI, ormawa, dan SPAMA.',
    enabled: true,
    requiresAuth: true,
    loginPath: 'sikma_login',
  },
  {
    id: 'siakad',
    name: 'SIAKAD UAJY (MCP)',
    baseUrl: 'https://siakad.uajy-api.exxo.top',
    schemaUrl: 'https://siakad.uajy-api.exxo.top/mcp',
    description: 'Endpoint MCP sistem informasi akademik untuk KRS, jadwal, nilai, dan SPP.',
    enabled: true,
    requiresAuth: true,
    loginPath: 'siakad_login',
  },
];

function presetToEndpointConfig(preset: ServerMcpPresetDTO): McpEndpointConfig {
  const cleanUrl = preset.url.trim();
  let baseUrl = cleanUrl;
  try {
    const parsed = new URL(cleanUrl.includes('://') ? cleanUrl : `https://${cleanUrl}`);
    baseUrl = `${parsed.protocol}//${parsed.host}`;
  } catch {}

  return {
    id: preset.id,
    name: preset.name,
    baseUrl,
    schemaUrl: cleanUrl,
    description: preset.description || 'Endpoint MCP Streamable HTTP.',
    enabled: preset.enabled !== false,
    requiresAuth: Boolean(preset.requiresAuth || preset.loginPath),
    loginPath: preset.loginPath,
  };
}

const CREDENTIALS_KEY = 'uajy_saved_user_credentials';
const COOKIES_KEY = 'uajy_domain_session_cookies';
const MCP_ENDPOINTS_KEY = 'uajy_mcp_endpoints_v5';
const LEGACY_MCP_ENDPOINTS_KEY = 'uajy_mcp_endpoints_v4';
const MCP_CUSTOMIZED_KEY = 'uajy_mcp_endpoints_customized_v5';

class ApiGatewayService {
  private cookies: Record<string, string> = {};
  private mcpSessions: Record<string, string> = {};
  private activeSchemas: Record<string, SchemaNode> = {};
  private discoveredEndpoints: DiscoveredEndpoint[] = [];
  private defaultsSynced = false;

  constructor() {
    this.loadSavedCookies();
  }

  // --- CREDENTIAL MANAGEMENT ---
  public getCredentials(): UserCredentials | null {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(CREDENTIALS_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  public saveCredentials(username: string, password?: string): void {
    if (typeof window === 'undefined') return;
    const creds: UserCredentials = {
      username: username.trim(),
      password: password || '',
      savedAt: Date.now(),
    };
    localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(creds));
  }

  public clearCredentials(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(CREDENTIALS_KEY);
    localStorage.removeItem(COOKIES_KEY);
    this.cookies = {};
  }

  // --- AGNOSTIC MCP ENDPOINTS REGISTRY CRUD ---
  public async syncDefaultEndpointsFromServer(forceReset = false): Promise<McpEndpointConfig[]> {
    if (typeof window === 'undefined') return FALLBACK_DEFAULT_ENDPOINTS;

    const isCustomized = localStorage.getItem(MCP_CUSTOMIZED_KEY) === '1';
    if (!forceReset && this.defaultsSynced) {
      return this.getMcpEndpoints();
    }

    try {
      const res = await fetch('/api/mcp/defaults');
      if (res.ok) {
        const data = (await res.json()) as {
          servers?: ServerMcpPresetDTO[];
          source?: 'env' | 'default';
        };
        if (Array.isArray(data.servers) && data.servers.length > 0) {
          const mapped = data.servers.map(presetToEndpointConfig);
          const hasStored = Boolean(localStorage.getItem(MCP_ENDPOINTS_KEY));
          if (forceReset || !hasStored || (!isCustomized && data.source === 'env')) {
            this.saveMcpEndpoints(mapped, false);
            if (forceReset) {
              localStorage.removeItem(MCP_CUSTOMIZED_KEY);
            }
          }
          this.defaultsSynced = true;
          return this.getMcpEndpoints();
        }
      }
    } catch {
      // Fall back silently to locally stored or fallback defaults
    }

    this.defaultsSynced = true;
    if (forceReset) {
      localStorage.removeItem(MCP_CUSTOMIZED_KEY);
      this.saveMcpEndpoints(FALLBACK_DEFAULT_ENDPOINTS, false);
      return FALLBACK_DEFAULT_ENDPOINTS;
    }
    return this.getMcpEndpoints();
  }

  public getMcpEndpoints(): McpEndpointConfig[] {
    if (typeof window === 'undefined') return FALLBACK_DEFAULT_ENDPOINTS;

    const raw = localStorage.getItem(MCP_ENDPOINTS_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch {
        // Fall through to migration / defaults
      }
    }

    // One-time migration from legacy v4 storage (stripping built-in lock)
    const legacyRaw = localStorage.getItem(LEGACY_MCP_ENDPOINTS_KEY);
    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const migrated: McpEndpointConfig[] = parsed.map((ep: McpEndpointConfig) => ({
            ...ep,
            isBuiltIn: false,
          }));
          this.saveMcpEndpoints(migrated, false);
          return migrated;
        }
      } catch {}
    }

    this.saveMcpEndpoints(FALLBACK_DEFAULT_ENDPOINTS, false);
    return FALLBACK_DEFAULT_ENDPOINTS;
  }

  public saveMcpEndpoints(endpoints: McpEndpointConfig[], markCustomized = true): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(MCP_ENDPOINTS_KEY, JSON.stringify(endpoints));
    if (markCustomized) {
      localStorage.setItem(MCP_CUSTOMIZED_KEY, '1');
    }
  }

  public toggleMcpEndpoint(id: string, enabled: boolean): McpEndpointConfig[] {
    const list = this.getMcpEndpoints();
    const target = list.find((e) => e.id === id);
    if (target) {
      target.enabled = enabled;
      this.saveMcpEndpoints(list);
    }
    return list;
  }

  public async addMcpEndpoint(item: {
    name: string;
    url: string;
    description?: string;
  }): Promise<McpEndpointConfig> {
    const list = this.getMcpEndpoints();
    const cleanUrl = item.url.trim();
    const parsedUrl = new URL(cleanUrl.includes('://') ? cleanUrl : `https://${cleanUrl}`);
    const baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
    const slug = item.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const id = `${slug || 'mcp'}-${Date.now().toString(36)}`;

    let requiresAuth = false;
    let loginPath: string | undefined;
    let discoveredToolsCount: number | undefined;
    let discoveredName: string | undefined;
    let discoveredDesc: string | undefined;

    try {
      const analysis = await this.analyzeEndpoint(cleanUrl);
      requiresAuth = analysis.requiresAuth;
      loginPath = analysis.loginPath;
      discoveredToolsCount = analysis.endpoints.length;
      discoveredName = analysis.schema?.name;
      discoveredDesc = analysis.schema?.description;
    } catch {
      // Still allow saving an offline or auth-gated MCP endpoint to the decoupled list
    }

    const newEp: McpEndpointConfig = {
      id,
      name: item.name.trim() || discoveredName || 'MCP Endpoint',
      baseUrl,
      schemaUrl: cleanUrl,
      description: item.description?.trim() || discoveredDesc || 'Endpoint MCP Streamable HTTP',
      enabled: true,
      requiresAuth,
      loginPath,
      discoveredToolsCount,
      lastTested: discoveredToolsCount !== undefined ? Date.now() : undefined,
    };

    list.push(newEp);
    this.saveMcpEndpoints(list);
    return newEp;
  }

  public async updateMcpEndpoint(
    id: string,
    updates: { name?: string; url?: string; description?: string }
  ): Promise<McpEndpointConfig> {
    const list = this.getMcpEndpoints();
    const target = list.find((e) => e.id === id);
    if (!target) throw new Error('Endpoint tidak ditemukan');

    if (updates.name !== undefined && updates.name.trim()) {
      target.name = updates.name.trim();
    }
    if (updates.description !== undefined) {
      target.description = updates.description.trim();
    }

    if (updates.url && updates.url.trim() !== target.schemaUrl) {
      const cleanUrl = updates.url.trim();
      const parsedUrl = new URL(cleanUrl.includes('://') ? cleanUrl : `https://${cleanUrl}`);
      target.schemaUrl = cleanUrl;
      target.baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
      delete this.mcpSessions[cleanUrl];
      try {
        const analysis = await this.analyzeEndpoint(cleanUrl);
        target.requiresAuth = analysis.requiresAuth;
        target.loginPath = analysis.loginPath;
        target.discoveredToolsCount = analysis.endpoints.length;
        target.lastTested = Date.now();
      } catch {}
    }

    this.saveMcpEndpoints(list);
    return target;
  }

  public deleteMcpEndpoint(id: string): McpEndpointConfig[] {
    const list = this.getMcpEndpoints();
    const filtered = list.filter((e) => e.id !== id);
    this.saveMcpEndpoints(filtered);
    return filtered;
  }

  public getEndpointOriginByHint(hint: string): string | null {
    const lowerHint = hint.toLowerCase();
    const active = this.getMcpEndpoints().filter((e) => e.enabled);
    const matched = active.find(
      (e) =>
        e.id.toLowerCase().includes(lowerHint) ||
        e.name.toLowerCase().includes(lowerHint) ||
        e.schemaUrl.toLowerCase().includes(lowerHint)
    );
    if (!matched) return null;
    try {
      const u = new URL(matched.schemaUrl || matched.baseUrl);
      return u.origin;
    } catch {
      return matched.baseUrl || null;
    }
  }

  // --- COOKIE SESSION STORAGE ---
  private loadSavedCookies(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(COOKIES_KEY);
      if (raw) {
        this.cookies = JSON.parse(raw);
      }
    } catch {
      this.cookies = {};
    }
  }

  private mergeCookies(existing: string | undefined, newCookieHeaders: string | string[]): string {
    const jar: Record<string, string> = {};
    if (existing) {
      existing.split(';').forEach((part) => {
        const [k, ...v] = part.trim().split('=');
        if (k) jar[k.trim()] = v.join('=').trim();
      });
    }
    const list = Array.isArray(newCookieHeaders) ? newCookieHeaders : [newCookieHeaders];
    list.forEach((header) => {
      const first = header.split(';')[0];
      const [k, ...v] = first.trim().split('=');
      if (k) jar[k.trim()] = v.join('=').trim();
    });
    return Object.entries(jar)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  private saveCookieForDomain(domainKey: string, cookieHeader: string | string[]): void {
    if (!cookieHeader) return;
    const merged = this.mergeCookies(this.cookies[domainKey], cookieHeader);
    if (merged) {
      this.cookies[domainKey] = merged;
      if (typeof window !== 'undefined') {
        localStorage.setItem(COOKIES_KEY, JSON.stringify(this.cookies));
      }
    }
  }

  // --- HTTP PROXY REQUEST HELPER ---
  public async makeRequest<T = unknown>(
    url: string,
    method = 'GET',
    data?: unknown,
    domainKey?: string,
    extraHeaders?: Record<string, string>
  ): Promise<{ status: number; data: T; setCookie?: string[]; mcpSessionId?: string }> {
    const cookie = domainKey ? this.cookies[domainKey] : undefined;

    const res = await fetch('/api/app-proxy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url,
        method,
        headers: extraHeaders,
        data,
        cookie,
      }),
    });

    const result = await res.json();
    if (domainKey && result.setCookie && result.setCookie.length > 0) {
      this.saveCookieForDomain(domainKey, result.setCookie);
    }

    return result;
  }

  /**
   * Directly authenticate with official Moodle portal (https://kuliah.uajy.ac.id/login/index.php)
   * to acquire genuine MoodleSession cookie for resource/file downloads.
   */
  public async ensureMoodleSession(
    username?: string,
    password?: string,
    forceRefresh = false
  ): Promise<string | null> {
    if (
      !forceRefresh &&
      this.cookies['kuliah.uajy.ac.id'] &&
      this.cookies['kuliah.uajy.ac.id'].includes('MoodleSession')
    ) {
      return this.cookies['kuliah.uajy.ac.id'];
    }

    let user = username;
    let pass = password;

    if (!user || !pass) {
      const creds = this.getCredentials();
      if (creds) {
        user = creds.username;
        pass = creds.password;
      }
    }

    if (!user || !pass) {
      console.warn('Cannot ensure Moodle session: No credentials available');
      return null;
    }

    try {
      // 1. Fetch Moodle login page to obtain initial cookie & logintoken
      const initRes = await fetch('/api/app-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://kuliah.uajy.ac.id/login/index.php',
          method: 'GET',
        }),
      });
      const initResult = await initRes.json();
      if (initResult.setCookie && initResult.setCookie.length > 0) {
        this.saveCookieForDomain('kuliah.uajy.ac.id', initResult.setCookie);
      }

      const html = typeof initResult.data === 'string' ? initResult.data : '';
      const tokenMatch = html.match(/name=["']logintoken["']\s+value=["']([^"']+)["']/i);
      const logintoken = tokenMatch ? tokenMatch[1] : '';

      const postBody = new URLSearchParams({
        username: user,
        password: pass,
        logintoken,
        anchor: '',
      }).toString();

      // 2. Submit credentials to Moodle login endpoint
      const currentCookie = this.cookies['kuliah.uajy.ac.id'] || '';
      const loginRes = await fetch('/api/app-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://kuliah.uajy.ac.id/login/index.php',
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          data: postBody,
          cookie: currentCookie,
        }),
      });

      const loginResult = await loginRes.json();
      if (loginResult.cookieJar) {
        this.saveCookieForDomain('kuliah.uajy.ac.id', loginResult.cookieJar);
      }
      if (loginResult.setCookie && loginResult.setCookie.length > 0) {
        this.saveCookieForDomain('kuliah.uajy.ac.id', loginResult.setCookie);
      }

      console.log(
        '[apiGateway.ensureMoodleSession] Moodle session established. Cookie:',
        this.cookies['kuliah.uajy.ac.id']
      );

      return this.cookies['kuliah.uajy.ac.id'] || null;
    } catch (err) {
      console.error('[apiGateway.ensureMoodleSession Error]', err);
      return null;
    }
  }

  // --- HTTP PROXY BINARY FILE DOWNLOAD HELPER ---
  public async downloadFile(
    url: string,
    domainKey = 'kuliah'
  ): Promise<{
    data: ArrayBuffer;
    fileName?: string;
    contentType?: string;
    status: number;
    finalUrl?: string;
  }> {
    try {
      const isMoodleDomain = url.includes('kuliah.uajy.ac.id');

      if (isMoodleDomain) {
        if (
          !this.cookies['kuliah.uajy.ac.id'] ||
          !this.cookies['kuliah.uajy.ac.id'].includes('MoodleSession')
        ) {
          await this.ensureMoodleSession();
        }
      }

      let effectiveCookie = isMoodleDomain
        ? this.cookies['kuliah.uajy.ac.id']
        : this.cookies[domainKey] || this.cookies['kuliah'];

      const executeDownload = async (cookieToUse?: string) => {
        const res = await fetch('/api/app-proxy', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url,
            method: 'GET',
            cookie: cookieToUse,
            responseType: 'arraybuffer',
          }),
        });

        return await res.json();
      };

      let result = await executeDownload(effectiveCookie);

      // Check if the result was a login page redirect (HTML returned instead of presentation/binary)
      const isHtml =
        result.contentType?.includes('text/html') ||
        (result.isBase64 &&
          typeof result.data === 'string' &&
          atob(result.data.substring(0, 100)).includes('<!DOCTYPE'));

      if (isHtml && isMoodleDomain) {
        console.warn('[apiGateway.downloadFile] Received HTML page redirect. Re-authenticating Moodle session...');
        const newCookie = await this.ensureMoodleSession(undefined, undefined, true);
        if (newCookie) {
          result = await executeDownload(newCookie);
        }
      }

      if (result.error) {
        console.error('[apiGateway.downloadFile Error from proxy]', { url, error: result.error });
        throw new Error(`Download error: ${result.error}`);
      }

      // Reject HTML masquerading as document
      if (
        result.contentType?.includes('text/html') &&
        !url.endsWith('.html') &&
        !url.endsWith('.htm')
      ) {
        console.error('[apiGateway.downloadFile HTML Rejection]', {
          url,
          contentType: result.contentType,
          finalUrl: result.finalUrl,
        });
        throw new Error('Gagal mengunduh: Server mengembalikan halaman login web alih-alih berkas materi perkuliahan.');
      }

      if (result.cookieJar) {
        if (isMoodleDomain) {
          this.saveCookieForDomain('kuliah.uajy.ac.id', result.cookieJar);
        } else if (domainKey) {
          this.saveCookieForDomain(domainKey, result.cookieJar);
        }
      }
      if (result.setCookie && result.setCookie.length > 0) {
        if (isMoodleDomain) {
          this.saveCookieForDomain('kuliah.uajy.ac.id', result.setCookie);
        } else if (domainKey) {
          this.saveCookieForDomain(domainKey, result.setCookie);
        }
      }

      let fileName: string | undefined;
      if (result.contentDisposition) {
        const match = result.contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
        if (match && match[1]) {
          fileName = decodeURIComponent(match[1].trim());
        }
      }

      if (!fileName && result.finalUrl) {
        try {
          const lastPart = new URL(result.finalUrl).pathname.split('/').pop();
          if (lastPart && !lastPart.includes('.php') && !lastPart.includes('?')) {
            fileName = decodeURIComponent(lastPart);
          }
        } catch {}
      }

      if (!fileName) {
        try {
          const lastPart = new URL(url).pathname.split('/').pop();
          if (lastPart && !lastPart.includes('.php') && !lastPart.includes('?')) {
            fileName = decodeURIComponent(lastPart);
          }
        } catch {}
      }

      let buffer: ArrayBuffer;
      if (result.isBase64 && typeof result.data === 'string') {
        const binaryString = atob(result.data);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        buffer = bytes.buffer;
      } else {
        buffer = new ArrayBuffer(0);
      }

      return {
        data: buffer,
        fileName,
        contentType: result.contentType,
        status: result.status,
        finalUrl: result.finalUrl,
      };
    } catch (err) {
      console.error('[apiGateway.downloadFile Failed]', { url, error: err });
      throw err;
    }
  }

  /**
   * Recursively search a login response payload for a `fullName` value.
   * Handles the gateway shapes: `{ data: { fullName } }`, `{ fullName }`,
   * JSON strings, arrays, and deeply nested wrappers.
   */
  private extractFullName(payload: unknown, depth = 0): string | undefined {
    if (payload == null || depth > 6) return undefined;

    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          return this.extractFullName(JSON.parse(trimmed), depth + 1);
        } catch {
          return undefined;
        }
      }
      return undefined;
    }

    if (Array.isArray(payload)) {
      for (const item of payload) {
        const found = this.extractFullName(item, depth + 1);
        if (found) return found;
      }
      return undefined;
    }

    if (typeof payload === 'object') {
      const obj = payload as Record<string, unknown>;

      // Prefer the explicit fullName fields at this level
      for (const key of ['fullName', 'fullname', 'namaLengkap', 'nama_lengkap']) {
        const value = obj[key];
        if (typeof value === 'string' && value.trim()) {
          return this.cleanFullName(value);
        }
      }

      // Recurse into common wrapper keys first, then every other value
      for (const key of ['data', 'user', 'profile', 'result', 'results']) {
        if (key in obj) {
          const found = this.extractFullName(obj[key], depth + 1);
          if (found) return found;
        }
      }
      for (const value of Object.values(obj)) {
        const found = this.extractFullName(value, depth + 1);
        if (found) return found;
      }
    }

    return undefined;
  }

  /** Normalize a name: collapse whitespace and strip trailing separators/punctuation. */
  private cleanFullName(name: string): string {
    return name
      .replace(/\s+/g, ' ')
      .replace(/[\s.,;:|·•-]+$/g, '')
      .trim();
  }

  // --- STANDARD MCP JSON-RPC 2.0 HELPER ---
  private isMcpUrl(url: string): boolean {
    return url.endsWith('/mcp') || url.includes('/mcp?') || !url.includes('?nxp');
  }

  private parseMcpPayload<T>(raw: unknown): { result?: T; error?: { code?: number; message?: string } } {
    if (typeof raw === 'string') {
      const dataLines = raw
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .filter((l) => l && l !== '[DONE]');
      for (let i = dataLines.length - 1; i >= 0; i--) {
        try {
          return JSON.parse(dataLines[i]);
        } catch {
          // try previous SSE frame
        }
      }
      try {
        return JSON.parse(raw);
      } catch {
        return {};
      }
    }
    return (raw && typeof raw === 'object' ? raw : {}) as {
      result?: T;
      error?: { code?: number; message?: string };
    };
  }

  private async ensureMcpInitialized(mcpUrl: string, domainKey?: string): Promise<void> {
    if (this.mcpSessions[mcpUrl]) return;
    const initHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    const initRes = await this.makeRequest(
      mcpUrl,
      'POST',
      {
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'ai-uajy', version: '1.0.0' },
        },
      },
      domainKey,
      initHeaders
    );
    if (initRes.mcpSessionId) {
      this.mcpSessions[mcpUrl] = initRes.mcpSessionId;
    }
    const notifyHeaders: Record<string, string> = { ...initHeaders };
    if (this.mcpSessions[mcpUrl]) {
      notifyHeaders['Mcp-Session-Id'] = this.mcpSessions[mcpUrl];
    }
    await this.makeRequest(
      mcpUrl,
      'POST',
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      domainKey,
      notifyHeaders
    );
  }

  private async callMcpRpc<T = Record<string, unknown>>(
    mcpUrl: string,
    method: string,
    params: Record<string, unknown> = {},
    domainKey?: string
  ): Promise<T> {
    if (method !== 'initialize') {
      await this.ensureMcpInitialized(mcpUrl, domainKey);
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (this.mcpSessions[mcpUrl]) {
      headers['Mcp-Session-Id'] = this.mcpSessions[mcpUrl];
    }

    const rpcPayload = {
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      params,
    };
    const res = await this.makeRequest<unknown>(mcpUrl, 'POST', rpcPayload, domainKey, headers);
    if (res.mcpSessionId) {
      this.mcpSessions[mcpUrl] = res.mcpSessionId;
    }

    if (res.status >= 400) {
      throw new Error(`MCP HTTP ${res.status} calling ${method}`);
    }
    const body = this.parseMcpPayload<T>(res.data);
    if (body?.error) {
      throw new Error(body.error.message || `MCP error calling ${method}`);
    }
    return (body?.result ?? res.data) as T;
  }

  private extractMcpToolPayload(result: {
    structuredContent?: unknown;
    content?: Array<{ type?: string; text?: string }>;
    isError?: boolean;
  }): { isError: boolean; data: unknown } {
    const isError = Boolean(result?.isError);
    if (result?.structuredContent !== undefined) {
      return { isError, data: result.structuredContent };
    }
    const text = result?.content?.[0]?.text ?? '';
    try {
      return { isError, data: JSON.parse(text) };
    } catch {
      return { isError, data: text };
    }
  }

  // --- LOGIN TO ACTIVE APIS (AGNOSTIC ACROSS CONFIGURED MCP LIST) ---
  public async loginAll(
    username: string,
    password: string
  ): Promise<{
    kuliah: boolean;
    sikma: boolean;
    siakad: boolean;
    succeededIds: string[];
    outcomes: Record<string, boolean>;
    fullName?: string;
    results: Record<string, unknown>;
  }> {
    this.saveCredentials(username, password);
    await this.syncDefaultEndpointsFromServer();

    const outcomes: Record<string, boolean> = {};
    const results: Record<string, unknown> = {};

    const activeEndpoints = this.getMcpEndpoints().filter((e) => e.enabled);

    for (const api of activeEndpoints) {
      let loginPath = api.loginPath;
      let requiresAuth = api.requiresAuth;

      // Auto-discover login tool if endpoint didn't declare one yet
      if (!loginPath && !requiresAuth && this.isMcpUrl(api.schemaUrl || api.baseUrl)) {
        try {
          const analysis = await this.analyzeEndpoint(api.schemaUrl || api.baseUrl);
          requiresAuth = analysis.requiresAuth;
          loginPath = analysis.loginPath;
        } catch {
          // Ignore discovery error for optional endpoint
        }
      }

      if (!loginPath && !requiresAuth) continue;

      try {
        if (this.isMcpUrl(api.schemaUrl || api.baseUrl)) {
          const mcpUrl = api.schemaUrl || api.baseUrl;
          const loginToolName =
            loginPath && !loginPath.startsWith('/') ? loginPath : `${api.id}_login`;
          const rpcResult = await this.callMcpRpc<{
            structuredContent?: unknown;
            content?: Array<{ text?: string }>;
            isError?: boolean;
          }>(
            mcpUrl,
            'tools/call',
            { name: loginToolName, arguments: { username, password } },
            api.id
          );
          const { isError, data } = this.extractMcpToolPayload(rpcResult);
          outcomes[api.id] = !isError;
          results[api.id] = data;
        } else {
          const loginUrl = `${api.baseUrl}${loginPath || '/login'}`;
          const res = await this.makeRequest(
            loginUrl,
            'POST',
            { username, password },
            api.id
          );

          if (res.status === 200) {
            outcomes[api.id] = true;
            results[api.id] = res.data;
          } else {
            outcomes[api.id] = false;
            results[api.id] = res.data || { error: `HTTP ${res.status}` };
          }
        }
      } catch (err) {
        outcomes[api.id] = false;
        results[api.id] = { error: String(err) };
      }
    }

    const succeededIds = Object.entries(outcomes)
      .filter(([, ok]) => ok)
      .map(([id]) => id);

    // Resolve the authenticated student's full name from whichever MCP login response exposes it
    const fullName =
      this.extractFullName(results.siakad) ||
      this.extractFullName(results.sikma) ||
      this.extractFullName(results.kuliah) ||
      Object.values(results)
        .map((r) => this.extractFullName(r))
        .find((n): n is string => Boolean(n));

    // Also establish genuine Moodle session on kuliah.uajy.ac.id for file downloads
    try {
      await this.ensureMoodleSession(username, password, true);
    } catch (err) {
      console.warn('Moodle session pre-auth warning in loginAll:', err);
    }

    return {
      kuliah: Boolean(outcomes.kuliah),
      sikma: Boolean(outcomes.sikma),
      siakad: Boolean(outcomes.siakad),
      succeededIds,
      outcomes,
      fullName,
      results,
    };
  }

  // --- ENDPOINT SCHEMA ANALYSIS (Standard MCP first, legacy ?nxp fallback) ---
  public async analyzeEndpoint(
    url: string
  ): Promise<{
    requiresAuth: boolean;
    loginPath?: string;
    endpoints: DiscoveredEndpoint[];
    schema: SchemaNode;
  }> {
    if (this.isMcpUrl(url)) {
      try {
        await this.callMcpRpc(url, 'initialize', {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'ai-uajy', version: '1.0.0' },
        });
        const listRes = await this.callMcpRpc<{
          tools?: Array<{
            name: string;
            description?: string;
            inputSchema?: { properties?: Record<string, unknown>; required?: string[] };
          }>;
        }>(url, 'tools/list', {});

        const tools = listRes?.tools || [];
        let loginPath: string | undefined;
        let hasLogin = false;

        const endpoints: DiscoveredEndpoint[] = tools.map((t) => {
          const isLogin = t.name.toLowerCase().endsWith('_login') || t.name.toLowerCase() === 'login';
          if (isLogin) {
            hasLogin = true;
            loginPath = t.name;
          }
          const props = t.inputSchema?.properties || {};
          const reqSet = new Set(t.inputSchema?.required || []);
          const paramsSchema: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(props)) {
            const propObj = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
            paramsSchema[k] = {
              ...propObj,
              required: reqSet.has(k),
            };
          }
          return {
            apiId: 'custom',
            apiName: t.name,
            path: t.name,
            name: t.name,
            description: t.description || t.name,
            method: 'MCP',
            requiresAuth: !isLogin,
            paramsSchema,
            protocol: 'mcp',
            mcpUrl: url,
          };
        });

        return {
          requiresAuth: hasLogin,
          loginPath,
          endpoints,
          schema: {
            path: url,
            name: 'MCP Server',
            description: 'Standard MCP Streamable HTTP Endpoint',
            method: 'POST',
          },
        };
      } catch (mcpErr) {
        console.warn('[apiGateway] MCP discovery failed, trying legacy ?nxp fallback:', mcpErr);
      }
    }

    const schemaUrl = url.includes('?') ? url : `${url}?nxp`;
    const res = await this.makeRequest<SchemaNode>(schemaUrl, 'GET');
    const rootNode = res.data;

    let hasLogin = false;
    let loginPath: string | undefined = undefined;
    const endpoints: DiscoveredEndpoint[] = [];

    const traverse = (node: SchemaNode, apiId = 'custom') => {
      const isLogin =
        node.path.toLowerCase().includes('/login') ||
        node.path.toLowerCase().includes('/auth') ||
        node.name.toLowerCase().includes('login');

      if (isLogin) {
        hasLogin = true;
        loginPath = node.path;
      }

      if (node.isLeaf) {
        const requiresAuth =
          Boolean(node.enforcesGuardHere) ||
          Boolean(node.inheritedGuards && node.inheritedGuards.length > 0);

        endpoints.push({
          apiId,
          apiName: node.name || node.path,
          path: node.path,
          name: node.name,
          description: node.description || `Call ${node.path}`,
          method: node.method || 'GET',
          requiresAuth,
          paramsSchema: node.schema || {},
        });
      }

      if (node.children) {
        for (const child of Object.values(node.children)) {
          traverse(child, apiId);
        }
      }
    };

    traverse(rootNode);

    return {
      requiresAuth: hasLogin || endpoints.some((e) => e.requiresAuth),
      loginPath,
      endpoints,
      schema: rootNode,
    };
  }

  // --- INITIALIZE ACTIVE SCHEMAS AND DISCOVER ALL TOOLS ---
  public async initializeAllTools(): Promise<ToolFunctionDeclaration[]> {
    const declarations: ToolFunctionDeclaration[] = [];
    this.discoveredEndpoints = [];

    await this.syncDefaultEndpointsFromServer();
    const activeEndpoints = this.getMcpEndpoints().filter((e) => e.enabled);

    for (const api of activeEndpoints) {
      try {
        const { endpoints, schema } = await this.analyzeEndpoint(api.schemaUrl);
        this.activeSchemas[api.id] = schema;

        for (const ep of endpoints) {
          ep.apiId = api.id;
          ep.apiName = api.name;
          this.discoveredEndpoints.push(ep);

          const decl = this.convertToFunctionDeclaration(ep);
          if (decl) {
            declarations.push(decl);
          }
        }
      } catch (err) {
        console.warn(`Failed to initialize schema for ${api.name}:`, err);
      }
    }

    return declarations;
  }

  private convertToFunctionDeclaration(ep: DiscoveredEndpoint): ToolFunctionDeclaration | null {
    if (
      ep.path === '/login' ||
      ep.path === '/logout' ||
      ep.name.endsWith('_login') ||
      ep.name.endsWith('_logout')
    ) {
      return null;
    }

    const functionName =
      ep.protocol === 'mcp'
        ? ep.name
        : `${ep.apiId}_${
            ep.path
              .replace(/^\//, '')
              .replace(/[\/\-_]([a-z])/g, (_, g) => g.toUpperCase())
              .replace(/[^a-zA-Z0-9]/g, '') || ep.name
          }`;

    const properties: Record<string, { type: ToolSchemaType; description: string }> = {};
    const required: string[] = [];

    if (ep.paramsSchema && typeof ep.paramsSchema === 'object') {
      for (const [key, prop] of Object.entries(ep.paramsSchema)) {
        const p = prop as { type?: string; description?: string; required?: boolean };
        let paramType: ToolSchemaType = 'STRING';
        if (p.type === 'integer' || p.type === 'number') paramType = 'INTEGER';
        else if (p.type === 'boolean') paramType = 'BOOLEAN';
        else if (p.type === 'array') paramType = 'ARRAY';
        else if (p.type === 'object') paramType = 'OBJECT';

        properties[key] = {
          type: paramType,
          description: p.description || key,
        };

        if (p.required) {
          required.push(key);
        }
      }
    }

    return {
      name: functionName,
      description: `[${ep.apiName}] ${ep.description} (Endpoint: ${ep.path}, Method: ${ep.method})`,
      parameters: {
        type: 'OBJECT',
        properties,
        ...(required.length > 0 ? { required } : {}),
      },
    };
  }

  // --- DISPATCH FUNCTION CALL FROM GEMINI ---
  public async executeDiscoveredTool(
    toolName: string,
    args: Record<string, unknown>
  ): Promise<{ summary: string; data: unknown } | null> {
    const matched = this.discoveredEndpoints.find((ep) => {
      if (ep.protocol === 'mcp') {
        return ep.name === toolName;
      }
      const cleanPath = ep.path
        .replace(/^\//, '')
        .replace(/[\/\-_]([a-z])/g, (_, g) => g.toUpperCase())
        .replace(/[^a-zA-Z0-9]/g, '');
      const expectedName = `${ep.apiId}_${cleanPath || ep.name}`;
      return expectedName === toolName || ep.name === toolName;
    });

    if (!matched) return null;

    const allConfigs = this.getMcpEndpoints();
    const apiConfig = allConfigs.find((a) => a.id === matched.apiId);

    if (matched.protocol === 'mcp') {
      const mcpUrl = matched.mcpUrl || apiConfig?.schemaUrl || apiConfig?.baseUrl || '';
      if (!mcpUrl) return null;

      let rpcResult = await this.callMcpRpc<{
        structuredContent?: unknown;
        content?: Array<{ text?: string }>;
        isError?: boolean;
      }>(mcpUrl, 'tools/call', { name: matched.name, arguments: args }, matched.apiId);

      let parsed = this.extractMcpToolPayload(rpcResult);
      const errText = typeof parsed.data === 'string' ? parsed.data : JSON.stringify(parsed.data);

      if (parsed.isError && (errText.includes('401') || errText.toLowerCase().includes('unauthorized'))) {
        const creds = this.getCredentials();
        if (creds && creds.password) {
          const loginToolName =
            apiConfig?.loginPath && !apiConfig.loginPath.startsWith('/')
              ? apiConfig.loginPath
              : `${matched.apiId}_login`;
          const loginRes = await this.callMcpRpc<{
            structuredContent?: unknown;
            content?: Array<{ text?: string }>;
            isError?: boolean;
          }>(
            mcpUrl,
            'tools/call',
            { name: loginToolName, arguments: { username: creds.username, password: creds.password } },
            matched.apiId
          );
          if (!loginRes.isError) {
            rpcResult = await this.callMcpRpc(
              mcpUrl,
              'tools/call',
              { name: matched.name, arguments: args },
              matched.apiId
            );
            parsed = this.extractMcpToolPayload(rpcResult);
          }
        }
      }

      return {
        summary: `MCP ${matched.apiName}: ${matched.name} (${parsed.isError ? 'error' : 'ok'})`,
        data: parsed.data,
      };
    }

    const baseUrl = apiConfig ? apiConfig.baseUrl : '';
    if (!baseUrl) return null;

    let targetUrl = `${baseUrl}${matched.path}`;

    let postData: unknown = undefined;
    if (matched.method === 'GET') {
      const qParams = new URLSearchParams();
      for (const [k, v] of Object.entries(args)) {
        if (v !== undefined && v !== null) {
          qParams.set(k, String(v));
        }
      }
      const qs = qParams.toString();
      if (qs) {
        targetUrl += `${targetUrl.includes('?') ? '&' : '?'}${qs}`;
      }
    } else {
      postData = args;
    }

    let res = await this.makeRequest(targetUrl, matched.method, postData, matched.apiId);

    // Auto retry with re-login if 401
    if (res.status === 401) {
      const creds = this.getCredentials();
      if (creds && creds.password) {
        const loginPath = apiConfig?.loginPath || '/login';
        const loginUrl = `${baseUrl}${loginPath}`;
        const loginRes = await this.makeRequest(
          loginUrl,
          'POST',
          { username: creds.username, password: creds.password },
          matched.apiId
        );
        if (loginRes.status === 200) {
          res = await this.makeRequest(targetUrl, matched.method, postData, matched.apiId);
        }
      }
    }

    return {
      summary: `Panggilan API ${matched.apiName}: ${matched.path} (${res.status})`,
      data: res.data,
    };
  }

  public getDiscoveredEndpoints(): DiscoveredEndpoint[] {
    return this.discoveredEndpoints;
  }
}

export const apiGateway = new ApiGatewayService();
