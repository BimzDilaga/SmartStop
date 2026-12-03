<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Services\TransitViewData;
use Illuminate\Http\Request;

class PageController extends Controller
{
    public const PAGES = [
        'beranda' => 'Beranda', 'peta' => 'Peta Halte', 'koridor' => 'Koridor Bus', 'infrastruktur' => 'Infrastruktur',
        'tiket' => 'Pesan Tiket', 'pembayaran' => 'Pembayaran', 'struk' => 'Struk Tiket', 'lapor' => 'Lapor',
        'profil' => 'Profil', 'verifikasi' => 'Verifikasi Pendidikan', 'inbox' => 'Kotak Masuk', 'supir' => 'Dashboard Supir',
    ];

    public function show(Request $request, TransitViewData $data, string $page = 'beranda')
    {
        abort_unless(isset(self::PAGES[$page]), 404);
        $context = $data->data($request);
        $context['page'] = $page;
        $context['title'] = self::PAGES[$page];
        if (in_array($page, ['pembayaran', 'struk'], true) && (! $context['demo'] || ! config('smartstop.ticket_demo'))) {
            return redirect()->route('tiket');
        }
        $context['order'] = $request->session()->get('ticket.order');
        $context['receipt'] = $request->session()->get('ticket.receipt');
        $context['draft'] = $request->session()->get('ticket.draft', []);

        return response()->view('pages.'.$page, $context)->header('Cache-Control', 'private, no-store');
    }

    public function fleet(Request $request, TransitViewData $views)
    {
        $data = $views->data($request);

        return response()->json(['fleet' => $data['transit']['fleet']], $data['dataError'] ? 503 : 200)->header('Cache-Control', 'no-store');
    }
}
