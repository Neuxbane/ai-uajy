/**
 * Schedule Matcher service based on master timetable dataset in example/good-visual.js.
 * Enriches raw courses from kuliah.uajy.ac.id with Day, Session Time, Room, and Lecturer.
 */

export interface SessionInfo {
  label: string;
  start: number; // Decimal hours, e.g. 7.0
  end: number;   // Decimal hours, e.g. 9.5
  timeRange: string;
}

export interface MasterScheduleItem {
  name: string;
  room: string;
}

export interface MasterDaySchedule {
  day: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat';
  session1: MasterScheduleItem[];
  session2: MasterScheduleItem[];
  session3: MasterScheduleItem[];
  session4: MasterScheduleItem[];
  session5: MasterScheduleItem[];
}

export interface EnrichedCourseSchedule {
  courseId?: string;
  courseName: string;
  matchedName: string;
  day: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat';
  sessionKey: 'session1' | 'session2' | 'session3' | 'session4' | 'session5';
  sessionLabel: string;
  timeRange: string;
  room: string;
  lecturer?: string;
  isToday?: boolean;
  status?: 'active' | 'upcoming' | 'finished' | 'scheduled';
}

export const SESSION_META: Record<string, SessionInfo> = {
  session1: { label: 'Sesi 1 (07:00 - 09:30)', start: 7.0, end: 9.5, timeRange: '07:00 - 09:30' },
  session2: { label: 'Sesi 2 (10:00 - 12:30)', start: 10.0, end: 12.5, timeRange: '10:00 - 12:30' },
  session3: { label: 'Sesi 3 (13:00 - 15:30)', start: 13.0, end: 15.5, timeRange: '13:00 - 15:30' },
  session4: { label: 'Sesi 4 (16:00 - 18:30)', start: 16.0, end: 18.5, timeRange: '16:00 - 18:30' },
  session5: { label: 'Sesi 5 (18:30 - 21:00)', start: 18.5, end: 21.0, timeRange: '18:30 - 21:00' },
};

