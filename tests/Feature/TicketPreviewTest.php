<?php

namespace Tests\Feature;

use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class TicketPreviewTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-12-03 10:00:00', 'Asia/Jakarta'));
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function booking(array $replace = []): array
    {
        return array_replace(['from' => 'Terminal Bulupitu', 'to' => 'Terminal Bukateja', 'date' => '2026-12-04', 'time' => '06:00', 'owner' => 'Penumpang Uji'], $replace);
    }

    public function test_group_preview_and_receipt_are_session_only_and_cannot_be_paid_twice(): void
    {
        $this->post('/tiket/tinjau', $this->booking(['companions' => array_fill(0, 4, ['name' => 'Teman Uji'])]))
            ->assertRedirect('/pembayaran')->assertSessionHas('ticket.order.quantity', 5)->assertSessionHas('ticket.order.fare', 4000);
        $this->get('/pembayaran')->assertOk()->assertSee('Rp20.000');
        $this->post('/pembayaran/simulasi')->assertRedirect('/struk')->assertSessionMissing('ticket.order')->assertSessionHas('ticket.receipt.status', 'reserved');
        $receipt = session('ticket.receipt.id');
        $this->get('/struk')->assertOk()->assertSee($receipt)->assertSee('Tiket contoh belum berlaku');
        $this->post('/pembayaran/simulasi')->assertRedirect('/tiket')->assertSessionHas('ticket.receipt.id', $receipt);
    }

    public function test_six_people_same_stop_reversed_route_and_past_wib_time_are_rejected(): void
    {
        $this->post('/tiket/tinjau', $this->booking(['companions' => array_fill(0, 5, ['name' => 'Teman'])]))->assertSessionHasErrors('companions');
        $this->post('/tiket/tinjau', $this->booking(['to' => 'Terminal Bulupitu']))->assertSessionHasErrors('route');
        $this->post('/tiket/tinjau', $this->booking(['from' => 'Depo Pelita', 'to' => 'SPBU Candimas']))->assertSessionHasErrors('route');
        $this->post('/tiket/tinjau', $this->booking(['date' => '2026-12-03', 'time' => '09:00']))->assertSessionHasErrors('time');
    }

    public function test_student_companion_requires_a_real_supported_file_and_keeps_pending_status(): void
    {
        $this->post('/tiket/tinjau?kategori=pelajar', $this->booking(['companions' => [['name' => 'Teman']]]))->assertSessionHasErrors('companions.0.card');
        $this->post('/tiket/tinjau?kategori=pelajar', $this->booking(['companions' => [['name' => 'Teman', 'card' => UploadedFile::fake()->create('bukan-kartu.txt', 1, 'text/plain')]]]))->assertSessionHasErrors('companions.0.card');
        $file = UploadedFile::fake()->createWithContent('kartu.pdf', "%PDF-1.4\nDokumen uji\n%%EOF");
        $this->post('/tiket/tinjau?kategori=pelajar', $this->booking(['companions' => [['name' => 'Teman', 'card' => $file]]]))
            ->assertRedirect('/pembayaran')->assertSessionHas('ticket.order.fare', 2000)->assertSessionHas('ticket.order.passengers.1.verification', 'pending');
    }

    public function test_ticket_preview_can_be_disabled_by_backend_configuration(): void
    {
        config(['smartstop.ticket_demo' => false]);
        $this->post('/tiket/tinjau', $this->booking())->assertStatus(503);
    }
}
