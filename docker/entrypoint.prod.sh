#!/bin/sh
set -e

# Pastikan direktori storage & cache tersedia
mkdir -p \
    /var/www/html/storage/app/public/barang \
    /var/www/html/storage/app/public/unit \
    /var/www/html/storage/app/public/peminjaman \
    /var/www/html/storage/app/public/pengembalian \
    /var/www/html/storage/framework/cache/data \
    /var/www/html/storage/framework/sessions \
    /var/www/html/storage/framework/views \
    /var/www/html/storage/logs \
    /var/www/html/bootstrap/cache

# Pastikan izin folder dapat ditulis oleh PHP-FPM (www-data)
chown -R www-data:www-data /var/www/html/storage /var/www/html/bootstrap/cache
chmod -R 775 /var/www/html/storage /var/www/html/bootstrap/cache

# Sinkronkan hasil build & public assets jika volume shared dipakai oleh Nginx
if [ -d "/var/www/public-shared" ]; then
    rm -rf /var/www/public-shared/build
    cp -a /var/www/html/public/. /var/www/public-shared/
fi

# Pastikan tidak ada public/hot tertinggal di produksi
rm -f /var/www/html/public/hot

# Jalankan migrasi otomatis jika tabel belum ada (aman, tidak menghapus data)
php artisan migrate --force || true

# Buat symlink storage & optimalkan cache Laravel (aman dijalankan ulang)
php artisan storage:link --force >/dev/null 2>&1 || true
php artisan config:cache || true
php artisan route:cache || true
php artisan view:cache || true

exec "$@"
