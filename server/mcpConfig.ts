export interface ServerMcpPreset {
  id: string;
  name: string;
  url: string;
  description: string;
  enabled: boolean;
  requiresAuth?: boolean;
  loginPath?: string;
}

const FALLBACK_MCP_PRESETS: ServerMcpPreset[] = [
  {
    id: 'kuliah',
    name: 'Kuliah UAJY (MCP)',
    url: 'https://kuliah.uajy-api.exxo.top/mcp',
    description: 'Endpoint MCP akademik untuk mata kuliah, tugas, materi, dan aktivitas kelas.',
    enabled: true,
    requiresAuth: true,
    loginPath: 'kuliah_login',
  },
  {
    id: 'sikma',
    name: 'SIKMA UAJY (MCP)',
    url: 'https://sikma.uajy-api.exxo.top/mcp',
    description: 'Endpoint MCP kemahasiswaan untuk beasiswa, poin SKPI, ormawa, dan SPAMA.',
    enabled: true,
    requiresAuth: true,
    loginPath: 'sikma_login',
  },
  {
    id: 'siakad',
    name: 'SIAKAD UAJY (MCP)',
    url: 'https://siakad.uajy-api.exxo.top/mcp',
    description: 'Endpoint MCP sistem informasi akademik untuk KRS, jadwal, nilai, dan SPP.',
    enabled: true,
    requiresAuth: true,
    loginPath: 'siakad_login',
  },
];

function slugifyId(raw: string, fallbackIndex: number): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `mcp-${fallbackIndex + 1}`;
}

function inferNameFromUrl(rawUrl: string, index: number): string {
  try {
    const parsed = new URL(rawUrl);
    const firstLabel = parsed.hostname.split('.')[0];
    if (firstLabel && firstLabel !== '127' && firstLabel !== 'localhost') {
      return `${firstLabel.toUpperCase()} (MCP)`;
    }
    return `MCP Server ${index + 1} (:${parsed.port || '80'})`;
  } catch {
    return `MCP Server ${index + 1}`;
  }
}

function normalizePreset(item: Record<string, unknown>, index: number): ServerMcpPreset | null {
  const url = typeof item.url === 'string' ? item.url.trim() : '';
  if (!url) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  } catch {
    return null;
  }

  const name =
    typeof item.name === 'string' && item.name.trim()
      ? item.name.trim()
      : inferNameFromUrl(url, index);

  const id =
    typeof item.id === 'string' && item.id.trim()
      ? slugifyId(item.id.trim(), index)
      : slugifyId(name, index);

  const description =
    typeof item.description === 'string' && item.description.trim()
      ? item.description.trim()
      : 'Endpoint MCP Streamable HTTP yang dikonfigurasi pada server.';

  const enabled = typeof item.enabled === 'boolean' ? item.enabled : true;
  const requiresAuth = typeof item.requiresAuth === 'boolean' ? item.requiresAuth : undefined;
  const loginPath =
    typeof item.loginPath === 'string' && item.loginPath.trim()
      ? item.loginPath.trim()
      : typeof item.loginTool === 'string' && item.loginTool.trim()
      ? item.loginTool.trim()
      : undefined;

  return {
    id,
    name,
    url,
    description,
    enabled,
    requiresAuth,
    loginPath,
  };
}

/**
 * Parses agnostic MCP server definitions from process.env.MCP_SERVERS.
 *
 * Supported formats:
 * 1. JSON array:
 *    MCP_SERVERS='[{"id":"kuliah","name":"Kuliah","url":"http://127.0.0.1:3001/mcp"}]'
 * 2. Comma/newline-separated list of URLs or "Name|URL" / "id=URL" pairs:
 *    MCP_SERVERS='Kuliah|http://127.0.0.1:3001/mcp,SIAKAD|http://127.0.0.1:3002/mcp'
 *    MCP_SERVERS='http://127.0.0.1:3001/mcp,http://127.0.0.1:3002/mcp'
 */
export function getConfiguredMcpDefaults(): {
  servers: ServerMcpPreset[];
  source: 'env' | 'default';
} {
  const raw = process.env.MCP_SERVERS?.trim();
  if (!raw) {
    return { servers: FALLBACK_MCP_PRESETS, source: 'default' };
  }

  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const servers = parsed
          .map((item, idx) =>
            item && typeof item === 'object'
              ? normalizePreset(item as Record<string, unknown>, idx)
              : null
          )
          .filter((item): item is ServerMcpPreset => item !== null);
        if (servers.length > 0) {
          return { servers, source: 'env' };
        }
      }
    } catch {
      // Fall through to delimiter parsing
    }
  }

  const entries = raw
    .split(/[\n,]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const servers: ServerMcpPreset[] = [];
  entries.forEach((entry, idx) => {
    let name: string | undefined;
    let url = entry;

    if (entry.includes('|')) {
      const [label, ...rest] = entry.split('|');
      name = label.trim();
      url = rest.join('|').trim();
    } else if (!entry.startsWith('http://') && !entry.startsWith('https://') && entry.includes('=')) {
      const eqIdx = entry.indexOf('=');
      name = entry.slice(0, eqIdx).trim();
      url = entry.slice(eqIdx + 1).trim();
    }

    const normalized = normalizePreset({ name, url }, idx);
    if (normalized) {
      servers.push(normalized);
    }
  });

  if (servers.length > 0) {
    return { servers, source: 'env' };
  }

  return { servers: FALLBACK_MCP_PRESETS, source: 'default' };
}

/**
 * Explicitly allowlists origins configured by the server administrator in MCP_SERVERS
 * (for example, local or Docker-internal MCP services like http://127.0.0.1:3001/mcp)
 * while keeping SSRF blocks active for all arbitrary user-supplied URLs.
 */
export function isServerAllowlistedMcpUrl(rawUrl: string): boolean {
  const { servers, source } = getConfiguredMcpDefaults();
  if (source !== 'env') return false;

  try {
    const target = new URL(rawUrl);
    return servers.some((s) => {
      try {
        const allowed = new URL(s.url);
        return allowed.origin === target.origin;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}
