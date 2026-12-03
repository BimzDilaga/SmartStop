<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TransitViewData
{
    public function __construct(private readonly WebIdentity $identity) {}

    public function data(Request $request): array
    {
        $transit = json_decode(file_get_contents(resource_path('data/transit.json')), true, 512, JSON_THROW_ON_ERROR);
        $demo = config('smartstop.data_mode', 'demo') === 'demo';
        $dataError = null;
        if (! $demo) {
            $transit['directions'] = $transit['stops'] = $transit['fleet'] = $transit['fares'] = [];
            try {
                foreach (DB::table('rute')->where('active', true)->where('status', 'Aktif')->orderBy('id')->get() as $route) {
                    $stops = DB::table('rute_halte as rh')->join('halte as h', 'h.id', '=', 'rh.stop_id')->where('rh.route_id', $route->id)->where('h.active', true)->orderBy('rh.urutan')->get(['h.id', 'h.name']);
                    $transit['directions'][] = ['id' => $route->id, 'title' => $route->name, 'heading' => $route->name, 'kind' => $route->direction === 'Pergi' ? 'bukateja' : 'bulupitu', 'stops' => $stops->pluck('name')->all(), 'stopIds' => $stops->pluck('id')->all(), 'lengthKm' => null];
                }
                $transit['stops'] = DB::table('halte')->where('active', true)->orderBy('name')->pluck('name')->all();
                $transit['fares'] = DB::table('tarif')->pluck('nominal', 'category')->map(fn ($value) => (int) $value)->all();
                foreach (DB::table('kendaraan')->where('active', true)->get() as $vehicle) {
                    $trip = DB::table('perjalanan as p')->select('p.*')->selectSub(TicketService::onboard(), 'passengers')->where('vehicle_id', $vehicle->id)->where('status', 'Berjalan')->orderByDesc('started_at')->first();
                    if (! $trip) {
                        continue;
                    }
                    $direction = collect($transit['directions'])->firstWhere('id', $trip->route_id);
                    if (! $direction) {
                        continue;
                    }
                    $position = array_search($trip->last_stop_id, $direction['stopIds'], true);
                    if ($position === false) {
                        continue;
                    }
                    $transit['fleet'][] = ['id' => $vehicle->id, 'number' => preg_replace('/\D+/', '', $vehicle->id) ?: $vehicle->id, 'code' => $vehicle->id, 'direction' => $trip->route_id, 'stopPosition' => $position, 'movement' => 'at_stop', 'tripId' => $trip->id, 'lastStopId' => $trip->last_stop_id, 'passengers' => (int) $trip->passengers, 'eta' => null, 'capacity' => (int) $vehicle->capacity, 'reportedAt' => isset($trip->reported_at) ? CarbonImmutable::parse($trip->reported_at, config('app.timezone'))->toIso8601String() : null, 'source' => 'api'];
                }
            } catch (\Throwable $error) {
                report($error);
                $dataError = 'Data layanan belum dapat dimuat. Silakan coba lagi.';
            }
        }
        $user = $this->identity->user($request);
        $category = $user?->category ?? ($demo && in_array($request->query('kategori'), ['pelajar', 'mahasiswa'], true) ? $request->query('kategori') : 'umum');
        $hubs = [
            ['id' => 'bulupitu', 'name' => 'Terminal Bulupitu', 'subtitle' => 'Simpul awal Kota Purwokerto', 'type' => 'Terminal', 'stop' => 'Terminal Bulupitu', 'photo' => 'koridor-bukateja.png'],
            ['id' => 'sokaraja', 'name' => 'Simpang Sokaraja (Klenteng)', 'subtitle' => 'Titik singgah kawasan Sokaraja', 'type' => 'Halte', 'stop' => 'Simpang 4 Klenteng 1', 'photo' => 'koridor-bulupitu.png'],
            ['id' => 'margono', 'name' => 'RS Margono Soekarjo', 'subtitle' => 'Akses kawasan layanan kesehatan', 'type' => 'Halte', 'stop' => 'RS Margono Soekarjo', 'photo' => 'koridor-bulupitu.png'],
            ['id' => 'purbalingga', 'name' => 'Terminal Purbalingga', 'subtitle' => 'Simpul perjalanan Kota Purbalingga', 'type' => 'Terminal', 'stop' => 'Terminal Purbalingga', 'photo' => 'koridor-bukateja.png'],
            ['id' => 'janatin', 'name' => 'Taman Usman Janatin', 'subtitle' => 'Kawasan publik Kota Purbalingga', 'type' => 'Halte', 'stop' => 'Usman Janatin', 'photo' => 'koridor-bulupitu.png'],
            ['id' => 'bukateja', 'name' => 'Terminal Bukateja', 'subtitle' => 'Simpul ujung timur koridor', 'type' => 'Terminal', 'stop' => 'Terminal Bukateja', 'photo' => 'koridor-bukateja.png'],
        ];
        if (! $demo) {
            $hubs = array_values(array_filter($hubs, fn ($hub) => in_array($hub['stop'], $transit['stops'], true)));
        }
        $transit['hubs'] = $hubs;
        $transit['demo'] = $demo;

        return compact('transit', 'demo', 'dataError', 'user', 'category', 'hubs');
    }
}
