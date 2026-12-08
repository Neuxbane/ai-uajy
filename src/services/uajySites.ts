export interface UAJYSiteConfig {
  id: string;
  name: string;
  shortName: string;
  url: string;
  category: 'academic' | 'administrative' | 'library' | 'public';
  iconName: string;
  requiresAuth: boolean;
  badge?: string;
  description: string;
  defaultPath?: string;
}

export const UAJY_SITES_REGISTRY: UAJYSiteConfig[] = [
  {
    id: 'kuliah',
    name: 'Kuliah UAJY (Moodle LMS)',
    shortName: 'Kuliah',
    url: 'https://kuliah.uajy.ac.id',
    defaultPath: '/my/',
    category: 'academic',
    iconName: 'GraduationCap',
    requiresAuth: true,
    badge: 'Moodle LMS',
    description: 'Portal pembelajaran daring, materi perkuliahan, kuis, forum, dan pengumpulan tugas mahasiswa UAJY.',
  },
  {
    id: 'sikma',
    name: 'SIKMA UAJY (Sistem Informasi Kemahasiswaan & Alumni)',
    shortName: 'SIKMA',
    url: 'https://sikma.uajy.ac.id',
    category: 'administrative',
    iconName: 'Award',
    requiresAuth: true,
    badge: 'Kemahasiswaan',
    description: 'Portal beasiswa, kegiatan organisasi mahasiswa (ormawa), prestasi, dan verifikasi SKPI UAJY.',
  },
  {
    id: 'siatma',
    name: 'SIATMA UAJY (Sistem Informasi Atma Jaya)',
    shortName: 'SIATMA',
    url: 'https://siatma.uajy.ac.id',
    category: 'administrative',
    iconName: 'FileText',
    requiresAuth: true,
    badge: 'KRS & Nilai',
    description: 'Portal akademik mahasiswa pengisian KRS, transkrip nilai, jadwal kuliah, presensi, dan status SPP.',
  },
  {
    id: 'siakad',
    name: 'SIAKAD UAJY (Sistem Informasi Akademik Terpadu)',
    shortName: 'SIAKAD',
    url: 'https://siakad.uajy.ac.id',
    category: 'academic',
    iconName: 'BookOpen',
    requiresAuth: true,
    badge: 'Akademik',
    description: 'Sistem Informasi Akademik Terpadu untuk civitas akademika Universitas Atma Jaya Yogyakarta.',
  },
];

export function getSiteById(id: string): UAJYSiteConfig | undefined {
  return UAJY_SITES_REGISTRY.find((s) => s.id === id);
}

export function findSiteByUrl(url: string): UAJYSiteConfig | undefined {
  try {
    const parsed = new URL(url);
    return UAJY_SITES_REGISTRY.find((s) => {
      try {
        const siteHost = new URL(s.url).hostname;
        return parsed.hostname === siteHost || parsed.hostname.endsWith('.' + siteHost);
      } catch {
        return false;
      }
    });
  } catch {
    return undefined;
  }
}
