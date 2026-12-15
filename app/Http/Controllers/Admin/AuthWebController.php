<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use GuzzleHttp\Client;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Socialite\Facades\Socialite;

class AuthWebController extends Controller
{
    public function showLogin(Request $request)
    {
        $safeRedirect = $this->sanitizeRedirectUrl($request, $request->query('redirect'));
        if ($safeRedirect) {
            $request->session()->put('url.intended', $safeRedirect);
        }

        return Inertia::render('Auth/Login', [
            'status' => session('status') ?? $request->query('message'),
            'initialTab' => $request->query('tab', 'login'),
            'redirect' => $safeRedirect,
        ])->toResponse($request)->withHeaders([
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
            'Expires' => '0',
        ]);
    }

    public function register(Request $request)
    {
        $validated = $request->validate([
            'nama' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'nip' => ['nullable', 'string', 'max:50', 'unique:users,nip'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ], [
            'nama.required' => 'Nama lengkap wajib diisi.',
            'email.required' => 'Alamat email wajib diisi.',
            'email.email' => 'Format alamat email tidak valid.',
            'email.unique' => 'Email ini sudah terdaftar.',
            'nip.unique' => 'NIP ini sudah digunakan oleh akun lain.',
            'password.required' => 'Password wajib diisi.',
            'password.min' => 'Password minimal 6 karakter.',
            'password.confirmed' => 'Konfirmasi password tidak cocok.',
        ]);

        $user = User::create([
            'nama' => $validated['nama'],
            'email' => $validated['email'],
            'nip' => ! empty($validated['nip']) ? $validated['nip'] : null,
            'password' => Hash::make($validated['password']),
            'role' => 'user',
        ]);

        Auth::login($user);
        $request->session()->regenerate();

        $targetUrl = $this->resolvePostAuthRedirect($request, $user);

        return $this->authRedirect(
            $request,
            $targetUrl,
            'Registrasi berhasil! Selamat datang di WAMS, '.$user->nama.'.'
        );
    }

    public function login(Request $request)
    {
        $credentials = $request->validate([
            'login' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $loginInput = trim($credentials['login']);

        // Prioritaskan pencarian berdasarkan identifier unik (email) terlebih dahulu,
        // baru fallback ke nama agar perubahan nama user tidak bisa membajak/mengunci login email akun lain
        $user = $this->findAndVerifyUser($loginInput, $credentials['password']);

        // Jika sebelumnya sudah ada sesi aktif, bersihkan agar login baru bersih
        if (Auth::check()) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        if ($user) {
            Auth::login($user, $request->boolean('remember'));
            $request->session()->regenerate();

            $targetUrl = $this->resolvePostAuthRedirect($request, $user);

            return $this->authRedirect($request, $targetUrl);
        }

        throw ValidationException::withMessages([
            'login' => 'Email/Nama atau password yang Anda masukkan tidak sesuai.',
        ]);
    }

    public function logout(Request $request)
    {
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->authRedirect(
            $request,
            route('login'),
            'Sesi Anda telah berhasil diakhiri.'
        );
    }

    /**
     * Gunakan full page reload (Inertia::location) untuk transisi autentikasi
     * agar CSRF token, cookie sesi, dan state JS selalu bersih tanpa 419.
     */
    private function authRedirect(Request $request, string $url, ?string $flashSuccess = null)
    {
        if ($flashSuccess) {
            $request->session()->flash('success', $flashSuccess);
        }

        if ($request->header('X-Inertia')) {
            return Inertia::location($url);
        }

        return redirect()->to($url);
    }

    /**
     * Redirect pengguna ke halaman autentikasi Google
     */
    public function redirectToGoogle(Request $request)
    {
        $safeRedirect = $this->sanitizeRedirectUrl($request, $request->query('redirect'));
        if ($safeRedirect) {
            $request->session()->put('url.intended', $safeRedirect);
        }

        return Socialite::driver('google')
            ->redirectUrl(url('/auth/google/callback'))
            ->redirect();
    }

    /**
     * Tangani callback dari Google OAuth
     */
    public function handleGoogleCallback(Request $request)
    {
        try {
            $driver = Socialite::driver('google')
                ->redirectUrl(url('/auth/google/callback'));
            if (app()->isLocal()) {
                $driver->setHttpClient(new Client(['verify' => false]));
            }
            $googleUser = $driver->user();
        } catch (\Exception $e) {
            return redirect()->route('login')->withErrors([
                'login' => 'Gagal mengautentikasi dengan Google: '.$e->getMessage(),
            ]);
        }

        // Cari user berdasarkan google_id terlebih dahulu, lalu email
        $user = User::where('google_id', $googleUser->getId())->first();

        if (! $user && $googleUser->getEmail()) {
            $emailVerified = $googleUser->user['email_verified'] ?? ($googleUser->user['verified_email'] ?? true);
            if (! $emailVerified) {
                return redirect()->route('login')->withErrors([
                    'login' => 'Email akun Google Anda belum terverifikasi.',
                ]);
            }

            $user = User::where('email', $googleUser->getEmail())->first();

            if ($user && ! empty($user->google_id) && $user->google_id !== $googleUser->getId()) {
                return redirect()->route('login')->withErrors([
                    'login' => 'Email ini sudah terhubung dengan akun Google yang berbeda.',
                ]);
            }
        }

        if ($user) {
            // Update google_id dan avatar jika belum ada
            $user->update([
                'google_id' => $user->google_id ?: $googleUser->getId(),
                'avatar' => $googleUser->getAvatar() ?: $user->avatar,
            ]);
        } else {
            // Buat user baru dengan role default 'user'
            $user = User::create([
                'nama' => $googleUser->getName() ?: 'User Google',
                'email' => $googleUser->getEmail(),
                'google_id' => $googleUser->getId(),
                'avatar' => $googleUser->getAvatar(),
                'role' => 'user',
            ]);
        }

        Auth::login($user, true);
        $request->session()->regenerate();

        $targetUrl = $this->resolvePostAuthRedirect($request, $user);

        return redirect()->to($targetUrl);
    }

    /**
     * Cari user dengan prioritas email (unik) sebelum fallback ke nama
     */
    private function findAndVerifyUser(string $loginInput, string $password): ?User
    {
        $uniqueCandidates = User::where('email', $loginInput)->get();

        if ($uniqueCandidates->isNotEmpty()) {
            foreach ($uniqueCandidates as $candidate) {
                if (! empty($candidate->password) && Hash::check($password, $candidate->password)) {
                    return $candidate;
                }
            }

            return null;
        }

        $nameCandidates = User::where('nama', $loginInput)->get();
        foreach ($nameCandidates as $candidate) {
            if (! empty($candidate->password) && Hash::check($password, $candidate->password)) {
                return $candidate;
            }
        }

        return null;
    }

    /**
     * Validasi URL redirect agar hanya mengizinkan path internal aplikasi
     */
    private function sanitizeRedirectUrl(Request $request, ?string $redirect): ?string
    {
        if (! $redirect || ! is_string($redirect)) {
            return null;
        }

        $redirect = trim($redirect);
        if (str_starts_with($redirect, 'http://') || str_starts_with($redirect, 'https://')) {
            $parsedHost = parse_url($redirect, PHP_URL_HOST);
            if ($parsedHost && strtolower($parsedHost) === strtolower($request->getHost())) {
                $path = parse_url($redirect, PHP_URL_PATH) ?: '/';
                $query = parse_url($redirect, PHP_URL_QUERY);

                return $query ? "{$path}?{$query}" : $path;
            }

            return null;
        }

        if (str_starts_with($redirect, '/') && ! str_starts_with($redirect, '//')) {
            return $redirect;
        }

        return null;
    }

    /**
     * Tentukan halaman tujuan setelah login/registrasi sesuai role
     */
    private function resolvePostAuthRedirect(Request $request, User $user): string
    {
        $rawRedirect = $request->input('redirect') ?: $request->session()->pull('url.intended');
        $safeRedirect = $this->sanitizeRedirectUrl($request, $rawRedirect);

        if ($user->role === 'admin') {
            if ($safeRedirect && (str_starts_with($safeRedirect, '/admin') || str_starts_with($safeRedirect, '/scan'))) {
                return $safeRedirect;
            }

            return route('admin.dashboard');
        }

        if ($safeRedirect && (str_starts_with($safeRedirect, '/user') || str_starts_with($safeRedirect, '/scan'))) {
            return $safeRedirect;
        }

        return route('user.dashboard');
    }
}
