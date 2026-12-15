import React, { useEffect, useRef, useState } from 'react';
import {
    Camera,
    Check,
    MapPin,
    RefreshCw,
    RotateCcw,
    SwitchCamera,
    Upload,
    X,
} from 'lucide-react';
import {
    captureMediaWithWatermark,
    compressImageFile,
    getStampTimeParts,
    preloadStampLogo,
} from '@/utils/imageCompressor';

/**
 * Modal Kamera Live dengan Watermark Waktu Real-Time, Lokasi GPS, Unit, dan Peminjam.
 * Meminta izin kamera & lokasi saat dibuka, dengan fallback aman ke kamera bawaan perangkat.
 */
export default function CameraStampModal({
    isOpen,
    onClose,
    onCapture,
    mode = 'pinjam', // 'pinjam' | 'kembali'
    unitLabel = '',
    userName = '',
}) {
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const fallbackInputRef = useRef(null);
    const isOpenRef = useRef(false);

    const [facingMode, setFacingMode] = useState('environment');
    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState(null);
    const [isSwitching, setIsSwitching] = useState(false);

    const [timeParts, setTimeParts] = useState(() => getStampTimeParts(new Date()));
    const [locationText, setLocationText] = useState('Mencari lokasi GPS...');
    const [locationStatus, setLocationStatus] = useState('loading'); // loading | ready | denied
    const logoImgRef = useRef(null);

    const [previewDataUrl, setPreviewDataUrl] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCameraReady(false);
    };

    const fetchLocation = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setLocationText('GPS tidak didukung perangkat');
            setLocationStatus('denied');
            return;
        }

        setLocationStatus('loading');
        setLocationText('Mencari lokasi GPS...');

        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const lat = pos.coords.latitude.toFixed(5);
                const lng = pos.coords.longitude.toFixed(5);
                const coordStr = `${lat}, ${lng}`;
                setLocationText(coordStr);
                setLocationStatus('ready');

                // Coba ambil nama area singkat lewat OpenStreetMap (timeout cepat 2.5 detik)
                try {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 2500);
                    const res = await fetch(
                        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&accept-language=id`,
                        { signal: controller.signal }
                    );
                    clearTimeout(timer);
                    if (res.ok) {
                        const data = await res.json();
                        const addr = data?.address || {};
                        const parts = [
                            addr.road || addr.building || addr.amenity || addr.suburb || addr.village,
                            addr.city || addr.town || addr.county || addr.state_district,
                        ].filter(Boolean);
                        if (parts.length > 0) {
                            setLocationText(`${coordStr} (${parts.slice(0, 2).join(', ')})`);
                        }
                    }
                } catch {
                    // Tetap pakai koordinat GPS saja jika reverse-geocode lambat/offline
                }
            },
            () => {
                setLocationText('Lokasi tidak dibagikan');
                setLocationStatus('denied');
            },
            {
                enableHighAccuracy: true,
                timeout: 8000,
                maximumAge: 30000,
            }
        );
    };

    const startCamera = async (targetFacing = facingMode) => {
        stopCamera();
        setCameraError(null);

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setCameraError('Browser tidak mendukung kamera live. Gunakan tombol Kamera Perangkat di bawah.');
            return;
        }

        try {
            let stream;
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: targetFacing },
                        width: { ideal: 1280 },
                        height: { ideal: 960 },
                    },
                    audio: false,
                });
            } catch {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: false,
                });
            }

            if (!isOpenRef.current) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }

            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play();
                if (!isOpenRef.current) {
                    stopCamera();
                    return;
                }
                setCameraReady(true);
            }
        } catch (err) {
            if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
                setCameraError('Izin kamera ditolak. Izinkan akses kamera di browser atau gunakan Kamera Perangkat.');
            } else {
                setCameraError('Kamera tidak dapat diakses. Gunakan tombol Kamera Perangkat di bawah.');
            }
        }
    };

    // Update jam real-time setiap detik selama modal terbuka
    useEffect(() => {
        if (!isOpen) return;
        setTimeParts(getStampTimeParts(new Date()));
        const interval = setInterval(() => {
            setTimeParts(getStampTimeParts(new Date()));
        }, 1000);
        return () => clearInterval(interval);
    }, [isOpen]);

    // Buka kamera, preload logo BRIN & ambil lokasi saat modal dibuka; bersihkan saat ditutup
    useEffect(() => {
        isOpenRef.current = isOpen;
        if (!isOpen) {
            stopCamera();
            setPreviewDataUrl(null);
            setCameraError(null);
            return;
        }

        setPreviewDataUrl(null);
        preloadStampLogo().then((img) => {
            logoImgRef.current = img;
        });
        fetchLocation();
        startCamera(facingMode);

        return () => {
            isOpenRef.current = false;
            stopCamera();
        };
    }, [isOpen]);

    const handleSwitchCamera = async () => {
        if (isSwitching || previewDataUrl) return;
        setIsSwitching(true);
        const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
        setFacingMode(nextFacing);
        await startCamera(nextFacing);
        setIsSwitching(false);
    };

    const buildStampInfo = (logoImg = logoImgRef.current) => {
        const parts = getStampTimeParts(new Date());
        return {
            mode,
            timeText: parts.time,
            dayMonthText: parts.dayMonth,
            yearText: parts.year,
            location: locationStatus === 'loading' ? 'Mencari GPS...' : locationText,
            unitLabel,
            userName,
            logoImg,
        };
    };

    const handleSnapPhoto = async () => {
        if (
            !videoRef.current ||
            !cameraReady ||
            isProcessing ||
            videoRef.current.videoWidth === 0 ||
            videoRef.current.videoHeight === 0
        ) {
            return;
        }
        setIsProcessing(true);
        try {
            const logoImg = logoImgRef.current || (await preloadStampLogo());
            logoImgRef.current = logoImg;
            const stamped = captureMediaWithWatermark(videoRef.current, buildStampInfo(logoImg), {
                maxDimension: 1280,
                quality: 0.82,
            });
            setPreviewDataUrl(stamped);
            stopCamera();
        } catch {
            setCameraError('Gagal mengambil gambar dari kamera. Silakan coba lagi.');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleFallbackFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsProcessing(true);
        try {
            const logoImg = logoImgRef.current || (await preloadStampLogo());
            logoImgRef.current = logoImg;
            const stamped = await compressImageFile(file, {
                maxDimension: 1280,
                quality: 0.82,
                stampInfo: buildStampInfo(logoImg),
            });
            setPreviewDataUrl(stamped);
            stopCamera();
        } catch {
            setCameraError('Gagal memproses foto. Silakan ulangi.');
        } finally {
            setIsProcessing(false);
            e.target.value = '';
        }
    };

    const handleRetake = () => {
        setPreviewDataUrl(null);
        startCamera(facingMode);
    };

    const handleConfirm = () => {
        if (!previewDataUrl) return;
        onCapture?.(previewDataUrl);
        stopCamera();
        onClose?.();
    };

    const handleClose = () => {
        stopCamera();
        onClose?.();
    };

    if (!isOpen) return null;

    const isReturn = mode === 'kembali';
    const badgeColor = isReturn ? 'bg-emerald-600' : 'bg-[#D84040]';
    const titleLabel = isReturn ? 'Foto Bukti Pengembalian' : 'Foto Bukti Peminjaman';

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[10050] h-[100dvh] bg-black flex flex-col select-none"
        >
            <input
                ref={fallbackInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFallbackFileChange}
                className="hidden"
            />

            {/* Top Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-black/80 border-b border-white/10 text-white shrink-0">
                <div className="min-w-0">
                    <p className="text-sm font-extrabold truncate">{titleLabel}</p>
                    {unitLabel && (
                        <p className="text-[11px] text-white/60 font-medium truncate">{unitLabel}</p>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {!previewDataUrl && (
                        <button
                            type="button"
                            onClick={handleSwitchCamera}
                            disabled={isSwitching || !cameraReady}
                            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer"
                            title="Ganti Kamera Depan/Belakang"
                        >
                            <SwitchCamera size={18} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleClose}
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                        title="Tutup Kamera"
                    >
                        <X size={18} />
                    </button>
                </div>
            </div>

            {/* Main Viewfinder / Preview */}
            <div className="relative flex-1 bg-black overflow-hidden flex items-center justify-center">
                {previewDataUrl ? (
                    <img
                        src={previewDataUrl}
                        alt="Preview Foto Ber-Watermark"
                        className="max-w-full max-h-full object-contain"
                    />
                ) : (
                    <>
                        <video
                            ref={videoRef}
                            playsInline
                            autoPlay
                            muted
                            className={`w-full h-full object-cover ${cameraReady ? 'block' : 'hidden'}`}
                        />

                        {!cameraReady && !cameraError && (
                            <div className="flex flex-col items-center text-white/80 gap-2 px-6 text-center">
                                <RefreshCw size={28} className="animate-spin text-[#D84040]" />
                                <p className="text-xs font-bold">Meminta akses kamera...</p>
                            </div>
                        )}

                        {cameraError && (
                            <div className="flex flex-col items-center text-center px-6 max-w-sm">
                                <div className="w-14 h-14 rounded-2xl bg-white/10 text-amber-400 flex items-center justify-center mb-3">
                                    <Camera size={26} />
                                </div>
                                <p className="text-white font-bold text-sm mb-1.5">Kamera Live Tidak Tersedia</p>
                                <p className="text-white/70 text-xs leading-relaxed mb-4">{cameraError}</p>
                                <div className="flex flex-wrap items-center justify-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => startCamera(facingMode)}
                                        className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                                    >
                                        Coba Lagi
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fallbackInputRef.current?.click()}
                                        className="px-4 py-2 rounded-xl bg-[#D84040] hover:bg-[#8E1616] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Upload size={14} />
                                        Kamera Perangkat
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Live Stamp Preview Overlay on Viewfinder (Timemark-style + BRIN Logo) */}
                        {cameraReady && (
                            <div className="absolute inset-x-0 bottom-0 pt-14 pb-4 px-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none">
                                <div className="max-w-md space-y-1.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                                    {/* Row 1: Logo BRIN + Status Pill */}
                                    <div className="flex items-center gap-2.5">
                                        <img
                                            src="/images/brin_logo_stamp.png"
                                            alt="BRIN"
                                            className="h-8 w-auto object-contain"
                                        />
                                        <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold tracking-wider uppercase text-white ${badgeColor}`}>
                                            {isReturn ? 'PENGEMBALIAN' : 'PEMINJAMAN'}
                                        </span>
                                    </div>

                                    {/* Row 2: Jam Besar | Garis Kuning | Tanggal 2 Baris */}
                                    <div className="flex items-center gap-3 text-white">
                                        <span className="text-[42px] leading-none font-semibold tracking-tight tabular-nums">
                                            {timeParts.time}
                                        </span>
                                        <div className="w-[3px] h-9 rounded-full bg-amber-400 shrink-0" />
                                        <div className="flex flex-col justify-center leading-tight text-[15px] font-semibold">
                                            <span>{timeParts.dayMonth}</span>
                                            <span>{timeParts.year}</span>
                                        </div>
                                    </div>

                                    {/* Row 3: Alamat / Koordinat GPS */}
                                    <p className="text-[12px] text-white/95 font-medium leading-snug line-clamp-2">
                                        {locationText}
                                    </p>

                                    {/* Row 4: Info Unit & Peminjam */}
                                    {(unitLabel || userName) && (
                                        <p className="text-[10.5px] text-slate-200/85 font-medium truncate">
                                            {[unitLabel, userName].filter(Boolean).join(' • ')}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Bottom Controls */}
            <div
                style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))' }}
                className="px-5 pt-4 bg-black/90 border-t border-white/10 shrink-0"
            >
                {previewDataUrl ? (
                    <div className="flex items-center justify-center gap-3 max-w-md mx-auto">
                        <button
                            type="button"
                            onClick={handleRetake}
                            className="flex-1 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                            <RotateCcw size={15} />
                            Foto Ulang
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirm}
                            className={`flex-1 py-3 rounded-xl ${badgeColor} hover:opacity-95 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer`}
                        >
                            <Check size={16} />
                            Gunakan Foto
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center justify-between max-w-md mx-auto">
                        <button
                            type="button"
                            onClick={() => fallbackInputRef.current?.click()}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                            title="Gunakan aplikasi kamera bawaan HP"
                        >
                            <Upload size={14} />
                            <span>Kamera HP</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleSnapPhoto}
                            disabled={!cameraReady || isProcessing}
                            className="w-16 h-16 rounded-full border-4 border-white/90 p-1 disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
                            title="Ambil Foto"
                        >
                            <div className={`w-full h-full rounded-full ${badgeColor} flex items-center justify-center`}>
                                <Camera size={22} className="text-white" />
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={fetchLocation}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                            title="Perbarui lokasi GPS"
                        >
                            <MapPin size={14} className={locationStatus === 'ready' ? 'text-emerald-400' : 'text-amber-300'} />
                            <span>GPS</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