export const MASTER_SCHEDULE_DATA: MasterDaySchedule[] = [
  {
    day: 'Senin',
    session1: [
      { name: 'Basis Data Teori (D) - IW', room: 'R. 3215' },
      { name: 'Kewirausahaan (D) - ZEN', room: 'R. 3315' },
      { name: 'Manajemen Proyek (A) - PM', room: 'R. 3318 - AB' },
      { name: 'Penulisan Proposal Tugas Akhir (C) - WIL', room: 'R. 3415' },
    ],
    session2: [],
    session3: [],
    session4: [
      { name: 'Masyarakat Digital (A) - MRT', room: 'R. 3215' },
      { name: 'Struktur Data Teori (A) - EDU', room: 'R. 3315' },
      { name: 'Struktur Data Teori (B) - BLS', room: 'R. 3318 - AB' },
      { name: 'Matematika Pembelajaran Mesin (A) - PR', room: 'R. 3327' },
    ],
    session5: [
      { name: 'Pengembangan Diri dan Adaptasi Profesional (A) - MRT', room: 'R. 3215' },
    ],
  },
  {
    day: 'Selasa',
    session1: [
      { name: 'Pengantar Teknologi Informasi (B) - YON', room: 'R. 3315' },
      { name: 'Peretasan Etis (A) - WIL', room: 'R. 3318 - AB' },
      { name: 'Pemikiran Desain dan Kreativitas (A) - VDC', room: 'R. 3327' },
      { name: 'Pemikiran Desain dan Kreativitas (E) - LBP', room: 'R. 3415' },
      { name: 'Kecerdasan Bisnis (A) - IW', room: 'Lab. Komputasi Selatan' },
      { name: 'Pembelajaran Mendalam (A) - YSP/BYD', room: 'Lab. Jaringan Komputer' },
    ],
    session2: [
      { name: 'Logika Komputasional (A) - PA', room: 'R. 3215' },
      { name: 'Masyarakat Digital (B) - MRT', room: 'R. 3315' },
      { name: 'Jaringan Komputer Teori (C) - YSP', room: 'R. 3318 - AB' },
      { name: 'Jaringan Komputer Teori (D) - FBP', room: 'R. 3327' },
      { name: 'Analisis Algoritma (A) - AGP', room: 'R. 3415' },
      { name: 'Teknik Penambangan Data (A) - PM', room: 'R. 3421' },
      { name: 'Etika Profesi (C) - AJS', room: 'R. 3422' },
      { name: 'Kriptografi (A) - WIL', room: 'Lab. Komputasi Utara' },
      { name: 'Penulisan Proposal Tugas Akhir (D) - BLS', room: 'Lab. Komputasi Selatan' },
    ],
    session3: [
      { name: 'Logika Komputasional (B) - PA', room: 'R. 3215' },
      { name: 'Statistika Dasar (A) - ERN', room: 'R. 3315' },
      { name: 'Struktur Data Teori (C) - YON', room: 'R. 3318 - AB' },
      { name: 'Basis Data Teori (A) - EDU', room: 'R. 3327' },
      { name: 'Jaringan Komputer Teori (B) - DEV', room: 'R. 3415' },
      { name: 'Etika Profesi (A) - SYT', room: 'R. 3421' },
      { name: 'Etika Profesi (D) - AJS', room: 'R. 3422' },
      { name: 'Pengolahan Citra Digital (A) - BYD', room: 'Lab. Komputasi Selatan' },
    ],
    session4: [
      { name: 'Jaringan Komputer Teori (A) - DEV', room: 'R. 3215' },
      { name: 'Kewirausahaan (B) - BTS', room: 'R. 3315' },
      { name: 'Basis Data Teori (B) - EDU', room: 'R. 3327' },
      { name: 'Etika Profesi (B) - AWR', room: 'R. 3415' },
      { name: 'Dasar Pemrograman Teori (A) - PM', room: 'R. 3421' },
    ],
    session5: [
      { name: 'Penulisan Proposal Tugas Akhir (E) - MRT', room: 'R. 3415' },
    ],
  },
  {
    day: 'Rabu',
    session1: [
      { name: 'Pendidikan Pancasila (C) - LEO', room: 'R. 3215' },
      { name: 'Manajemen Proyek (B) - EDU', room: 'R. 3315' },
      { name: 'Pengantar Kecerdasan Buatan (C) - BYD', room: 'R. 3318 - AB' },
      { name: 'Basis Data Praktek (D) - IW', room: 'Lab. Komputasi Utara' },
    ],
    session2: [
      { name: 'Logika Komputasional (C) - PA', room: 'R. 3215' },
      { name: 'Aljabar Linier (A) - ZEN', room: 'R. 3315' },
      { name: 'Pengantar Kecerdasan Buatan (A) - AGP', room: 'R. 3318 - AB' },
      { name: 'Pemikiran Desain dan Kreativitas (C) - VDC', room: 'R. 3327' },
      { name: 'Inovasi Solusi Teknologi berbasis AI (A) - DK', room: 'R. 3415' },
      { name: 'Pengembangan Perangkat Lunak Agile (A) - YON', room: 'R. 3421' },
      { name: 'Pemrosesan Data Real-time (A) - SYT', room: 'R. 3422' },
      { name: 'Basis Data Praktek (A) - EDU', room: 'Lab. Komputasi Utara' },
      { name: 'Forensik Digital (A) - WIL', room: 'Lab. Komputasi Selatan' },
    ],
    session3: [
      { name: 'Pendidikan Pancasila (B) - LEO', room: 'R. 3215' },
      { name: 'Pengantar Teknologi Informasi (C) - YON/DEV', room: 'R. 3315' },
      { name: 'Manajemen Proyek (D) - AWR', room: 'R. 3318 - AB' },
      { name: 'Pengantar Sistem Digital (A) - BYD', room: 'R. 3327' },
      { name: 'Penulisan Proposal Tugas Akhir (B) - YSP', room: 'R. 3415' },
      { name: 'Sosio-Informatika (A) - MRT', room: 'R. 3421' },
      { name: 'Administrasi Basis Data (A) - IW', room: 'Lab. Komputasi Utara' },
    ],
    session4: [
      { name: 'Bahasa Inggris Khusus (A) - VDC', room: 'R. 3215' },
      { name: 'Metode Numerik (A) - PR', room: 'R. 3327' },
      { name: 'Data Governance (A) - DK', room: 'R. 3421' },
    ],
    session5: [
      { name: 'Jaringan Komputer Praktek (A) - DEV', room: 'R. 3215' },
      { name: 'Kepemimpinan dan Manajemen Tim dalam Profesi TI (A) - FBP', room: 'R. 3315' },
      { name: 'Jaringan Komputer Praktek (C) - YSP', room: 'R. 3421' },
    ],
  },
  {
    day: 'Kamis',
    session1: [
      { name: 'Analisis Algoritma (B) - AGP', room: 'R. 3215' },
      { name: 'Aljabar Linier (B) - ZEN', room: 'R. 3315' },
      { name: 'Pengenalan Pola (A) - AJS', room: 'R. 3318 - AB' },
      { name: 'Pengantar Sistem Digital (C) - BYD', room: 'R. 3327' },
      { name: 'Pengantar Teknologi Informasi (A) - YON', room: 'R. 3415' },
    ],
    session2: [
      { name: 'Analisis Algoritma (C) - AGP', room: 'R. 3215' },
      { name: 'Aljabar Linier (C) - ZEN', room: 'R. 3315' },
      { name: 'Pengantar Kecerdasan Buatan (D) - BYD', room: 'R. 3318 - AB' },
      { name: 'Grafika Komputer (A) - SYT', room: 'R. 3327' },
      { name: 'Keamanan Cloud (A) - WIL', room: 'R. 3421' },
      { name: 'Pemrograman Web Dasar (A) - YH', room: 'R. 3422' },
      { name: 'Struktur Data Praktek (B) - BLS', room: 'Lab. Komputasi Utara' },
      { name: 'Pemrosesan Bahasa Alami (A) - YSP/DEV', room: 'Lab. Jaringan Komputer' },
    ],
    session3: [
      { name: 'Keamanan Jaringan (A) - WIL', room: 'R. 3318 - AB' },
      { name: 'Pemrograman Aplikasi Web (A) - FBP', room: 'R. 3421' },
      { name: 'Pemrograman Web Dasar (D) - YH', room: 'R. 3422' },
      { name: 'Struktur Data Praktek (C) - YON', room: 'Lab. Komputasi Utara' },
      { name: 'Visualisasi dan Interpretasi Data (A) - DK', room: 'Lab. Komputasi Selatan' },
      { name: 'Pembelajaran Mesin (A) - YSP/DEV', room: 'Lab. Jaringan Komputer' },
    ],
    session4: [
      { name: 'Basis Data Teori (C) - IW', room: 'R. 3215' },
      { name: 'Pengujian Perangkat Lunak (A) - BLS', room: 'R. 3315' },
      { name: 'Pemikiran Desain dan Kreativitas (D) - VDC', room: 'R. 3327' },
      { name: 'Basis Data Praktek (B) - EDU', room: 'Lab. Komputasi Utara' },
    ],
    session5: [
      { name: 'Jaringan Komputer Praktek (D) - FBP', room: 'R. 3215' },
    ],
  },
  {
    day: 'Jumat',
    session1: [
      { name: 'Pendidikan Pancasila (A) - LEO', room: 'R. 3215' },
      { name: 'Penulisan Proposal Tugas Akhir (A) - IW', room: 'R. 3315' },
      { name: 'Pengantar Kecerdasan Buatan (B) - AGP', room: 'R. 3318 - AB' },
      { name: 'Statistika Inferensial (A) - ZEN', room: 'R. 3327' },
      { name: 'Pemikiran Desain dan Kreativitas (F) - VDC', room: 'R. 3415' },
    ],
    session2: [
      { name: 'Masyarakat Digital (C) - MRT', room: 'R. 3215' },
      { name: 'Kewirausahaan (C) - ZEN', room: 'R. 3315' },
      { name: 'Arsitektur Perangkat Lunak (A) - BLS', room: 'R. 3318 - AB' },
      { name: 'Pengantar Sistem Digital (B) - BYD', room: 'R. 3327' },
      { name: 'Analisis Algoritma (D) - AGP', room: 'R. 3415' },
      { name: 'Pemrograman Web Dasar (C) - YH', room: 'R. 3422' },
      { name: 'Dasar Pemrograman Praktek (A) - PM', room: 'Lab. Komputasi Utara' },
      { name: 'Pemrograman Paralel (A) - PR', room: 'Lab. Informatika Lanjut' },
    ],
    session3: [
      { name: 'Kewirausahaan (A) - BTS', room: 'R. 3215' },
      { name: 'Statistika Dasar (C) - ERN', room: 'R. 3315' },
      { name: 'Manajemen Proyek (C) - AWR', room: 'R. 3318 - AB' },
      { name: 'Pemikiran Desain dan Kreativitas (B) - LBP', room: 'R. 3327' },
      { name: 'Pemrograman Web Dasar (B) - YH', room: 'R. 3422' },
      { name: 'Basis Data Praktek (C) - IW', room: 'Lab. Komputasi Utara' },
    ],
    session4: [
      { name: 'Statistika Dasar (B) - ERN', room: 'R. 3315' },
      { name: 'Struktur Data Praktek (A) - EDU', room: 'Lab. Komputasi Utara' },
      { name: 'Desain Interaksi (A) - FBP', room: 'Lab. Jaringan Komputer' },
    ],
    session5: [
      { name: 'Jaringan Komputer Praktek (B) - DEV', room: 'R. 3215' },
      { name: 'Pemecahan Masalah dan Berpikir Kritis dalam Pengembangan Solusi TI (A) - FBP', room: 'R. 3315' },
    ],
  },
];

