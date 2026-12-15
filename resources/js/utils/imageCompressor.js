/**
 * Mengompresi file gambar dari kamera/galeri HP menggunakan HTML5 Canvas
 * sebelum dikirim sebagai Base64 ke server atau disimpan di localStorage.
 * Mendukung watermark timestamp, lokasi GPS, unit, dan peminjam secara permanen.
 */

const HARI_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BRIN_LOGO_SRC = '/images/brin_logo_stamp.png';

let cachedBrinLogo = null;
let brinLogoPromise = null;

/**
 * Muat & cache logo BRIN transparan agar siap langsung digambar di Canvas 2D.
 */
export function preloadStampLogo() {
    if (cachedBrinLogo && cachedBrinLogo.complete && cachedBrinLogo.naturalWidth > 0) {
        return Promise.resolve(cachedBrinLogo);
    }
    if (brinLogoPromise) {
        return brinLogoPromise;
    }
    if (typeof Image === 'undefined') {
        return Promise.resolve(null);
    }
    brinLogoPromise = new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            cachedBrinLogo = img;
            resolve(img);
        };
        img.onerror = () => {
            brinLogoPromise = null;
            resolve(null);
        };
        img.src = BRIN_LOGO_SRC;
    });
    return brinLogoPromise;
}

/**
 * Pecah waktu lokal menjadi bagian-bagian untuk layout timestamp modern:
 * { time: "09:30", dayMonth: "02 Feb", year: "2025", full: "..." }
 */
export function getStampTimeParts(date = new Date()) {
    const hari = HARI_ID[date.getDay()];
    const tgl = String(date.getDate()).padStart(2, '0');
    const bln = BULAN_ID[date.getMonth()];
    const thn = String(date.getFullYear());
    const jam = String(date.getHours()).padStart(2, '0');
    const mnt = String(date.getMinutes()).padStart(2, '0');
    const dtk = String(date.getSeconds()).padStart(2, '0');
    return {
        time: `${jam}:${mnt}`,
        dayMonth: `${tgl} ${bln}`,
        year: thn,
        full: `${hari}, ${tgl} ${bln} ${thn} • ${jam}:${mnt}:${dtk} WIB`,
    };
}

/**
 * Format waktu lokal Indonesia untuk stamp foto (contoh: "Sel, 15 Des 2026 • 14:35:12 WIB")
 */
export function formatStampDateTime(date = new Date()) {
    return getStampTimeParts(date).full;
}

/**
 * Bungkus teks menjadi maksimal `maxLines` baris sesuai lebar maksimum canvas.
 */
function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
    if (!text) return [];
    const words = String(text).trim().split(/\s+/);
    const lines = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
        const test = current ? `${current} ${words[i]}` : words[i];
        if (ctx.measureText(test).width <= maxWidth || !current) {
            current = test;
        } else {
            lines.push(current);
            current = words[i];
            if (lines.length === maxLines - 1) {
                const rest = [current, ...words.slice(i + 1)].join(' ');
                lines.push(fitText(ctx, rest, maxWidth));
                return lines;
            }
        }
    }
    if (current) {
        lines.push(fitText(ctx, current, maxWidth));
    }
    return lines.slice(0, maxLines);
}

/**
 * Potong teks dengan elipsis jika melebihi lebar maksimum pada canvas.
 */
function fitText(ctx, text, maxWidth) {
    if (!text) return '';
    if (ctx.measureText(text).width <= maxWidth) return text;
    let trimmed = text;
    while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
    }
    return `${trimmed}...`;
}

/**
 * Gambar kotak sudut membulat pada Canvas 2D.
 */
function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

/**
 * Membakar stamp watermark permanen gaya Timemark (Logo BRIN, Jam Besar | Tanggal,
 * Lokasi GPS, dan info Unit/Peminjam) di pojok kiri bawah gambar pada Canvas 2D.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {Object} stamp
 * @param {'pinjam'|'kembali'} [stamp.mode='pinjam']
 * @param {string} [stamp.timeText]
 * @param {string} [stamp.dayMonthText]
 * @param {string} [stamp.yearText]
 * @param {string} [stamp.location]
 * @param {string} [stamp.unitLabel]
 * @param {string} [stamp.userName]
 * @param {HTMLImageElement|null} [stamp.logoImg]
 */
