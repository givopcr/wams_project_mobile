import React, { useState, useRef, useEffect } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import UserMobileLayout from '@/Layouts/UserMobileLayout';
import {
    Zap,
    ZapOff,
    SwitchCamera,
    Camera,
    RefreshCw,
    X,
    CheckCircle2,
    AlertCircle,
    ShieldAlert,
    Image as ImageIcon,
    Keyboard,
    Boxes,
    Wrench,
    ChevronRight,
    ArrowRight,
    Layers
} from 'lucide-react';
import axios from 'axios';
import jsQR from 'jsqr';
import { compressImageFile } from '@/utils/imageCompressor';
import CustomSelect from '@/components/CustomSelect';

export default function MobileScanner({
    categories = [],
    recentUnits = [],
    initialCode = '',
    targetName = '',
}) {
    const [scanMode, setScanMode] = useState('all'); // 'all' | 'category' | 'unit'
    const [scanInput, setScanInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [scannedUnit, setScannedUnit] = useState(null);
    const [scannedCategory, setScannedCategory] = useState(null);
    const [scanError, setScanError] = useState(null);
    const [cameraActive, setCameraActive] = useState(false);
    const [facingMode, setFacingMode] = useState('environment');
    const [torchOn, setTorchOn] = useState(false);
    const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
    const [showManualSheet, setShowManualSheet] = useState(false);
    const [borrowDurationPreset, setBorrowDurationPreset] = useState(120);
    const [customDurationValue, setCustomDurationValue] = useState('');
    const [customDurationUnit, setCustomDurationUnit] = useState('jam'); // 'jam' | 'hari'
    const [sheetError, setSheetError] = useState(null);

    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const canvasRef = useRef(null);
    const isScanningRef = useRef(true);
    const fileInputRef = useRef(null);
    const borrowPhotoInputRef = useRef(null);
    const returnPhotoInputRef = useRef(null);

    const calculateDeadline = (minutes) => {
        const d = new Date(Date.now() + minutes * 60 * 1000);
        return d.toISOString().slice(0, 16);
    };

    const {
        data: borrowData,
        setData: setBorrowData,
        post: postBorrow,
        processing: borrowProcessing,
        errors: borrowErrors,
        reset: resetBorrow,
    } = useForm({
        barang_id: '',
        barang_unit_id: '',
        keperluan: '',
        batas_kembali: calculateDeadline(120),
        foto_pinjam: '',
    });

    const {
        data: returnData,
        setData: setReturnData,
        post: postReturn,
        processing: returnProcessing,
        errors: returnErrors,
        reset: resetReturn,
    } = useForm({
        kondisi_kembali: 'baik',
        catatan: '',
        foto_kondisi: '',
    });

    const handleBorrowPhotoChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setSheetError(null);
        try {
            const compressed = await compressImageFile(file);
            setBorrowData('foto_pinjam', compressed);
        } catch {
            setSheetError('Gagal memproses foto barang. Silakan coba lagi.');
        }
    };

    const handleReturnPhotoChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setSheetError(null);
        try {
            const compressed = await compressImageFile(file);
            setReturnData('foto_kondisi', compressed);
        } catch {
            setSheetError('Gagal memproses foto kondisi barang. Silakan coba lagi.');
        }
    };

    const handleDurationPresetChange = (minutes) => {
        setBorrowDurationPreset(minutes);
        setCustomDurationValue('');
        setBorrowData('batas_kembali', calculateDeadline(minutes));
    };

    const handleCustomDurationChange = (valStr, unitStr) => {
        setCustomDurationValue(valStr);
        setCustomDurationUnit(unitStr);
        const num = parseFloat(valStr);
        if (num && num > 0) {
            setBorrowDurationPreset('custom');
            const mins = Math.round(num * (unitStr === 'hari' ? 1440 : 60));
            setBorrowData('batas_kembali', calculateDeadline(mins));
        }
    };

    const handleSelectBarangFromCategory = (barangItem) => {
        if (barangItem.is_habis_pakai) {
            router.visit(`/user/katalog?kategori_id=${scannedCategory.id}&mode=category_list`);
            return;
        }
        const availUnits = barangItem.available_units || [];
        if (availUnits.length === 0) {
            router.visit(`/user/barang/${barangItem.id}`);
            return;
        }
        const firstUnit = availUnits[0];
        setScannedCategory(null);
        setScannedUnit({
            id: firstUnit.id,
            kode_unit: firstUnit.kode_unit,
            nomor_seri: firstUnit.nomor_seri,
            kondisi: firstUnit.kondisi,
            status: 'tersedia',
            is_borrowed_by_me: false,
            active_logbook_id: null,
            available_units: availUnits,
            barang: {
                id: barangItem.id,
                nama_barang: barangItem.nama_barang,
                kode_barang: barangItem.kode_barang,
                kategori: barangItem.kategori || scannedCategory?.nama_kategori,
                perlu_persetujuan: Boolean(barangItem.perlu_persetujuan),
                is_habis_pakai: Boolean(barangItem.is_habis_pakai),
                gambar_url: barangItem.gambar_url,
            },
        });
        setSheetError(null);
        setBorrowDurationPreset(120);
        setCustomDurationValue('');
        setCustomDurationUnit('jam');
        setBorrowData({
            barang_id: barangItem.id,
            barang_unit_id: firstUnit.id,
            keperluan: '',
            batas_kembali: calculateDeadline(120),
            foto_pinjam: '',
        });
        resetReturn();
    };

    const playBeep = () => {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
        } catch {
            // Ignore audio context restriction
        }
    };

    const startCamera = async (targetFacing = facingMode) => {
        setScanError(null);
        setIsSwitchingCamera(true);
        setTorchOn(false);

        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setScanError('Browser tidak mendukung akses kamera langsung. Gunakan Input Manual / Galeri.');
            setCameraActive(false);
            setIsSwitchingCamera(false);
            return;
        }

        let stream = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: targetFacing },
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                },
                audio: false,
            });
        } catch {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: false,
                });
            } catch {
                setCameraActive(false);
                setIsSwitchingCamera(false);
                setScanError('Izin kamera ditolak atau tidak tersedia.');
                return;
            }
        }

        if (stream && videoRef.current) {
            streamRef.current = stream;
            videoRef.current.srcObject = stream;
            videoRef.current.setAttribute('playsinline', 'true');
            try {
                await videoRef.current.play();
                setCameraActive(true);
                isScanningRef.current = true;
            } catch {
                setCameraActive(true);
            }
        }

        setIsSwitchingCamera(false);
    };

    const stopCamera = () => {
        isScanningRef.current = false;
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCameraActive(false);
        setTorchOn(false);
    };

    const toggleCameraFacingMode = async () => {
        const nextMode = facingMode === 'environment' ? 'user' : 'environment';
        setFacingMode(nextMode);
        await startCamera(nextMode);
    };

    const toggleTorch = async () => {
        if (!streamRef.current) return;
        const track = streamRef.current.getVideoTracks()[0];
        if (!track) return;
        try {
            const nextTorch = !torchOn;
            await track.applyConstraints({
                advanced: [{ torch: nextTorch }],
            });
            setTorchOn(nextTorch);
        } catch {
            // Device/browser does not support hardware torch
            setTorchOn((prev) => !prev);
        }
    };

    useEffect(() => {
        let codeToRun = initialCode;
        if (!codeToRun && typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            codeToRun = params.get('code') || '';
        }
        if (codeToRun) {
            setScanInput(codeToRun);
            handleLookup(codeToRun);
        } else {
            startCamera('environment');
        }
        return () => stopCamera();
    }, [initialCode]);

    useEffect(() => {
        if (!cameraActive) return;

        let animationFrameId = null;
        const canvas = canvasRef.current || document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const scan = () => {
            if (!isScanningRef.current) return;
            const video = videoRef.current;
            if (video && video.readyState === video.HAVE_ENOUGH_DATA && !loading && !scannedUnit && !scannedCategory) {
                canvas.height = video.videoHeight;
                canvas.width = video.videoWidth;
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

                try {
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const code = jsQR(imageData.data, imageData.width, imageData.height, {
                        inversionAttempts: 'dontInvert',
                    });

                    if (code && code.data) {
                        const raw = code.data.trim();
                        if (raw) {
                            isScanningRef.current = false;
                            playBeep();
                            if (navigator.vibrate) navigator.vibrate(120);
                            handleLookup(raw);
                            return;
                        }
                    }
                } catch {
                    // Ignore frame error
                }
            }

            if (isScanningRef.current) {
                animationFrameId = requestAnimationFrame(scan);
            }
        };

        animationFrameId = requestAnimationFrame(scan);
        return () => {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
        };
    }, [cameraActive, loading, scannedUnit, scannedCategory]);

    const handleImageUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                canvas.width = img.width;
                canvas.height = img.height;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(imageData.data, imageData.width, imageData.height, {
                    inversionAttempts: 'attemptBoth',
                });

                if (code && code.data) {
                    playBeep();
                    if (navigator.vibrate) navigator.vibrate(100);
                    setShowManualSheet(false);
                    handleLookup(code.data);
                } else {
                    setScanError('QR Code tidak ditemukan pada gambar yang dipilih.');
                }
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const handleLookup = async (codeToLookup) => {
        let code = (codeToLookup || scanInput).trim();
        if (!code) {
            setScanError('Masukkan kode QR kategori atau kode unit.');
            return;
        }

        setLoading(true);
        setScanError(null);
        setScannedUnit(null);
        setScannedCategory(null);

        try {
            // Gunakan query param code agar kode unit dengan spasi/garis miring tidak terpotong oleh routing
            const res = await axios.get('/user/lookup-unit', {
                params: { code: code }
            });

            if (res.data.success) {
                // Tipe 1: QR Kategori (Rak Workshop)
                if (res.data.type === 'kategori') {
                    stopCamera();
                    setScannedCategory(res.data.data);
                    setShowManualSheet(false);
                    return;
                }

                // Tipe 2: QR Unit Fisik (Peralatan)
                const u = res.data.data;
                setScannedUnit(u);
                setShowManualSheet(false);
                setSheetError(null);
                setBorrowDurationPreset(120);
                setCustomDurationValue('');
                setCustomDurationUnit('jam');
                setBorrowData({
                    barang_id: u.barang.id,
                    barang_unit_id: u.id,
                    keperluan: '',
                    batas_kembali: calculateDeadline(120),
                    foto_pinjam: '',
                });
                resetReturn();
                stopCamera();
            }
        } catch (err) {
            setScanError(
                err.response?.data?.message ||
                    `QR Code "${code}" tidak dikenali di sistem WAMS.`
            );
            isScanningRef.current = true;
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmBorrow = (e) => {
        e.preventDefault();
        setSheetError(null);
        if (borrowDurationPreset === 'custom' && (!customDurationValue || parseFloat(customDurationValue) <= 0)) {
            setSheetError('Masukkan jumlah durasi peminjaman terlebih dahulu.');
            return;
        }
        if (!borrowData.foto_pinjam) {
            setSheetError('Foto kondisi barang sebelum dipinjam wajib diambil/diunggah.');
            return;
        }
        postBorrow('/user/pinjam', {
            onSuccess: () => {
                setScannedUnit(null);
                resetBorrow();
            },
            onError: (errs) => {
                const firstErr = Object.values(errs || {})[0];
                if (firstErr) setSheetError(firstErr);
            },
        });
    };

    const handleConfirmReturn = (e) => {
        e.preventDefault();
        setSheetError(null);
        if (!scannedUnit?.active_logbook_id) return;
        if (!returnData.foto_kondisi) {
            setSheetError('Foto kondisi barang saat dikembalikan wajib diambil/diunggah.');
            return;
        }

        postReturn(`/user/kembali/${scannedUnit.active_logbook_id}`, {
            onSuccess: () => {
                setScannedUnit(null);
                resetReturn();
            },
            onError: (errs) => {
                const firstErr = Object.values(errs || {})[0];
                if (firstErr) setSheetError(firstErr);
            },
        });
    };

    const handleScanAgain = () => {
        setScannedUnit(null);
        setScannedCategory(null);
        setScanError(null);
        setSheetError(null);
        setScanInput('');
        startCamera(facingMode);
    };

    return (
        <UserMobileLayout
            title="Scan QR Code"
            centerTitle={true}
            darkAppBar={true}
            noPadding={true}
            rightAction={
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={toggleTorch}
                        className="w-9 h-9 rounded-full hover:bg-white/10 text-white flex items-center justify-center transition-colors cursor-pointer"
                        title="Flash / Senter"
                    >
                        {torchOn ? (
                            <Zap size={20} className="text-amber-400 fill-amber-400" />
                        ) : (
                            <ZapOff size={20} className="text-white" />
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={toggleCameraFacingMode}
                        disabled={isSwitchingCamera}
                        className="w-9 h-9 rounded-full hover:bg-white/10 text-white flex items-center justify-center transition-colors cursor-pointer"
                        title="Ganti Kamera"
                    >
                        <SwitchCamera size={20} />
                    </button>
                </div>
            }
        >
            <Head title="Scan QR Code - WAMS" />

            {/* Keyframes for red laser animation matching scan_screen.dart */}
            <style>{`
                @keyframes wamsLaserScan {
                    0% { top: 14px; }
                    50% { top: calc(100% - 16px); }
                    100% { top: 14px; }
                }
            `}</style>

            <div className="relative w-full h-[calc(100vh-122px)] min-h-[520px] bg-black overflow-hidden flex flex-col items-center justify-center select-none">
                <canvas ref={canvasRef} className="hidden" />
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                />

                {/* Live Camera Feed */}
                <video
                    ref={videoRef}
                    className={`absolute inset-0 w-full h-full object-cover ${
                        cameraActive ? 'block' : 'hidden'
                    } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                    playsInline
                    autoPlay
                    muted
                />

                {/* Fallback when camera is off */}
                {!cameraActive && !scannedUnit && !scannedCategory && (
                    <div className="relative z-20 flex flex-col items-center text-center px-6">
                        <div className="w-16 h-16 rounded-2xl bg-white/10 text-white flex items-center justify-center mb-3">
                            <Camera size={30} />
                        </div>
                        <p className="text-white font-bold text-sm">Kamera Belum Aktif</p>
                        <p className="text-white/60 text-xs mt-1 mb-4 max-w-[260px]">
                            Aktifkan kamera untuk memindai QR Kategori (Rak Workshop) atau QR Unit Fisik Peralatan
                        </p>
                        <button
                            type="button"
                            onClick={() => startCamera(facingMode)}
                            className="px-5 py-2.5 bg-[#D84040] hover:bg-[#8E1616] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                        >
                            Aktifkan Kamera
                        </button>
                    </div>
                )}

                {/* Center Scan Area with 4 Red Corner Borders & Animated Laser */}
                {cameraActive && (
                    <div className="relative z-10 flex flex-col items-center">
                        <div
                            className="w-[260px] h-[260px] rounded-[24px] relative"
                            style={{
                                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
                            }}
                        >
                            {/* 4 Red Corner Brackets */}
                            <div className="absolute top-0 left-0 w-[40px] h-[40px] border-t-[4px] border-l-[4px] border-[#D84040] rounded-tl-[24px]" />
                            <div className="absolute top-0 right-0 w-[40px] h-[40px] border-t-[4px] border-r-[4px] border-[#D84040] rounded-tr-[24px]" />
                            <div className="absolute bottom-0 left-0 w-[40px] h-[40px] border-b-[4px] border-l-[4px] border-[#D84040] rounded-bl-[24px]" />
                            <div className="absolute bottom-0 right-0 w-[40px] h-[40px] border-b-[4px] border-r-[4px] border-[#D84040] rounded-br-[24px]" />

                            {/* Animated Red Laser Line */}
                            <div
                                className="absolute left-[16px] right-[16px] h-[2px] bg-[#D84040]"
                                style={{
                                    boxShadow: '0 0 8px 2px rgba(216, 64, 64, 0.55)',
                                    animation: 'wamsLaserScan 2s ease-in-out infinite',
                                }}
                            />
                        </div>

                        {/* Instruction Pill */}
                        <div className="mt-[28px] px-[18px] py-[9px] bg-black/70 backdrop-blur-md border border-white/10 rounded-full text-white text-[12.5px] font-semibold text-center max-w-[320px]">
                            Arahkan kamera ke QR Code
                        </div>
                    </div>
                )}

                {/* Bottom Action: Upload QR Photo from File / Gallery */}
                <div className="absolute bottom-6 inset-x-5 z-20 flex items-center justify-center">
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-5 py-2.5 bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 rounded-full text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                        <ImageIcon size={15} />
                        <span>Galeri QR</span>
                    </button>
                </div>

                {/* Error Toast inside Scanner */}
                {scanError && !showManualSheet && (
                    <div className="absolute top-16 left-5 right-5 z-30 p-3.5 bg-[#DC2626] text-white rounded-[12px] shadow-lg flex items-center justify-between gap-2 text-xs font-semibold">
                        <div className="flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{scanError}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setScanError(null)}
                            className="p-1 hover:bg-white/10 rounded-full cursor-pointer"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}

                {/* Loading Overlay */}
                {loading && (
                    <div className="absolute inset-0 z-40 bg-black/70 flex flex-col items-center justify-center text-white">
                        <RefreshCw size={32} className="animate-spin text-[#D84040] mb-3" />
                        <p className="text-sm font-bold">Memproses QR Code...</p>
                    </div>
                )}
            </div>

            {/* Manual Code & Category Selector Bottom Sheet */}
            {showManualSheet && (
                <div
                    onClick={() => setShowManualSheet(false)}
                    className="fixed inset-0 z-[9999] bg-black/60 flex items-end justify-center animate-in fade-in duration-150"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-[480px] bg-white rounded-t-[24px] p-[24px] shadow-2xl max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200"
                    >
                        <div className="w-[40px] h-[4px] bg-[#E0E0E0] rounded-full mx-auto mb-[16px]" />
                        <div className="flex items-center justify-between mb-3">
                            <div>
                                <h3 className="text-[16px] font-extrabold text-[#1D1616]">
                                    Pilih Kategori atau Kode Unit
                                </h3>
                                <p className="text-[11px] text-[#6B7280]">
                                    Ketik manual atau pilih kategori rak workshop
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowManualSheet(false)}
                                className="w-8 h-8 rounded-full bg-[#F5F5F5] text-[#8C93A0] flex items-center justify-center cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                handleLookup();
                            }}
                            className="flex gap-2 mb-4"
                        >
                            <input
                                type="text"
                                value={scanInput}
                                onChange={(e) => setScanInput(e.target.value)}
                                placeholder="Contoh: /scan/kategori/1 atau BOR-101-01"
                                className="flex-1 px-4 py-3 bg-[#F8F9FA] border border-[#E0E0E0] rounded-[12px] text-xs font-mono text-[#1D1616] focus:outline-none focus:border-[#D84040]"
                            />
                            <button
                                type="submit"
                                disabled={loading}
                                className="px-5 py-3 bg-[#D84040] hover:bg-[#8E1616] text-white text-xs font-bold rounded-[12px] cursor-pointer"
                            >
                                Cek
                            </button>
                        </form>

                        {/* Section 1: Kategori Workshop (Rak) */}
                        {categories.length > 0 && (
                            <div className="mb-4">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-[11px] font-bold text-[#1D1616] flex items-center gap-1.5">
                                        <Boxes size={13} className="text-[#D84040]" />
                                        <span>Kategori Workshop (Rak):</span>
                                    </span>
                                    <span className="text-[10px] text-[#6B7280]">
                                        Tap untuk buka katalog
                                    </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {categories.map((kat) => (
                                        <button
                                            key={kat.id}
                                            type="button"
                                            onClick={() => {
                                                setShowManualSheet(false);
                                                handleLookup(kat.qr_code || `/scan/kategori/${kat.id}`);
                                            }}
                                            className="p-3 rounded-xl border border-[#E0E0E0] bg-[#F8F9FA] hover:border-[#D84040] hover:bg-red-50/50 flex flex-col items-center text-center transition-all cursor-pointer group"
                                        >
                                            <div className="w-9 h-9 rounded-lg bg-red-100 text-[#D84040] flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                                                <Boxes size={18} />
                                            </div>
                                            <span className="text-xs font-bold text-[#1D1616] leading-tight line-clamp-1">
                                                {kat.nama_kategori}
                                            </span>
                                            <span className="text-[10px] text-[#6B7280] mt-0.5">
                                                {kat.total_barang ?? 0} Alat
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Section 2: Sampel Unit Fisik */}
                        {recentUnits.length > 0 && (
                            <div className="pt-3 border-t border-[#EEEEEE]">
                                <p className="text-[11px] font-bold text-[#1D1616] flex items-center gap-1.5 mb-2">
                                    <Wrench size={13} className="text-[#D84040]" />
                                    <span>Pilih Cepat Sampel Unit Alat:</span>
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {recentUnits.map((u) => (
                                        <button
                                            key={u.kode_unit}
                                            type="button"
                                            onClick={() => {
                                                setScanInput(u.kode_unit);
                                                handleLookup(u.kode_unit);
                                            }}
                                            className="px-2.5 py-1 rounded-[8px] bg-[#F8F9FA] border border-[#E0E0E0] hover:border-[#D84040] text-xs font-mono font-bold text-[#1D1616] cursor-pointer"
                                        >
                                            {u.kode_unit}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Scanned Category Result Bottom Sheet */}
            {scannedCategory && (
                <div
                    onClick={() => {
                        setScannedCategory(null);
                        handleScanAgain();
                    }}
                    className="fixed inset-0 z-[9999] bg-black/65 flex items-end justify-center animate-in fade-in duration-150"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom, 28px))' }}
                        className="w-full max-w-[480px] bg-white rounded-t-[24px] p-[24px] shadow-2xl max-h-[88vh] overflow-y-auto animate-in slide-in-from-bottom duration-200 relative z-10"
                    >
                        <div className="w-[40px] h-[4px] bg-[#E0E0E0] rounded-full mx-auto mb-[16px]" />

                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] text-[#059669] text-[11px] font-bold w-fit">
                                <CheckCircle2 size={14} />
                                <span>QR Kategori Workshop Terverifikasi</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setScannedCategory(null);
                                    handleScanAgain();
                                }}
                                className="w-8 h-8 rounded-full bg-[#F5F5F5] hover:bg-[#EAEAEA] text-[#8C93A0] hover:text-[#1D1616] flex items-center justify-center cursor-pointer transition-colors"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Category Info Card */}
                        <div className="w-full flex items-center gap-3.5 mb-3.5 p-3.5 rounded-2xl bg-[#F8F9FA] border border-[#E0E0E0] text-left">
                            <div className="w-12 h-12 rounded-2xl bg-red-100 text-[#D84040] flex items-center justify-center shrink-0">
                                <Boxes size={26} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-[#1D1616] text-white">
                                        ID #{scannedCategory.id}
                                    </span>
                                    <span className="text-[11px] text-[#6B7280] font-mono truncate">
                                        {scannedCategory.qr_code}
                                    </span>
                                </div>
                                <h3 className="text-[17px] font-extrabold text-[#1D1616] truncate mt-1">
                                    {scannedCategory.nama_kategori}
                                </h3>
                                <p className="text-[12px] text-[#6B7280] mt-0.5">
                                    {scannedCategory.total_barang ?? 0} Jenis Peralatan • {scannedCategory.tersedia ?? scannedCategory.total_unit ?? 0} Unit Tersedia
                                </p>
                            </div>
                        </div>

                        {/* Direct Selectable Barang List inside Category */}
                        {Array.isArray(scannedCategory.barangs) && scannedCategory.barangs.length > 0 && (
                            <div className="mb-3.5">
                                <p className="text-xs font-bold text-[#1D1616] mb-2">
                                    Pilih Barang untuk Dipinjam:
                                </p>
                                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                                    {scannedCategory.barangs.map((b) => {
                                        const canBorrow = b.is_habis_pakai
                                            ? (b.stok_saat_ini ?? 0) > 0
                                            : (b.tersedia ?? 0) > 0;
                                        return (
                                            <button
                                                key={b.id}
                                                type="button"
                                                disabled={!canBorrow}
                                                onClick={() => handleSelectBarangFromCategory(b)}
                                                className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-all ${
                                                    canBorrow
                                                        ? 'bg-white border-[#E2E8F0] hover:border-[#D84040] hover:bg-rose-50/30 active:scale-[0.99] cursor-pointer'
                                                        : 'bg-[#F8FAFC] border-[#E2E8F0] opacity-60 cursor-not-allowed'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center overflow-hidden shrink-0">
                                                        {b.gambar_url ? (
                                                            <img
                                                                src={b.gambar_url}
                                                                alt={b.nama_barang}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        ) : (
                                                            <Wrench size={18} className="text-[#D84040]" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-extrabold text-[#0F172A] truncate">
                                                            {b.nama_barang}
                                                        </p>
                                                        <span className="text-[11px] font-semibold text-[#64748B]">
                                                            {b.is_habis_pakai
                                                                ? `Stok: ${b.stok_saat_ini} ${b.satuan || 'pcs'}`
                                                                : `${b.tersedia} dari ${b.total_unit} Unit Tersedia`}
                                                        </span>
                                                    </div>
                                                </div>
                                                <span
                                                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold shrink-0 ${
                                                        canBorrow
                                                            ? 'bg-[#D84040] text-white'
                                                            : 'bg-slate-200 text-slate-500'
                                                    }`}
                                                >
                                                    {canBorrow ? 'Pilih' : 'Habis'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="space-y-2 pt-1">
                            {/* Navigation Link to Full Category Catalog */}
                            <Link
                                href={`/user/katalog?kategori_id=${scannedCategory.id}&mode=category_list`}
                                className="w-full py-3 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-bold rounded-[12px] flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none"
                            >
                                <span>Buka Katalog {scannedCategory.nama_kategori} ({scannedCategory.total_barang ?? 0} Barang)</span>
                                <ChevronRight size={15} />
                            </Link>

                            <button
                                type="button"
                                onClick={() => {
                                    setScannedCategory(null);
                                    handleScanAgain();
                                }}
                                className="w-full py-3 rounded-[12px] bg-[#F5F5F5] hover:bg-[#EEEEEE] active:bg-[#E5E5E5] text-[#1D1616] text-xs font-bold transition-all cursor-pointer touch-manipulation select-none"
                            >
                                Pindai QR Lainnya
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Scanned Unit Result Bottom Sheet */}
            {scannedUnit && (
                <div
                    onClick={() => {
                        setScannedUnit(null);
                        handleScanAgain();
                    }}
                    className="fixed inset-0 z-[9999] bg-black/65 flex items-end justify-center animate-in fade-in duration-150"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom, 28px))' }}
                        className="w-full max-w-[480px] bg-white rounded-t-[24px] p-[24px] shadow-2xl max-h-[88vh] overflow-y-auto animate-in slide-in-from-bottom duration-200 relative z-10"
                    >
                        <div className="w-[40px] h-[4px] bg-[#E0E0E0] rounded-full mx-auto mb-[16px]" />

                        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] text-[#059669] text-[11px] font-bold w-fit mb-3">
                            <CheckCircle2 size={14} />
                            <span>QR Code Unit Terverifikasi</span>
                        </div>

                        <div className="flex items-start justify-between gap-3 mb-4">
                            <div>
                                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-[6px] bg-[#1D1616] text-white">
                                    {scannedUnit.kode_unit}
                                </span>
                                <h3 className="text-[17px] font-extrabold text-[#1D1616] mt-1.5">
                                    {scannedUnit.barang.nama_barang}
                                </h3>
                                <p className="text-[12px] text-[#8C93A0] mt-0.5">
                                    Kategori: {scannedUnit.barang.kategori}
                                </p>
                            </div>
                            <span
                                className={`px-[10px] py-[4px] rounded-[8px] text-[11px] font-bold shrink-0 ${
                                    scannedUnit.status === 'tersedia'
                                        ? 'bg-[#ECFDF5] text-[#059669]'
                                        : scannedUnit.is_borrowed_by_me
                                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                                        : scannedUnit.status === 'maintenance'
                                        ? 'bg-[#FFFBEB] text-[#D97706]'
                                        : scannedUnit.status === 'menunggu_persetujuan'
                                        ? 'bg-[#FFFBEB] text-[#B45309]'
                                        : 'bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                            >
                                {scannedUnit.status === 'tersedia'
                                    ? 'Tersedia'
                                    : scannedUnit.is_borrowed_by_me
                                    ? 'Dipinjam Anda'
                                    : scannedUnit.status === 'maintenance'
                                    ? 'Dalam Perbaikan'
                                    : scannedUnit.status === 'menunggu_persetujuan'
                                    ? 'Menunggu Persetujuan'
                                    : 'Dipinjam'}
                            </span>
                        </div>

                        {(sheetError || Object.values(borrowErrors || {})[0] || Object.values(returnErrors || {})[0]) && (
                            <div className="mb-3 p-3 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-semibold flex items-center gap-2">
                                <AlertCircle size={15} className="shrink-0" />
                                <span>{sheetError || Object.values(borrowErrors || {})[0] || Object.values(returnErrors || {})[0]}</span>
                            </div>
                        )}

                        {scannedUnit.barang.is_habis_pakai ? (
                            <div className="space-y-3 pt-3 border-t border-[#EEEEEE]">
                                <div className="p-3 rounded-[12px] bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] text-xs">
                                    Barang ini termasuk kategori <strong>Bahan Habis Pakai</strong>. Silakan ajukan pengambilan stok melalui halaman detail barang.
                                </div>
                                <Link
                                    href={`/user/barang/${scannedUnit.barang.id}`}
                                    className="w-full py-3.5 bg-[#D84040] hover:bg-[#8E1616] text-white text-xs font-bold rounded-[12px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                >
                                    <span>Buka Halaman Pengambilan Bahan</span>
                                    <ChevronRight size={16} />
                                </Link>
                            </div>
                        ) : scannedUnit.status === 'tersedia' ? (
                            <form
                                onSubmit={handleConfirmBorrow}
                                className="space-y-3 pt-3 border-t border-[#EEEEEE]"
                            >
                                {scannedUnit.barang.perlu_persetujuan && (
                                    <div className="p-3 rounded-[12px] bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] text-xs flex items-center gap-2">
                                        <ShieldAlert size={16} className="text-[#D97706] shrink-0" />
                                        <span>Memerlukan persetujuan Admin sebelum diambil.</span>
                                    </div>
                                )}

                                {/* Unit Selector when opened from Category QR with multiple available units */}
                                {Array.isArray(scannedUnit.available_units) && scannedUnit.available_units.length > 1 && (
                                    <div>
                                        <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                            Pilih Unit Fisik Tersedia ({scannedUnit.available_units.length} Unit)
                                        </label>
                                        <CustomSelect
                                            value={scannedUnit.id}
                                            onChange={(e) => {
                                                const picked = scannedUnit.available_units.find(
                                                    (u) => Number(u.id) === Number(e.target.value)
                                                );
                                                if (picked) {
                                                    setScannedUnit((prev) => ({
                                                        ...prev,
                                                        id: picked.id,
                                                        kode_unit: picked.kode_unit,
                                                        nomor_seri: picked.nomor_seri,
                                                    }));
                                                    setBorrowData('barang_unit_id', picked.id);
                                                }
                                            }}
                                            className="w-full px-3.5 py-2.5 bg-[#F8F9FA] border border-[#E0E0E0] rounded-[12px] text-xs font-bold text-[#1D1616] cursor-pointer"
                                        >
                                            {scannedUnit.available_units.map((u) => (
                                                <option key={u.id} value={u.id}>
                                                    {u.kode_unit}
                                                </option>
                                            ))}
                                        </CustomSelect>
                                    </div>
                                )}

                                <div>
                                    <label className="block text-xs font-bold text-[#1D1616] mb-1.5">
                                        Durasi Peminjaman
                                    </label>
                                    <div className="grid grid-cols-4 gap-1.5">
                                        {[
                                            { label: '2 Jam', min: 120 },
                                            { label: '4 Jam', min: 240 },
                                            { label: '1 Hari', min: 1440 },
                                            { label: '3 Hari', min: 4320 },
                                        ].map((preset) => (
                                            <button
                                                key={preset.min}
                                                type="button"
                                                onClick={() =>
                                                    handleDurationPresetChange(preset.min)
                                                }
                                                className={`py-2 rounded-[10px] text-xs font-bold border transition-all cursor-pointer ${
                                                    borrowDurationPreset === preset.min
                                                        ? 'bg-[#D84040] text-white border-[#D84040]'
                                                        : 'bg-[#F8F9FA] text-[#1D1616] border-[#E0E0E0]'
                                                }`}
                                            >
                                                {preset.label}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Custom Duration Input Box + Jam/Hari Dropdown */}
                                    <div className="mt-2 flex items-center gap-2">
                                        <input
                                            type="number"
                                            min="1"
                                            value={customDurationValue}
                                            onChange={(e) =>
                                                handleCustomDurationChange(e.target.value, customDurationUnit)
                                            }
                                            placeholder="Isi durasi custom..."
                                            className={`flex-1 px-3.5 py-2 rounded-[10px] text-xs font-semibold border transition-colors focus:outline-none ${
                                                borrowDurationPreset === 'custom'
                                                    ? 'bg-white border-[#D84040] text-[#1D1616] ring-1 ring-[#D84040]'
                                                    : 'bg-[#F8F9FA] border-[#E0E0E0] text-[#1D1616] focus:border-[#D84040]'
                                            }`}
                                        />
                                        <CustomSelect
                                            value={customDurationUnit}
                                            onChange={(e) =>
                                                handleCustomDurationChange(customDurationValue, e.target.value)
                                            }
                                            className={`min-w-[100px] px-3 py-2 rounded-[10px] text-xs font-bold border transition-colors cursor-pointer ${
                                                borrowDurationPreset === 'custom'
                                                    ? 'bg-[#FEF2F2] border-[#D84040] text-[#D84040]'
                                                    : 'bg-[#F8F9FA] border-[#E0E0E0] text-[#1D1616]'
                                            }`}
                                        >
                                            <option value="jam">Jam</option>
                                            <option value="hari">Hari</option>
                                        </CustomSelect>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                        Keperluan
                                    </label>
                                    <input
                                        type="text"
                                        value={borrowData.keperluan}
                                        onChange={(e) => setBorrowData('keperluan', e.target.value)}
                                        required
                                        className="w-full px-3.5 py-2.5 bg-[#F8F9FA] border border-[#E0E0E0] rounded-[12px] text-xs text-[#1D1616] focus:outline-none focus:border-[#D84040]"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[#1D1616] mb-1.5">
                                        Foto Barang Sebelum Dipinjam <span className="text-[#D84040]">*</span>
                                    </label>
                                    <input
                                        ref={borrowPhotoInputRef}
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        onChange={handleBorrowPhotoChange}
                                        className="hidden"
                                    />
                                    {borrowData.foto_pinjam ? (
                                        <div className="relative rounded-[12px] overflow-hidden border border-[#E0E0E0] bg-[#F8F9FA]">
                                            <img
                                                src={borrowData.foto_pinjam}
                                                alt="Preview Foto Pinjam"
                                                className="w-full h-36 object-cover"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => borrowPhotoInputRef.current?.click()}
                                                className="absolute bottom-2 right-2 px-3 py-1.5 rounded-lg bg-black/75 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <Camera size={13} />
                                                <span>Ganti Foto</span>
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => borrowPhotoInputRef.current?.click()}
                                            className="w-full py-4 border-2 border-dashed border-[#D84040]/40 hover:border-[#D84040] rounded-[12px] bg-[#FEF2F2]/40 text-[#D84040] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <Camera size={22} />
                                            <span className="text-xs font-bold">Ambil / Unggah Foto Barang</span>
                                            <span className="text-[10px] text-[#8C93A0]">Wajib dilampirkan sebelum meminjam</span>
                                        </button>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={borrowProcessing}
                                    className="w-full py-3.5 bg-[#D84040] hover:bg-[#8E1616] disabled:opacity-60 text-white text-xs font-bold rounded-[12px] transition-colors cursor-pointer"
                                >
                                    {borrowProcessing
                                        ? 'Memproses...'
                                        : `Pinjam Unit ${scannedUnit.kode_unit}`}
                                </button>
                            </form>
                        ) : scannedUnit.is_borrowed_by_me ? (
                            <form
                                onSubmit={handleConfirmReturn}
                                className="space-y-3 pt-3 border-t border-[#EEEEEE]"
                            >
                                <div>
                                    <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                        Kondisi Saat Dikembalikan
                                    </label>
                                    <select
                                        value={returnData.kondisi_kembali}
                                        onChange={(e) =>
                                            setReturnData('kondisi_kembali', e.target.value)
                                        }
                                        className="w-full px-3.5 py-2.5 bg-[#F8F9FA] border border-[#E0E0E0] rounded-[12px] text-xs text-[#1D1616]"
                                    >
                                        <option value="baik">Baik</option>
                                        <option value="rusak_ringan">Rusak</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                        Catatan Pengembalian (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        value={returnData.catatan}
                                        onChange={(e) => setReturnData('catatan', e.target.value)}
                                        placeholder="Catatan kondisi unit..."
                                        className="w-full px-3.5 py-2.5 bg-[#F8F9FA] border border-[#E0E0E0] rounded-[12px] text-xs text-[#1D1616]"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[#1D1616] mb-1.5">
                                        Foto Kondisi Saat Dikembalikan <span className="text-[#D84040]">*</span>
                                    </label>
                                    <input
                                        ref={returnPhotoInputRef}
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        onChange={handleReturnPhotoChange}
                                        className="hidden"
                                    />
                                    {returnData.foto_kondisi ? (
                                        <div className="relative rounded-[12px] overflow-hidden border border-[#E0E0E0] bg-[#F8F9FA]">
                                            <img
                                                src={returnData.foto_kondisi}
                                                alt="Preview Foto Kembali"
                                                className="w-full h-36 object-cover"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => returnPhotoInputRef.current?.click()}
                                                className="absolute bottom-2 right-2 px-3 py-1.5 rounded-lg bg-black/75 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <Camera size={13} />
                                                <span>Ganti Foto</span>
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => returnPhotoInputRef.current?.click()}
                                            className="w-full py-4 border-2 border-dashed border-[#D84040]/40 hover:border-[#D84040] rounded-[12px] bg-[#FEF2F2]/40 text-[#D84040] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <Camera size={22} />
                                            <span className="text-xs font-bold">Ambil / Unggah Foto Kondisi</span>
                                            <span className="text-[10px] text-[#8C93A0]">Wajib dilampirkan saat mengembalikan</span>
                                        </button>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={returnProcessing}
                                    className="w-full py-3.5 bg-[#D84040] hover:bg-[#8E1616] disabled:opacity-60 text-white text-xs font-bold rounded-[12px] cursor-pointer"
                                >
                                    {returnProcessing
                                        ? 'Memproses...'
                                        : 'Konfirmasi Pengembalian Unit'}
                                </button>
                            </form>
                        ) : (
                            <div className="pt-3 border-t border-[#EEEEEE]">
                                <div className="p-3.5 rounded-[12px] bg-[#F8F9FA] border border-[#E0E0E0] text-xs text-[#6B7280] leading-relaxed">
                                    {scannedUnit.status === 'maintenance'
                                        ? 'Unit fisik ini sedang dalam pemeliharaan/perbaikan teknisi dan belum dapat dipinjam.'
                                        : scannedUnit.status === 'menunggu_persetujuan'
                                        ? 'Unit fisik ini sedang dalam antrean persetujuan peminjaman.'
                                        : 'Unit fisik ini sedang dipinjam oleh pengguna lain.'}
                                </div>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={handleScanAgain}
                            className="w-full mt-3 py-3 rounded-[12px] bg-[#F5F5F5] hover:bg-[#EEEEEE] text-[#1D1616] text-xs font-bold transition-colors cursor-pointer"
                        >
                            Scan QR Lainnya
                        </button>
                    </div>
                </div>
            )}
        </UserMobileLayout>
    );
}
