<?php

namespace App\Providers;

use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if (app()->environment('production')) {
            URL::forceScheme('https');
        }

        $hotFile = public_path('hot');
        if (is_file($hotFile) && is_file(public_path('build/manifest.json'))) {
            $hotUrl = trim((string) @file_get_contents($hotFile));
            $parsed = parse_url($hotUrl);
            $host = $parsed['host'] ?? '127.0.0.1';
            $port = (int) ($parsed['port'] ?? 5173);
            if (in_array($host, ['[::1]', '::1', 'localhost'], true)) {
                $host = '127.0.0.1';
            }

            $fp = @fsockopen($host, $port, $errno, $errstr, 0.15);
            if ($fp) {
                fclose($fp);
            } else {
                $dockerFp = @fsockopen('host.docker.internal', $port, $dErrno, $dErrstr, 0.15);
                if ($dockerFp) {
                    fclose($dockerFp);
                } else {
                    @unlink($hotFile);
                }
            }
        }
    }
}