export function drawWatermarkOnCanvas(ctx, width, height, stamp = {}) {
    if (!stamp) return;

    const nowParts = getStampTimeParts(new Date());
    const mode = stamp.mode === 'kembali' ? 'kembali' : 'pinjam';
    const badgeText = mode === 'kembali' ? 'PENGEMBALIAN' : 'PEMINJAMAN';
    const badgeColor = mode === 'kembali' ? '#10B981' : '#D84040';

    const timeText = stamp.timeText || nowParts.time;
    const dayMonthText = stamp.dayMonthText || nowParts.dayMonth;
    const yearText = stamp.yearText || nowParts.year;
    const location = stamp.location || 'Lokasi tidak dibagikan';

    const detailParts = [];
    if (stamp.unitLabel) detailParts.push(stamp.unitLabel);
    if (stamp.userName) detailParts.push(stamp.userName);
    const detailLine = detailParts.join(' • ');

    const logoImg = stamp.logoImg || cachedBrinLogo;

    // Skala responsif terhadap ukuran foto (portrait maupun landscape)
    const minDim = Math.min(width, height);
    const padX = Math.max(16, Math.round(width * 0.035));
    const padBottom = Math.max(16, Math.round(height * 0.032));
    const maxTextWidth = Math.round(width * 0.88);

    const timeFontSize = Math.max(34, Math.min(82, Math.round(minDim * 0.095)));
    const dateFontSize = Math.max(14, Math.round(timeFontSize * 0.36));
    const locFontSize = Math.max(13, Math.round(timeFontSize * 0.28));
    const metaFontSize = Math.max(11, Math.round(timeFontSize * 0.22));
    const logoHeight = Math.max(30, Math.round(timeFontSize * 0.68));
    const dividerWidth = Math.max(3, Math.round(timeFontSize * 0.055));
    const dividerGap = Math.max(10, Math.round(timeFontSize * 0.22));

    const sansFont = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

    // Hitung baris alamat lokasi
    ctx.save();
    ctx.font = `500 ${locFontSize}px ${sansFont}`;
    const locLines = wrapTextLines(ctx, location, maxTextWidth, 2);
    const locLineHeight = Math.round(locFontSize * 1.32);

    const metaBlockH = detailLine ? Math.round(metaFontSize * 1.55) : 0;
    const locBlockH = locLines.length * locLineHeight;
    const timeBlockH = Math.round(timeFontSize * 0.92);
    const gapLogoToTime = Math.round(timeFontSize * 0.16);
    const gapTimeToLoc = Math.round(timeFontSize * 0.2);

    const totalContentH =
        logoHeight + gapLogoToTime + timeBlockH + gapTimeToLoc + locBlockH + metaBlockH;

    // Gradien gelap halus di bagian bawah foto agar teks putih selalu kontras & terbaca jelas
    const gradTop = Math.max(0, height - (totalContentH + padBottom + Math.round(timeFontSize * 1.4)));
    const grad = ctx.createLinearGradient(0, gradTop, 0, height);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, gradTop, width, height - gradTop);

    // Shadow halus untuk seluruh elemen stamp
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = Math.max(4, Math.round(timeFontSize * 0.1));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    let cursorY = height - padBottom - totalContentH;

    // 1. Logo BRIN di atas jam (+ badge mode kecil di sampingnya)
    let logoRightX = padX;
    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
        const logoWidth = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoHeight);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(logoImg, padX, cursorY, logoWidth, logoHeight);
        logoRightX = padX + logoWidth + Math.round(dividerGap * 0.85);
    } else {
        ctx.font = `800 ${Math.round(logoHeight * 0.72)}px ${sansFont}`;
        ctx.fillStyle = '#FFFFFF';
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillText('BRIN', padX, cursorY + Math.round(logoHeight * 0.14));
        logoRightX = padX + Math.round(ctx.measureText('BRIN').width) + dividerGap;
    }

    // Badge status kecil (PEMINJAMAN / PENGEMBALIAN) sejajar dengan logo BRIN
    const pillFontSize = Math.max(9, Math.round(metaFontSize * 0.85));
    const pillHeight = Math.round(pillFontSize * 1.8);
    ctx.font = `800 ${pillFontSize}px ${sansFont}`;
    const pillWidth = Math.round(ctx.measureText(badgeText).width + pillFontSize * 1.4);
    const pillY = cursorY + Math.round((logoHeight - pillHeight) / 2);

    ctx.save();
    ctx.shadowBlur = 2;
    ctx.fillStyle = badgeColor;
    drawRoundedRect(ctx, logoRightX, pillY, pillWidth, pillHeight, Math.round(pillHeight * 0.3));
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(badgeText, logoRightX + Math.round(pillFontSize * 0.7), pillY + pillHeight / 2);
    ctx.restore();

    cursorY += logoHeight + gapLogoToTime;

    // 2. Jam Besar | Garis Vertikal Kuning | Tanggal (2 baris: "15 Des" & "2026")
    ctx.font = `600 ${timeFontSize}px ${sansFont}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(timeText, padX, cursorY - Math.round(timeFontSize * 0.06));
    const timeWidth = ctx.measureText(timeText).width;

    // Garis vertikal kuning emas (#EAB308)
    const barX = Math.round(padX + timeWidth + dividerGap);
    const barTop = cursorY + Math.round(timeBlockH * 0.06);
    const barH = Math.round(timeBlockH * 0.84);
    ctx.fillStyle = '#EAB308';
    drawRoundedRect(ctx, barX, barTop, dividerWidth, barH, Math.max(1, Math.round(dividerWidth / 2)));
    ctx.fill();

    // Tanggal 2 baris di kanan garis vertikal
    const dateX = barX + dividerWidth + dividerGap;
    ctx.font = `600 ${dateFontSize}px ${sansFont}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    ctx.fillText(dayMonthText, dateX, barTop - Math.round(dateFontSize * 0.05));
    ctx.fillText(yearText, dateX, barTop + Math.round(barH * 0.52));

    cursorY += timeBlockH + gapTimeToLoc;

    // 3. Alamat / Lokasi GPS
    ctx.font = `500 ${locFontSize}px ${sansFont}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.textBaseline = 'top';
    locLines.forEach((line) => {
        ctx.fillText(line, padX, cursorY);
        cursorY += locLineHeight;
    });

    // 4. Info Unit & Peminjam (ringkas & rapi di bawah alamat)
    if (detailLine) {
        ctx.font = `500 ${metaFontSize}px ${sansFont}`;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.fillText(fitText(ctx, detailLine, maxTextWidth), padX, cursorY + Math.round(metaFontSize * 0.2));
    }

    ctx.restore();
}

/**
 * Mengambil frame dari elemen <video> atau <img>, mengubah ukuran,
 * membakar watermark permanen, dan menghasilkan Base64 JPEG terkompresi.
 */
export function captureMediaWithWatermark(
    mediaEl,
    stampInfo = null,
    { maxDimension = 1280, quality = 0.82 } = {}
) {
    const rawW = mediaEl.videoWidth || mediaEl.naturalWidth || mediaEl.width || 1280;
    const rawH = mediaEl.videoHeight || mediaEl.naturalHeight || mediaEl.height || 720;

    let width = rawW;
    let height = rawH;
    if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
        } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
        }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Browser tidak mendukung Canvas 2D.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(mediaEl, 0, 0, canvas.width, canvas.height);

    if (stampInfo) {
        drawWatermarkOnCanvas(ctx, canvas.width, canvas.height, stampInfo);
    }

    return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Mengompresi file gambar dari input[type="file"] dengan opsi watermark opsional.
 *
 * @param {File} file - Objek File dari input[type="file"]
 * @param {Object} options - Opsi kompresi & watermark
 * @param {number} [options.maxDimension=1280] - Ukuran piksel maksimum sisi terpanjang
 * @param {number} [options.quality=0.8] - Kualitas JPEG (0.1 - 1.0)
 * @param {Object|null} [options.stampInfo=null] - Informasi watermark jika ingin dibakar ke foto
 * @returns {Promise<string>} Data URI Base64 (data:image/jpeg;base64,...)
 */
export function compressImageFile(file, { maxDimension = 1280, quality = 0.8, stampInfo = null } = {}) {
    return new Promise((resolve, reject) => {
        if (!file) {
            reject(new Error('File gambar tidak ditemukan.'));
            return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = (event) => {
            const rawDataUrl = event.target?.result;
            if (typeof rawDataUrl !== 'string') {
                reject(new Error('Format data gambar tidak valid.'));
                return;
            }

            const img = new Image();
            img.onerror = () => {
                resolve(rawDataUrl);
            };
            img.onload = () => {
                try {
                    const compressedDataUrl = captureMediaWithWatermark(img, stampInfo, {
                        maxDimension,
                        quality,
                    });
                    // Jika pakai watermark, selalu gunakan hasil canvas agar watermark tercetak permanen
                    if (stampInfo) {
                        resolve(compressedDataUrl);
                    } else if (compressedDataUrl && (compressedDataUrl.length < rawDataUrl.length || file.size > 1024 * 1024)) {
                        resolve(compressedDataUrl);
                    } else {
                        resolve(rawDataUrl);
                    }
                } catch {
                    resolve(rawDataUrl);
                }
            };
            img.src = rawDataUrl;
        };

        reader.readAsDataURL(file);
    });
}
