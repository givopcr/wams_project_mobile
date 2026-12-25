import React, { useState } from 'react';
import { Head } from '@inertiajs/react';
import axios from 'axios';
import {
    Boxes,
    Wrench,
    Search,
    CheckCircle2,
    AlertCircle,
    ChevronRight,
    KeyRound,
    MapPin,
    Layers,
    ShieldAlert,
    User,
    Mail,
    X,
    PackageCheck
} from 'lucide-react';

export default function GuestCategory({
    kategori,
    barangs = [],
    login_url = '/login',
    prefill_user = null,
}) {
    const [search, setSearch] = useState('');
    const [expandedBarangId, setExpandedBarangId] = useState(null);

    // Modal state untuk pengambilan bahan habis pakai (consumables)
    const [consumableTarget, setConsumableTarget] = useState(null);
    const [nama, setNama] = useState(prefill_user?.nama || '');
    const [email, setEmail] = useState(prefill_user?.email || '');
    const [jumlah, setJumlah] = useState('1');
    const [keperluan, setKeperluan] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState(null);
    const [successBanner, setSuccessBanner] = useState(null);
    const [localStockMap, setLocalStockMap] = useState({});

    const filteredBarangs = barangs.filter((b) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            (b.nama_barang || '').toLowerCase().includes(q) ||
            (b.kode_barang || '').toLowerCase().includes(q) ||
            (b.lokasi || '').toLowerCase().includes(q)
        );
    });

    const getStock = (b) =>
        Object.prototype.hasOwnProperty.call(localStockMap, b.id)
            ? localStockMap[b.id]
            : b.stok_saat_ini;

    const handleOpenConsumable = (b) => {
        setConsumableTarget(b);
        setJumlah('1');
        setKeperluan('');
        setFormError(null);
    };

    const handleSubmitConsumable = async (e) => {
        e.preventDefault();
        if (!consumableTarget) return;
        setFormError(null);

        if (!nama.trim()) {
            setFormError('Nama lengkap wajib diisi.');
            return;
        }
        if (!email.trim() || !email.includes('@')) {
            setFormError('Email aktif wajib diisi dengan benar.');
            return;
        }
        const parsedQty = parseFloat(jumlah);
        if (isNaN(parsedQty) || parsedQty <= 0) {
            setFormError('Jumlah pengambilan harus lebih dari 0.');
            return;
        }

        setSubmitting(true);
        try {
            const res = await axios.post(`/guest/pakai-bahan/${consumableTarget.id}`, {
                nama: nama.trim(),
                email: email.trim(),
                jumlah: parsedQty,
                keperluan: keperluan.trim() || null,
            });

            if (res.data?.success) {
                setLocalStockMap((prev) => ({
                    ...prev,
                    [consumableTarget.id]: res.data.sisa_stok,
                }));
                setSuccessBanner(res.data.message);
                setConsumableTarget(null);
            } else {
                setFormError(res.data?.message || 'Gagal mencatat pengambilan bahan.');
            }
        } catch (err) {
            setFormError(err.response?.data?.message || 'Terjadi kesalahan saat menghubungi server.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#EEEEEE] flex flex-col justify-between text-[#1D1616]">
            <Head title={`Rak ${kategori?.nama_kategori || 'Workshop'} - WAMS`} />

            {/* Top Navbar */}
            <header className="bg-white border-b border-[#E0E0E0] sticky top-0 z-30 px-4 py-3 shadow-2xs">
                <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#D84040] flex items-center justify-center text-white font-black text-sm shadow-xs shrink-0">
                            W
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-sm font-bold text-[#1D1616] leading-tight truncate">
                                WAMS Workshop
                            </h1>
                            <p className="text-[10px] text-[#6B7280] truncate">
                                Katalog Rak QR • Pinjam Langsung Tanpa Login
                            </p>
                        </div>
                    </div>
                    <a
                        href={login_url}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#1D1616] hover:bg-black text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                        <span>Masuk Akun</span>
                        <KeyRound size={12} />
                    </a>
                </div>
            </header>

            {/* Main Content */}
            <main className="flex-1 max-w-lg w-full mx-auto p-4 space-y-4">
                {/* Category Hero Card */}
                <div className="bg-gradient-to-br from-[#1D1616] to-[#342323] text-white rounded-2xl p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#D84040] text-white uppercase tracking-wider">
                                <Boxes size={11} />
                                {kategori?.is_habis_pakai ? 'Rak Bahan Habis Pakai' : 'Rak Peralatan Workshop'}
                            </span>
                            <h2 className="text-xl font-black mt-2 leading-tight">
                                {kategori?.nama_kategori}
                            </h2>
                            <p className="text-xs text-white/75 mt-1">
                                Pilih alat yang tersedia di bawah untuk langsung meminjam melalui kamera HP Anda.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3.5 border-t border-white/10 text-xs">
                        <div className="bg-white/10 rounded-xl px-3 py-2">
                            <span className="text-[10px] text-white/65 block">Jenis Barang</span>
                            <span className="font-extrabold text-sm">{kategori?.total_barang || 0} Model</span>
                        </div>
                        <div className="bg-emerald-500/20 border border-emerald-400/30 rounded-xl px-3 py-2">
                            <span className="text-[10px] text-emerald-200 block">
                                {kategori?.is_habis_pakai ? 'Stok Tersedia' : 'Unit Siap Dipinjam'}
                            </span>
                            <span className="font-extrabold text-sm text-emerald-300">
                                {kategori?.total_tersedia || 0} {kategori?.is_habis_pakai ? 'Bahan' : 'Unit'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Success Banner for Consumables */}
                {successBanner && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start justify-between gap-2 shadow-2xs">
                        <div className="flex items-start gap-2">
                            <PackageCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                            <span className="font-semibold">{successBanner}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSuccessBanner(null)}
                            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}

                {/* Search Input */}
                <div className="relative">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={`Cari alat di kategori ${kategori?.nama_kategori || ''}...`}
                        className="w-full pl-9 pr-4 py-2.5 bg-white border border-[#E0E0E0] rounded-xl text-xs text-[#1D1616] placeholder-[#8C93A0] focus:outline-none focus:border-[#D84040] shadow-2xs"
                    />
                    <Search size={15} className="absolute left-3 top-3 text-[#6B7280]" />
                </div>

                {/* Items List */}
                {filteredBarangs.length === 0 ? (
                    <div className="bg-white border border-[#E0E0E0] rounded-2xl p-8 text-center text-xs text-[#6B7280]">
                        Tidak ada barang yang cocok dengan pencarian Anda.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {filteredBarangs.map((b) => {
                            const isConsumable = b.is_habis_pakai;
                            const currentStock = getStock(b);
                            const hasAvailable = isConsumable
                                ? currentStock > 0
                                : (b.available_units?.length || 0) > 0;
                            const isExpanded = expandedBarangId === b.id;

                            return (
                                <div
                                    key={b.id}
                                    className="bg-white border border-[#E0E0E0] rounded-2xl p-4 shadow-2xs space-y-3"
                                >
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-16 h-16 rounded-xl bg-[#F8FAFC] border border-[#E0E0E0] shrink-0 flex items-center justify-center overflow-hidden">
                                            {b.gambar_url ? (
                                                <img
                                                    src={b.gambar_url}
                                                    alt={b.nama_barang}
                                                    loading="lazy"
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <Wrench size={24} className="text-[#D84040]" />
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start justify-between gap-2">
                                                <h3 className="text-sm font-extrabold text-[#1D1616] leading-snug">
                                                    {b.nama_barang}
                                                </h3>
                                                <span
                                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                                        hasAvailable
                                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                                                    }`}
                                                >
                                                    {isConsumable
                                                        ? `Stok: ${currentStock} ${b.satuan}`
                                                        : `${b.tersedia_count}/${b.total_unit} Siap`}
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-2 flex-wrap mt-1">
                                                {b.kode_barang && (
                                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-[#EEEEEE] rounded text-[#1D1616]">
                                                        {b.kode_barang}
                                                    </span>
                                                )}
                                                {b.lokasi && (
                                                    <span className="text-[11px] text-[#6B7280] inline-flex items-center gap-1">
                                                        <MapPin size={11} />
                                                        {b.lokasi}
                                                    </span>
                                                )}
                                                {b.perlu_persetujuan && (
                                                    <span className="text-[10px] font-bold px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded inline-flex items-center gap-1">
                                                        <ShieldAlert size={10} />
                                                        Approval Admin
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Area */}
                                    {isConsumable ? (
                                        <button
                                            type="button"
                                            disabled={!hasAvailable}
                                            onClick={() => handleOpenConsumable(b)}
                                            className="w-full py-2.5 px-3 rounded-xl bg-[#D84040] hover:bg-[#8E1616] disabled:bg-gray-200 disabled:text-gray-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <span>{hasAvailable ? 'Ambil Bahan Sekarang' : 'Stok Habis'}</span>
                                            {hasAvailable && <ChevronRight size={14} />}
                                        </button>
                                    ) : !hasAvailable ? (
                                        <div className="w-full py-2 px-3 rounded-xl bg-[#F8FAFC] border border-[#E0E0E0] text-center text-[11px] font-semibold text-[#6B7280]">
                                            Semua unit sedang dipinjam / pemeliharaan
                                        </div>
                                    ) : b.available_units.length === 1 ? (
                                        <a
                                            href={b.available_units[0].scan_url}
                                            className="w-full py-2.5 px-3 rounded-xl bg-[#D84040] hover:bg-[#8E1616] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <span>Pinjam Unit {b.available_units[0].kode_unit}</span>
                                            <ChevronRight size={14} />
                                        </a>
                                    ) : (
                                        <div className="space-y-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setExpandedBarangId(isExpanded ? null : b.id)
                                                }
                                                className="w-full py-2.5 px-3 rounded-xl bg-[#1D1616] hover:bg-[#D84040] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                            >
                                                <Layers size={13} />
                                                <span>
                                                    {isExpanded
                                                        ? 'Tutup Pilihan Unit'
                                                        : `Pilih Unit Fisik (${b.available_units.length} Tersedia)`}
                                                </span>
                                            </button>

                                            {isExpanded && (
                                                <div className="pt-1 grid grid-cols-1 gap-1.5">
                                                    {b.available_units.map((u) => (
                                                        <a
                                                            key={u.id}
                                                            href={u.scan_url}
                                                            className="px-3 py-2.5 rounded-xl bg-red-50/70 hover:bg-red-100 border border-red-200 flex items-center justify-between text-xs font-bold text-[#1D1616] transition-colors"
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <CheckCircle2
                                                                    size={14}
                                                                    className="text-emerald-600 shrink-0"
                                                                />
                                                                <span className="font-mono truncate">
                                                                    {u.kode_unit}
                                                                </span>
                                                            </div>
                                                            <span className="text-[#D84040] inline-flex items-center gap-0.5 shrink-0">
                                                                Pinjam <ChevronRight size={13} />
                                                            </span>
                                                        </a>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Footer */}
            <footer className="py-4 text-center text-[11px] text-[#6B7280]">
                WAMS • Workshop Asset Management System
            </footer>

            {/* Modal Ambil Bahan Habis Pakai */}
            {consumableTarget && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white border border-[#E0E0E0] rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
                        <div className="flex items-start justify-between gap-2 border-b border-[#E0E0E0] pb-3">
                            <div>
                                <h3 className="text-sm font-extrabold text-[#1D1616]">
                                    Ambil Bahan Habis Pakai
                                </h3>
                                <p className="text-xs text-[#6B7280] mt-0.5">
                                    {consumableTarget.nama_barang} (Sisa: {getStock(consumableTarget)}{' '}
                                    {consumableTarget.satuan})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setConsumableTarget(null)}
                                className="p-1 text-[#6B7280] hover:text-[#1D1616] cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {formError && (
                            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                                <AlertCircle size={15} className="shrink-0 mt-0.5 text-[#D84040]" />
                                <span>{formError}</span>
                            </div>
                        )}

                        <form onSubmit={handleSubmitConsumable} className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                    Nama Lengkap <span className="text-[#D84040]">*</span>
                                </label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        required
                                        value={nama}
                                        onChange={(e) => setNama(e.target.value)}
                                        placeholder="Contoh: Budi Santoso"
                                        className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#E0E0E0] rounded-xl text-xs focus:outline-none focus:border-[#D84040]"
                                    />
                                    <User size={14} className="absolute left-3 top-3 text-[#6B7280]" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                    Email Aktif <span className="text-[#D84040]">*</span>
                                </label>
                                <div className="relative">
                                    <input
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="nama@email.com"
                                        className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#E0E0E0] rounded-xl text-xs focus:outline-none focus:border-[#D84040]"
                                    />
                                    <Mail size={14} className="absolute left-3 top-3 text-[#6B7280]" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                    Jumlah Diambil ({consumableTarget.satuan}){' '}
                                    <span className="text-[#D84040]">*</span>
                                </label>
                                <input
                                    type="number"
                                    step="any"
                                    min="0.01"
                                    max={getStock(consumableTarget)}
                                    required
                                    value={jumlah}
                                    onChange={(e) => setJumlah(e.target.value)}
                                    className="w-full px-3 py-2.5 bg-white border border-[#E0E0E0] rounded-xl text-xs font-bold focus:outline-none focus:border-[#D84040]"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[#1D1616] mb-1">
                                    Keperluan (Opsional)
                                </label>
                                <input
                                    type="text"
                                    value={keperluan}
                                    onChange={(e) => setKeperluan(e.target.value)}
                                    placeholder="Contoh: Praktikum / Riset"
                                    className="w-full px-3 py-2.5 bg-white border border-[#E0E0E0] rounded-xl text-xs focus:outline-none focus:border-[#D84040]"
                                />
                            </div>

                            <div className="flex items-center gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setConsumableTarget(null)}
                                    className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-[#1D1616] cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="flex-1 py-2.5 rounded-xl bg-[#D84040] hover:bg-[#8E1616] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                                >
                                    {submitting ? 'Menyimpan...' : 'Konfirmasi'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
