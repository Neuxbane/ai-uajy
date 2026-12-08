(function () {
    // 1. Master Timetable Schedule
    const scheduleData = [
        {
            "day": "Senin",
            "session1": [
                { "name": "Basis Data Teori (D) - IW", "room": "R. 3215" },
 { "name": "Kewirausahaan (D) - ZEN", "room": "R. 3315" },
 { "name": "Manajemen Proyek (A) - PM", "room": "R. 3318 - AB" },
 { "name": "Penulisan Proposal Tugas Akhir (C) - WIL", "room": "R. 3415" }
            ],
            "session2": [], "session3": [],
            "session4": [
                { "name": "Masyarakat Digital (A) - MRT", "room": "R. 3215" },
 { "name": "Struktur Data Teori (A) - EDU", "room": "R. 3315" },
 { "name": "Struktur Data Teori (B) - BLS", "room": "R. 3318 - AB" },
 { "name": "Matematika Pembelajaran Mesin (A) - PR", "room": "R. 3327" }
            ],
            "session5": [
                { "name": "Pengembangan Diri dan Adaptasi Profesional (A) - MRT", "room": "R. 3215" }
            ]
        },
        {
            "day": "Selasa",
            "session1": [
                { "name": "Pengantar Teknologi Informasi (B) - YON", "room": "R. 3315" },
 { "name": "Peretasan Etis (A) - WIL", "room": "R. 3318 - AB" },
 { "name": "Pemikiran Desain dan Kreativitas (A) - VDC", "room": "R. 3327" },
 { "name": "Pemikiran Desain dan Kreativitas (E) - LBP", "room": "R. 3415" },
 { "name": "Kecerdasan Bisnis (A) - IW", "room": "Lab. Komputasi Selatan" },
 { "name": "Pembelajaran Mendalam (A) - YSP/BYD", "room": "Lab. Jaringan Komputer" }
            ],
            "session2": [
                { "name": "Logika Komputasional (A) - PA", "room": "R. 3215" },
 { "name": "Masyarakat Digital (B) - MRT", "room": "R. 3315" },
 { "name": "Jaringan Komputer Teori (C) - YSP", "room": "R. 3318 - AB" },
 { "name": "Jaringan Komputer Teori (D) - FBP", "room": "R. 3327" },
 { "name": "Analisis Algoritma (A) - AGP", "room": "R. 3415" },
 { "name": "Teknik Penambangan Data (A) - PM", "room": "R. 3421" },
 { "name": "Etika Profesi (C) - AJS", "room": "R. 3422" },
 { "name": "Kriptografi (A) - WIL", "room": "Lab. Komputasi Utara" },
 { "name": "Penulisan Proposal Tugas Akhir (D) - BLS", "room": "Lab. Komputasi Selatan" }
            ],
            "session3": [
                { "name": "Logika Komputasional (B) - PA", "room": "R. 3215" },
 { "name": "Statistika Dasar (A) - ERN", "room": "R. 3315" },
 { "name": "Struktur Data Teori (C) - YON", "room": "R. 3318 - AB" },
 { "name": "Basis Data Teori (A) - EDU", "room": "R. 3327" },
 { "name": "Jaringan Komputer Teori (B) - DEV", "room": "R. 3415" },
 { "name": "Etika Profesi (A) - SYT", "room": "R. 3421" },
 { "name": "Etika Profesi (D) - AJS", "room": "R. 3422" },
 { "name": "Pengolahan Citra Digital (A) - BYD", "room": "Lab. Komputasi Selatan" }
            ],
            "session4": [
                { "name": "Jaringan Komputer Teori (A) - DEV", "room": "R. 3215" },
 { "name": "Kewirausahaan (B) - BTS", "room": "R. 3315" },
 { "name": "Basis Data Teori (B) - EDU", "room": "R. 3327" },
 { "name": "Etika Profesi (B) - AWR", "room": "R. 3415" },
 { "name": "Dasar Pemrograman Teori (A) - PM", "room": "R. 3421" }
            ],
            "session5": [
                { "name": "Penulisan Proposal Tugas Akhir (E) - MRT", "room": "R. 3415" }
            ]
        },
        {
            "day": "Rabu",
            "session1": [
                { "name": "Pendidikan Pancasila (C) - LEO", "room": "R. 3215" },
 { "name": "Manajemen Proyek (B) - EDU", "room": "R. 3315" },
 { "name": "Pengantar Kecerdasan Buatan (C) - BYD", "room": "R. 3318 - AB" },
 { "name": "Basis Data Praktek (D) - IW", "room": "Lab. Komputasi Utara" }
            ],
            "session2": [
                { "name": "Logika Komputasional (C) - PA", "room": "R. 3215" },
 { "name": "Aljabar Linier (A) - ZEN", "room": "R. 3315" },
 { "name": "Pengantar Kecerdasan Buatan (A) - AGP", "room": "R. 3318 - AB" },
 { "name": "Pemikiran Desain dan Kreativitas (C) - VDC", "room": "R. 3327" },
 { "name": "Inovasi Solusi Teknologi berbasis AI (A) - DK", "room": "R. 3415" },
 { "name": "Pengembangan Perangkat Lunak Agile (A) - YON", "room": "R. 3421" },
 { "name": "Pemrosesan Data Real-time (A) - SYT", "room": "R. 3422" },
 { "name": "Basis Data Praktek (A) - EDU", "room": "Lab. Komputasi Utara" },
 { "name": "Forensik Digital (A) - WIL", "room": "Lab. Komputasi Selatan" }
            ],
            "session3": [
                { "name": "Pendidikan Pancasila (B) - LEO", "room": "R. 3215" },
 { "name": "Pengantar Teknologi Informasi (C) - YON/DEV", "room": "R. 3315" },
 { "name": "Manajemen Proyek (D) - AWR", "room": "R. 3318 - AB" },
 { "name": "Pengantar Sistem Digital (A) - BYD", "room": "R. 3327" },
 { "name": "Penulisan Proposal Tugas Akhir (B) - YSP", "room": "R. 3415" },
 { "name": "Sosio-Informatika (A) - MRT", "room": "R. 3421" },
 { "name": "Administrasi Basis Data (A) - IW", "room": "Lab. Komputasi Utara" }
            ],
            "session4": [
                { "name": "Bahasa Inggris Khusus (A) - VDC", "room": "R. 3215" },
 { "name": "Metode Numerik (A) - PR", "room": "R. 3327" },
 { "name": "Data Governance (A) - DK", "room": "R. 3421" }
            ],
            "session5": [
                { "name": "Jaringan Komputer Praktek (A) - DEV", "room": "R. 3215" },
 { "name": "Kepemimpinan dan Manajemen Tim dalam Profesi TI (A) - FBP", "room": "R. 3315" },
 { "name": "Jaringan Komputer Praktek (C) - YSP", "room": "R. 3421" }
            ]
        },
        {
            "day": "Kamis",
            "session1": [
                { "name": "Analisis Algoritma (B) - AGP", "room": "R. 3215" },
 { "name": "Aljabar Linier (B) - ZEN", "room": "R. 3315" },
 { "name": "Pengenalan Pola (A) - AJS", "room": "R. 3318 - AB" },
 { "name": "Pengantar Sistem Digital (C) - BYD", "room": "R. 3327" },
 { "name": "Pengantar Teknologi Informasi (A) - YON", "room": "R. 3415" }
            ],
            "session2": [
                { "name": "Analisis Algoritma (C) - AGP", "room": "R. 3215" },
 { "name": "Aljabar Linier (C) - ZEN", "room": "R. 3315" },
 { "name": "Pengantar Kecerdasan Buatan (D) - BYD", "room": "R. 3318 - AB" },
 { "name": "Grafika Komputer (A) - SYT", "room": "R. 3327" },
 { "name": "Keamanan Cloud (A) - WIL", "room": "R. 3421" },
 { "name": "Pemrograman Web Dasar (A) - YH", "room": "R. 3422" },
 { "name": "Struktur Data Praktek (B) - BLS", "room": "Lab. Komputasi Utara" },
 { "name": "Pemrosesan Bahasa Alami (A) - YSP/DEV", "room": "Lab. Jaringan Komputer" }
            ],
            "session3": [
                { "name": "Keamanan Jaringan (A) - WIL", "room": "R. 3318 - AB" },
 { "name": "Pemrograman Aplikasi Web (A) - FBP", "room": "R. 3421" },
 { "name": "Pemrograman Web Dasar (D) - YH", "room": "R. 3422" },
 { "name": "Struktur Data Praktek (C) - YON", "room": "Lab. Komputasi Utara" },
 { "name": "Visualisasi dan Interpretasi Data (A) - DK", "room": "Lab. Komputasi Selatan" },
 { "name": "Pembelajaran Mesin (A) - YSP/DEV", "room": "Lab. Jaringan Komputer" }
            ],
            "session4": [
                { "name": "Basis Data Teori (C) - IW", "room": "R. 3215" },
 { "name": "Pengujian Perangkat Lunak (A) - BLS", "room": "R. 3315" },
 { "name": "Pemikiran Desain dan Kreativitas (D) - VDC", "room": "R. 3327" },
 { "name": "Basis Data Praktek (B) - EDU", "room": "Lab. Komputasi Utara" }
            ],
            "session5": [
                { "name": "Jaringan Komputer Praktek (D) - FBP", "room": "R. 3215" }
            ]
        },
        {
            "day": "Jumat",
            "session1": [
                { "name": "Pendidikan Pancasila (A) - LEO", "room": "R. 3215" },
 { "name": "Penulisan Proposal Tugas Akhir (A) - IW", "room": "R. 3315" },
 { "name": "Pengantar Kecerdasan Buatan (B) - AGP", "room": "R. 3318 - AB" },
 { "name": "Statistika Inferensial (A) - ZEN", "room": "R. 3327" },
 { "name": "Pemikiran Desain dan Kreativitas (F) - VDC", "room": "R. 3415" }
            ],
            "session2": [
                { "name": "Masyarakat Digital (C) - MRT", "room": "R. 3215" },
 { "name": "Kewirausahaan (C) - ZEN", "room": "R. 3315" },
 { "name": "Arsitektur Perangkat Lunak (A) - BLS", "room": "R. 3318 - AB" },
 { "name": "Pengantar Sistem Digital (B) - BYD", "room": "R. 3327" },
 { "name": "Analisis Algoritma (D) - AGP", "room": "R. 3415" },
 { "name": "Pemrograman Web Dasar (C) - YH", "room": "R. 3422" },
 { "name": "Dasar Pemrograman Praktek (A) - PM", "room": "Lab. Komputasi Utara" },
 { "name": "Pemrograman Paralel (A) - PR", "room": "Lab. Informatika Lanjut" }
            ],
            "session3": [
                { "name": "Kewirausahaan (A) - BTS", "room": "R. 3215" },
 { "name": "Statistika Dasar (C) - ERN", "room": "R. 3315" },
 { "name": "Manajemen Proyek (C) - AWR", "room": "R. 3318 - AB" },
 { "name": "Pemikiran Desain dan Kreativitas (B) - LBP", "room": "R. 3327" },
 { "name": "Pemrograman Web Dasar (B) - YH", "room": "R. 3422" },
 { "name": "Basis Data Praktek (C) - IW", "room": "Lab. Komputasi Utara" }
            ],
            "session4": [
                { "name": "Statistika Dasar (B) - ERN", "room": "R. 3315" },
 { "name": "Struktur Data Praktek (A) - EDU", "room": "Lab. Komputasi Utara" },
 { "name": "Desain Interaksi (A) - FBP", "room": "Lab. Jaringan Komputer" }
            ],
            "session5": [
                { "name": "Jaringan Komputer Praktek (B) - DEV", "room": "R. 3215" },
 { "name": "Pemecahan Masalah dan Berpikir Kritis dalam Pengembangan Solusi TI (A) - FBP", "room": "R. 3315" }
            ]
        }
    ];

    // 2. Session Time Configuration
    const sessionMeta = {
        session1: { label: "Sesi 1 (07:00 - 09:30)", start: 7.0, end: 9.5 },
 session2: { label: "Sesi 2 (10:00 - 12:30)", start: 10.0, end: 12.5 },
 session3: { label: "Sesi 3 (13:00 - 15:30)", start: 13.0, end: 15.5 },
 session4: { label: "Sesi 4 (16:00 - 18:30)", start: 16.0, end: 18.5 },
 session5: { label: "Sesi 5 (18:30 - 21:00)", start: 18.5, end: 21.0 }
    };

    const dayMap = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const now = new Date();
    const currentDayName = dayMap[now.getDay()];
    const currentDecimalTime = now.getHours() + now.getMinutes() / 60;

    // Strict normalization
    const cleanStr = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

    // 3. Collect course cards from page
    const courseElements = Array.from(
        document.querySelectorAll(".frontpage-course-list-enrolled .coursebox")
    );
    if (!courseElements.length) return;

    const enrolledParsed = courseElements.map((el) => {
        const rawTitle = el.querySelector(".coursename")?.innerText.trim() || "";
        // Remove semester metadata: e.g. "Pembelajaran Mesin A (Gasal TA 2026-2027)" -> "Pembelajaran Mesin A"
        const cleanedTitle = rawTitle.replace(/\s*\(Gasal.*?\)/i, "").trim();
        return {
            el,
            rawTitle,
            cleanKey: cleanStr(cleanedTitle)
        };
    });

    // 4. Map scheduled items using STRICT matching
    const organized = { Senin: [], Selasa: [], Rabu: [], Kamis: [], Jumat: [] };
    const matchedElements = new Set();

    scheduleData.forEach((dayData) => {
        ["session1", "session2", "session3", "session4", "session5"].forEach((sessKey) => {
            dayData[sessKey].forEach((schedItem) => {
                // Remove lecturer tail e.g. "Pembelajaran Mesin (A) - YSP/DEV" -> "Pembelajaran Mesin (A)"
                const schedBase = schedItem.name.replace(/\s*-\s*[A-Z0-9\/]+$/i, "").trim();
                const schedCleanKey = cleanStr(schedBase);

                // Strict exact match prevents substring conflicts
                const match = enrolledParsed.find((c) => c.cleanKey === schedCleanKey);

                if (match) {
                    matchedElements.add(match.el);
                    organized[dayData.day].push({
                        day: dayData.day,
                        sessionKey: sessKey,
                        sessionInfo: sessionMeta[sessKey],
                        room: schedItem.room,
                        domElement: match.el
                    });
                }
            });
        });
    });

    // 5. Rolling Day Order Calculation (Today on top, Yesterday on bottom)
    const weekdays = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
    let todayIndex = weekdays.indexOf(currentDayName);
    if (todayIndex === -1) todayIndex = 0; // Default to Senin on weekends

    const orderedDays = [];
    for (let i = 0; i < weekdays.length; i++) {
        orderedDays.push(weekdays[(todayIndex + i) % weekdays.length]);
    }

    // 6. Build UI Container & Styles
    const targetParent = document.getElementById("frontpage-course-list");
    if (!targetParent) return;

    const container = document.createElement("div");
    container.id = "organized-schedule-container";
    container.className = "mt-4";

    const style = document.createElement("style");
    style.textContent = `
    .day-section { margin-bottom: 22px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
    .day-header { padding: 12px 18px; font-weight: 700; font-size: 1.15rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; }
    .day-header.is-today { background: #e0f2fe; color: #0369a1; border-color: #bae6fd; border-bottom: 2px solid #38bdf8; }
    .slot-row { padding: 12px 16px; border-bottom: 1px solid #f1f5f9; transition: all 0.2s ease; }
    .slot-row:last-child { border-bottom: none; }
    .slot-active { background: #f0fdf4 !important; border-left: 5px solid #22c55e !important; }
    .slot-upcoming { background: #fffbeb !important; border-left: 5px solid #f59e0b !important; }
    .time-badge { display: inline-block; font-size: 0.8rem; font-weight: 600; padding: 3px 8px; border-radius: 6px; background: #e2e8f0; color: #334155; margin-bottom: 6px; }
    .room-badge { display: inline-block; font-size: 0.8rem; font-weight: 600; padding: 3px 8px; border-radius: 6px; background: #ede9fe; color: #6d28d9; margin-left: 6px; }
    .status-badge { font-size: 0.78rem; font-weight: 700; padding: 3px 8px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; float: right; }
    .status-live { background: #dcfce7; color: #15803d; border: 1px solid #86efac; animation: pulse 1.5s infinite; }
    .status-soon { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
    @keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.6; } 100% { opacity: 1; } }
    `;
    document.head.appendChild(style);

    // 7. Render Days in Rolling Sequence
    orderedDays.forEach((day, offsetIndex) => {
        const list = organized[day];
        if (!list || list.length === 0) return;

        const isToday = day === currentDayName;
        const isTomorrow = offsetIndex === 1;
        const isYesterday = offsetIndex === weekdays.length - 1;

        let dayBadge = "";
        if (isToday) dayBadge = `<span class="badge badge-primary">Hari Ini</span>`;
        else if (isTomorrow) dayBadge = `<span class="badge badge-info">Besok</span>`;
        else if (isYesterday) dayBadge = `<span class="badge badge-secondary">Kemarin</span>`;

        const dayCard = document.createElement("div");
        dayCard.className = "day-section";
        dayCard.innerHTML = `
        <div class="day-header ${isToday ? "is-today" : ""}">
        <span>📅 ${day}</span>
        ${dayBadge}
        </div>
        <div class="day-body"></div>
        `;

        const body = dayCard.querySelector(".day-body");
        list.sort((a, b) => a.sessionKey.localeCompare(b.sessionKey));

        list.forEach((item) => {
            const slotEl = document.createElement("div");
            slotEl.className = "slot-row";

            let statusHtml = "";
            if (isToday) {
                if (currentDecimalTime >= item.sessionInfo.start && currentDecimalTime <= item.sessionInfo.end) {
                    slotEl.classList.add("slot-active");
                    statusHtml = `<span class="status-badge status-live">🔴 Sedang Berlangsung</span>`;
                } else if (currentDecimalTime < item.sessionInfo.start && item.sessionInfo.start - currentDecimalTime <= 2.0) {
                    slotEl.classList.add("slot-upcoming");
                    statusHtml = `<span class="status-badge status-soon">⏳ Segera Dimulai</span>`;
                }
            }

            slotEl.innerHTML = `
            <div style="margin-bottom: 6px;">
            <span class="time-badge">🕒 ${item.sessionInfo.label}</span>
            <span class="room-badge">📍 ${item.room}</span>
            ${statusHtml}
            </div>
            `;

            const cloned = item.domElement.cloneNode(true);
            cloned.style.border = "none";
            cloned.style.margin = "0";
            cloned.style.padding = "0";
            slotEl.appendChild(cloned);

            body.appendChild(slotEl);
        });

        container.appendChild(dayCard);
    });

    // 8. Render Unscheduled/General Courses
    const unscheduled = enrolledParsed.filter((c) => !matchedElements.has(c.el));
    if (unscheduled.length > 0) {
        const miscCard = document.createElement("div");
        miscCard.className = "day-section";
        miscCard.innerHTML = `
        <div class="day-header">
        <span>📚 Resource & Mata Kuliah Mandiri / Lainnya</span>
        </div>
        <div class="day-body p-3"></div>
        `;
        const miscBody = miscCard.querySelector(".day-body");
        unscheduled.forEach((c) => {
            const cloned = c.el.cloneNode(true);
            cloned.style.marginBottom = "10px";
            miscBody.appendChild(cloned);
        });
        container.appendChild(miscCard);
    }

    // 9. Update DOM
    const enrolledWrapper = targetParent.querySelector(".frontpage-course-list-enrolled");
    if (enrolledWrapper) {
        enrolledWrapper.innerHTML = "";
        enrolledWrapper.appendChild(container);
    } else {
        targetParent.appendChild(container);
    }
})();