/** Strict normalization from example/good-visual.js */
export const cleanString = (s: string): string => {
  return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
};

/**
 * Match enrolled courses from kuliah.uajy.ac.id against master schedule data
 */
export function matchCoursesToSchedule(
  courses: Array<{ id?: string; name: string }>
): EnrichedCourseSchedule[] {
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const now = new Date();
  const currentDayName = dayNames[now.getDay()];
  const currentDecimalTime = now.getHours() + now.getMinutes() / 60;

  // 1. Normalize enrolled courses
  const enrolledParsed = courses.map((c) => {
    const rawTitle = c.name || '';
    // Strip semester tag: e.g. "Pembelajaran Mesin A (Gasal TA 2026-2027)" -> "Pembelajaran Mesin A"
    const cleanedTitle = rawTitle.replace(/\s*\((?:Gasal|Genap|Antara|TA|Semester).*?\)/i, '').trim();
    return {
      courseId: c.id,
      rawTitle,
      cleanKey: cleanString(cleanedTitle),
    };
  });

  const matched: EnrichedCourseSchedule[] = [];

  // 2. Scan master schedule data
  for (const dayData of MASTER_SCHEDULE_DATA) {
    const sessionKeys: Array<'session1' | 'session2' | 'session3' | 'session4' | 'session5'> = [
      'session1',
      'session2',
      'session3',
      'session4',
      'session5',
    ];

    for (const sessKey of sessionKeys) {
      const items = dayData[sessKey];
      for (const item of items) {
        // Strip lecturer tail: e.g. "Pembelajaran Mesin (A) - YSP/DEV" -> "Pembelajaran Mesin (A)"
        const schedBase = item.name.replace(/\s*-\s*[A-Z0-9\/]+$/i, '').trim();
        const schedCleanKey = cleanString(schedBase);

        // Strict matching as specified in example/good-visual.js to prevent substring conflicts
        // (e.g. "Pembelajaran Mesin" must NEVER match inside "Matematika Pembelajaran Mesin")
        const match = enrolledParsed.find((c) => {
          if (c.cleanKey === schedCleanKey) return true;
          // Only permit startsWith if the course starts with the schedule key (or vice-versa)
          // AND the difference in length is at most 2 characters (e.g., missing class section letter)
          if (c.cleanKey.startsWith(schedCleanKey) || schedCleanKey.startsWith(c.cleanKey)) {
            const diff = Math.abs(c.cleanKey.length - schedCleanKey.length);
            if (diff <= 2) return true;
          }
          return false;
        });

        if (match) {
          const sessMeta = SESSION_META[sessKey];
          const isToday = dayData.day === currentDayName;

          let status: 'active' | 'upcoming' | 'finished' | 'scheduled' = 'scheduled';
          if (isToday) {
            if (currentDecimalTime >= sessMeta.start && currentDecimalTime <= sessMeta.end) {
              status = 'active';
            } else if (currentDecimalTime < sessMeta.start) {
              status = 'upcoming';
            } else {
              status = 'finished';
            }
          }

          // Extract lecturer code
          const lecturerMatch = item.name.match(/\s*-\s*([A-Z0-9\/]+)$/i);
          const lecturer = lecturerMatch ? lecturerMatch[1] : undefined;

          matched.push({
            courseId: match.courseId,
            courseName: match.rawTitle,
            matchedName: item.name,
            day: dayData.day,
            sessionKey: sessKey,
            sessionLabel: sessMeta.label,
            timeRange: sessMeta.timeRange,
            room: item.room,
            lecturer,
            isToday,
            status,
          });
        }
      }
    }
  }

  // Sort by day and session
  const dayOrder: Record<string, number> = { Senin: 1, Selasa: 2, Rabu: 3, Kamis: 4, Jumat: 5 };
  return matched.sort((a, b) => {
    if (dayOrder[a.day] !== dayOrder[b.day]) {
      return dayOrder[a.day] - dayOrder[b.day];
    }
    return a.sessionKey.localeCompare(b.sessionKey);
  });
}
