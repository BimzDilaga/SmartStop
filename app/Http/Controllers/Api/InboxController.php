<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InboxController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $page = filter_var($request->query('page', 1), FILTER_VALIDATE_INT);
        if ($page === false || $page < 1 || $page > 1000000) {
            return response()->json(['message' => 'Halaman tidak valid.'], 400);
        }

        $limit = 50;
        $offset = ($page - 1) * $limit;
        $user = $request->attributes->get('smartstop_user');

        $rows = DB::table('notifikasi')
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->offset($offset)
            ->get(['id', 'type', 'title', 'message', 'reference_id', 'is_read', 'read_at', 'created_at']);

        $total = DB::table('notifikasi')->where('user_id', $user->id)->count();
        $unreadCount = DB::table('notifikasi')->where('user_id', $user->id)->where('is_read', false)->count();

        return response()
            ->json([
                'data' => $rows->map(fn ($item) => [
                    'id' => $item->id,
                    'type' => $item->type,
                    'title' => $item->title,
                    'message' => $item->message,
                    'reference_id' => $item->reference_id,
                    'is_read' => (bool) $item->is_read,
                    'read_at' => $item->read_at,
                    'created_at' => $item->created_at,
                ])->values(),
                'total' => $total,
                'unread_count' => $unreadCount,
                'page' => $page,
                'page_size' => $limit,
            ])
            ->header('Cache-Control', 'private, no-store');
    }

    public function unreadCount(Request $request): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');
        $total = DB::table('notifikasi')
            ->where('user_id', $user->id)
            ->where('is_read', false)
            ->count();

        return response()
            ->json(['unread_count' => $total])
            ->header('Cache-Control', 'private, no-store');
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $user = $request->attributes->get('smartstop_user');
        $updated = DB::table('notifikasi')
            ->where('user_id', $user->id)
            ->where('is_read', false)
            ->update([
                'is_read' => true,
                'read_at' => now(),
            ]);

        return response()
            ->json([
                'message' => 'Seluruh notifikasi telah ditandai dibaca.',
                'updated' => $updated,
            ])
            ->header('Cache-Control', 'private, no-store');
    }

    public function markRead(Request $request, string $rawId): JsonResponse
    {
        $id = filter_var($rawId, FILTER_VALIDATE_INT);
        if ($id === false || $id < 1 || $id > 4294967295) {
            return response()->json(['message' => 'ID notifikasi tidak valid.'], 400);
        }

        $user = $request->attributes->get('smartstop_user');

        $exists = DB::table('notifikasi')
            ->where('id', $id)
            ->where('user_id', $user->id)
            ->first(['id', 'read_at']);

        if (!$exists) {
            return response()->json(['message' => 'Notifikasi tidak ditemukan.'], 404);
        }

        DB::table('notifikasi')
            ->where('id', $id)
            ->where('user_id', $user->id)
            ->update([
                'read_at' => $exists->read_at ?? now(),
                'is_read' => true,
            ]);

        return response()
            ->json(['message' => 'Notifikasi telah dibaca.'])
            ->header('Cache-Control', 'private, no-store');
    }
}
