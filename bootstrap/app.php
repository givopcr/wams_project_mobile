<?php

use App\Http\Middleware\EnsureUserIsAdmin;
use App\Http\Middleware\EnsureUserIsRegularUser;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: '*');

        $middleware->web(append: [
            HandleInertiaRequests::class,
        ]);

        $middleware->alias([
            'admin' => EnsureUserIsAdmin::class,
            'user' => EnsureUserIsRegularUser::class,
        ]);

        // Redirect user yang sudah login ke dashboard sesuai role
        $middleware->redirectUsersTo(fn () => auth()->user()?->role === 'admin' ? '/admin/dashboard' : '/user/dashboard');
        // Redirect unauthenticated users ke halaman login
        $middleware->redirectGuestsTo('/login');

        // Peminjaman tamu via scan QR publik
        $middleware->validateCsrfTokens(except: [
            'guest/*',
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->respond(function (\Symfony\Component\HttpFoundation\Response $response, \Throwable $exception, \Illuminate\Http\Request $request) {
            if ($response->getStatusCode() === 419 && ! $request->expectsJson()) {
                $message = 'Sesi halaman telah kedaluwarsa. Halaman diperbarui otomatis, silakan coba lagi.';
                $request->session()->flash('error', $message);

                if ($request->header('X-Inertia')) {
                    return \Inertia\Inertia::location($request->headers->get('referer') ?: route('login'));
                }

                return redirect()->back()->with('error', $message);
            }

            return $response;
        });
    })->create();
