<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class AdminPurchaseController extends Controller
{
    // ========================================
    // STATUS ADMINISTRASI TIKET
    // ========================================

    private function statusExpression(): string
    {
        return "CASE
            WHEN admin_status IN ('pending', 'process', 'done')
                AND admin_status_basis = status
                THEN admin_status
            WHEN status = 'reserved' THEN 'pending'
            WHEN status = 'boarded' THEN 'process'
            ELSE 'done'
        END";
    }

    private function ticketStates()
    {
        return DB::table('tiket')
            ->select('order_id', 'status')
            ->selectRaw(
                $this->statusExpression() . ' AS admin_state'
            );
    }

    // ========================================
    // RIWAYAT PEMBELIAN
    // ========================================

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => 'nullable|string|max:100',
            'status' => 'nullable|in:pending,process,done',
            'page' => 'sometimes|integer|min:1',
        ]);

        $tickets = DB::query()

            ->fromSub($this->ticketStates(), 's')

            ->select('order_id')

            ->selectRaw('COUNT(*) AS quantity')

            ->selectRaw("
                SUM(CASE WHEN admin_state = 'pending'
                THEN 1 ELSE 0 END) AS pending_count
            ")

            ->selectRaw("
                SUM(CASE WHEN admin_state = 'process'
                THEN 1 ELSE 0 END) AS process_count
            ")

            ->selectRaw("
                SUM(CASE WHEN admin_state = 'done'
                THEN 1 ELSE 0 END) AS done_count
            ")

            ->selectRaw("
                SUM(CASE WHEN status = 'expired'
                THEN 1 ELSE 0 END) AS expired_count
            ")

            ->selectRaw("
                SUM(CASE WHEN status = 'cancelled'
                THEN 1 ELSE 0 END) AS cancelled_count
            ")

            ->groupBy('order_id');

        // ========================================
        // RELASI DATABASE
        // ========================================

        $query = DB::table('pesanan as o')

            ->join(
                'users as u',
                'u.id',
                '=',
                'o.user_id'
            )

            ->join(
                'jadwal as j',
                'j.id',
                '=',
                'o.schedule_id'
            )

            ->join(
                'rute as r',
                'r.id',
                '=',
                'j.route_id'
            )

            ->join(
                'halte as a',
                'a.id',
                '=',
                'o.origin_id'
            )

            ->join(
                'halte as b',
                'b.id',
                '=',
                'o.destination_id'
            )

            ->joinSub($tickets, 't', function ($join) {
                $join->on(
                    't.order_id',
                    '=',
                    'o.id'
                );
            });

        // ========================================
        // PENCARIAN
        // ========================================

        $search = trim($data['search'] ?? '');

        if ($search !== '') {

            $query->where(function ($q) use ($search) {

                $q->where(
                    'u.name',
                    'like',
                    '%' . $search . '%'
                )

                ->orWhere(
                    'r.name',
                    'like',
                    '%' . $search . '%'
                )

                ->orWhere(
                    'a.name',
                    'like',
                    '%' . $search . '%'
                )

                ->orWhere(
                    'b.name',
                    'like',
                    '%' . $search . '%'
                );

                if (ctype_digit(ltrim($search, '#'))) {

                    $q->orWhere(
                        'o.id',
                        ltrim($search, '#')
                    );
                }
            });
        }

        // ========================================
        // FILTER STATUS
        // ========================================

        $columns = [
            'pending' => 't.pending_count',
            'process' => 't.process_count',
            'done' => 't.done_count',
        ];

        if (!empty($data['status'])) {

            $query->where(
                $columns[$data['status']],
                '>',
                0
            );
        }

        // ========================================
        // STATISTIK DASHBOARD
        // ========================================

        $counts = DB::query()

            ->fromSub($this->ticketStates(), 's')

            ->select('admin_state')

            ->selectRaw('COUNT(*) AS total')

            ->groupBy('admin_state')

            ->pluck('total', 'admin_state');

        $statistics = [

            'total_orders' => DB::table('pesanan')
                ->count(),

            'pending_tickets' => (int) $counts
                ->get('pending', 0),

            'process_tickets' => (int) $counts
                ->get('process', 0),

            'done_tickets' => (int) $counts
                ->get('done', 0),
        ];

        // ========================================
        // DATA RIWAYAT PEMBELIAN
        // ========================================

        $orders = $query

            ->select([

                'o.id',

                'o.created_at',

                'o.service_date',

                'o.schedule_id',

                'o.total',

                'u.name as buyer_name',

                'r.name as route_name',

                'a.name as origin',

                'b.name as destination',

                't.quantity',

                't.pending_count',

                't.process_count',

                't.done_count',

                't.expired_count',

                't.cancelled_count',
            ])

            ->orderByDesc('o.id')

            ->paginate(10);

        return response()->json([

            'data' => [

                'statistics' => $statistics,

                'items' => $orders->items(),

                'current_page' =>
                    $orders->currentPage(),

                'last_page' =>
                    $orders->lastPage(),

                'total' => $orders->total(),
            ],

        ])->header(
            'Cache-Control',
            'private, no-store'
        );
    }

    // ========================================
    // DETAIL TIKET PENUMPANG
    // ========================================

    public function tickets(string $id): JsonResponse
    {
        abort_unless(

            DB::table('pesanan')
                ->where('id', $id)
                ->exists(),

            404,

            'Pesanan tidak ditemukan.'
        );

        $tickets = DB::table('tiket')

            ->where('order_id', $id)

            ->select([

                'code',

                'name',

                'category',

                'fare',
                'payment_method',
                'payment_status',

                'status as operational_status',

                'admin_status',

                'admin_status_basis',

                'admin_status_reason',

                'admin_status_updated_at',

                'admin_status_updated_by',
            ])

            ->selectRaw(
                $this->statusExpression() . ' AS status'
            )

            ->get();

        return response()->json([

            'data' => $tickets

        ])->header(
            'Cache-Control',
            'private, no-store'
        );
    }

    // ========================================
    // UPDATE STATUS OLEH ADMIN
    // ========================================

    public function cancelTicket(Request $request, string $id, string $code): JsonResponse
    {
        if (is_string($request->input('reason'))) $request->merge(['reason'=>trim($request->input('reason'))]);
        $data=$request->validate(['reason'=>'required|string|min:10|max:250']);
        $actor=$request->attributes->get('smartstop_user');
        abort_unless($actor?->role === 'admin',403);
        $result=DB::transaction(function()use($id,$code,$data,$actor){
            $reference=DB::table('pesanan')->where('id',$id)->first();
            abort_unless($reference,404,'Pesanan tidak ditemukan.');
            // Match the trip -> order -> payment -> ticket order used by settlement/boarding.
            if($reference->trip_id) DB::table('perjalanan')->where('id',$reference->trip_id)->lockForUpdate()->first();
            $order=DB::table('pesanan')->where('id',$id)->lockForUpdate()->first();
            abort_if($order->trip_id !== $reference->trip_id,409,'Perjalanan berubah. Muat ulang sebelum membatalkan.');
            $payment=DB::table('pembayaran')->where('order_id',$id)->lockForUpdate()->first();
            $ticket=DB::table('tiket')->where('order_id',$id)->where('code',$code)->lockForUpdate()->first();
            abort_unless($ticket,404,'Tiket tidak ditemukan pada pesanan ini.');
            abort_if(in_array($ticket->status,['boarded','completed'],true),409,'Tiket sudah digunakan naik bus dan tidak dapat dibatalkan di sini.');
            $refund=$ticket->payment_status === 'paid';
            if($ticket->status === 'cancelled')return ['cancelled'=>true,'changed'=>false,'refund_required'=>$refund];
            DB::table('tiket')->where('code',$code)->update([
                'status'=>'cancelled','admin_status'=>'done','admin_status_basis'=>'cancelled',
                'admin_status_reason'=>$data['reason'],'admin_status_updated_at'=>now(),'admin_status_updated_by'=>$actor->id,
                'payment_status'=>$ticket->payment_method==='cash' && $ticket->payment_status==='pending'?'void':$ticket->payment_status,
            ]);
            if($refund && $payment)DB::table('pembayaran')->where('id',$payment->id)->update(['needs_refund'=>true,'updated_at'=>now()]);
            return ['cancelled'=>true,'changed'=>true,'refund_required'=>$refund];
        },5);
        if($result['changed'])Log::notice('Admin membatalkan tiket',['admin_id'=>$actor->id,'order_id'=>$id,'ticket_hash'=>hash('sha256',$code),'reason'=>$data['reason'],'refund_required'=>$result['refund_required']]);
        return response()->json(['message'=>$result['refund_required']?'Tiket dibatalkan. Pembayaran tetap tercatat lunas; pengembalian dana perlu ditindaklanjuti.':'Tiket dibatalkan. Riwayat tetap tersimpan.','data'=>$result])->header('Cache-Control','private, no-store');
    }

    public function updateStatus(
        Request $request,
        string $id,
        string $code
    ): JsonResponse {

        // Admin bebas memilih tiga status.

        $data = $request->validate([

            'status' =>
                'required|in:pending,process,done',

            'reason' =>
                'nullable|string|max:250',
        ]);

        // Identitas admin yang sedang login.

        $adminId = $request
            ->attributes
            ->get('smartstop_user')
            ->id;

        // Normalisasi alasan perubahan.

        $reason = trim($data['reason'] ?? '');

        $reason = $reason !== ''
            ? $reason
            : null;

        // ========================================
        // SIMPAN PERUBAHAN KE DATABASE
        // ========================================

        $result = DB::transaction(function () use (
            $id,
            $code,
            $data,
            $adminId,
            $reason
        ) {

            $ticket = DB::table('tiket')

                ->where('order_id', $id)

                ->where('code', $code)

                ->select('*')

                ->selectRaw(
                    $this->statusExpression() .
                    ' AS effective_status'
                )

                ->lockForUpdate()

                ->first();

            abort_unless(

                $ticket,

                404,

                'Tiket tidak ditemukan.'
            );

            abort_if($ticket->status === 'cancelled',409,'Tiket dibatalkan tidak dapat diaktifkan kembali melalui perubahan status.');

            // Waktu perubahan status.

            $updatedAt = now();

            // Simpan status dan alasan perubahan.
            // Status perjalanan dan pembayaran
            // tidak diubah secara langsung.

            DB::table('tiket')

                ->where('order_id', $id)

                ->where('code', $code)

                ->update([

                    'admin_status' =>
                        $data['status'],

                    'admin_status_basis' =>
                        $ticket->status,

                    'admin_status_reason' =>
                        $reason,

                    'admin_status_updated_at' =>
                        $updatedAt,

                    'admin_status_updated_by' =>
                        $adminId,
                ]);

            return [

                'old_status' =>
                    $ticket->effective_status,

                'new_status' =>
                    $data['status'],

                'reason' =>
                    $reason,

                'updated_at' =>
                    $updatedAt->toDateTimeString(),

                'updated_by' =>
                    $adminId,
            ];

        }, 5);

        // ========================================
        // LOG AKTIVITAS ADMIN
        // ========================================

        Log::notice(

            'Admin mengubah status riwayat tiket',

            [

                'admin_id' =>
                    $adminId,

                'order_id' =>
                    $id,

                'ticket_hash' =>
                    hash('sha256', $code),

                'old_status' =>
                    $result['old_status'],

                'new_status' =>
                    $result['new_status'],

                'reason' =>
                    $reason,

                'updated_at' =>
                    $result['updated_at'],
            ]
        );

        // ========================================
        // RESPONSE API
        // ========================================

        return response()->json([

            'message' =>
                'Status dan alasan perubahan berhasil disimpan.',

            'data' => $result,

        ])->header(
            'Cache-Control',
            'private, no-store'
        );
    }
}
