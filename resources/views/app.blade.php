<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        <title inertia>Workshop Asset Management System (WAMS)</title>
        <meta name="description" content="Sistem Manajemen Aset Workshop berbasis Web dan Mobile menggunakan QR Code untuk pencatatan peminjaman dan pengembalian barang.">
        <link rel="canonical" href="{{ url()->current() }}">
        <link rel="icon" type="image/png" href="{{ asset('images/wams_logo.png') }}">
        <link rel="apple-touch-icon" sizes="180x180" href="{{ asset('apple-touch-icon.png') }}">
        <link rel="manifest" href="{{ asset('manifest.json') }}">
        <meta name="apple-mobile-web-app-capable" content="yes">
        <meta name="apple-mobile-web-app-title" content="WAMS">
        <meta name="apple-mobile-web-app-status-bar-style" content="default">
        <meta name="theme-color" content="#D84040">

        <!-- Open Graph / Social Preview -->
        <meta property="og:type" content="website">
        <meta property="og:site_name" content="WAMS - Workshop Asset Management System">
        <meta property="og:title" content="Workshop Asset Management System (WAMS)">
        <meta property="og:description" content="Sistem Manajemen Aset Workshop berbasis Web dan Mobile menggunakan QR Code untuk pencatatan peminjaman dan pengembalian barang.">
        <meta property="og:url" content="{{ url()->current() }}">
        <meta property="og:image" content="{{ asset('images/wams_logo.png') }}">

        <!-- Google Site Name Structured Data -->
        <script type="application/ld+json">
        {
            "@@context": "https://schema.org",
            "@@type": "WebSite",
            "name": "WAMS - Workshop Asset Management System",
            "alternateName": "WAMS",
            "url": "{{ rtrim(config('app.url', 'https://wams.web.id'), '/') }}/"
        }
        </script>

        <!-- Fonts -->
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />

        <!-- Scripts -->
        @viteReactRefresh
        @vite(['resources/js/app.jsx'])
        @inertiaHead
    </head>
    <body class="font-sans antialiased bg-[#EEEEEE] text-[#1D1616] min-h-screen">
        @inertia
    </body>
</html>
