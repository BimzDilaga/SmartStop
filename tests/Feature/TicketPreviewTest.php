<?php

namespace Tests\Feature;

use Carbon\CarbonImmutable;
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

    public function test_companion_does_not_inherit_student_discount(): void
    {
        $this->post('/tiket/tinjau?kategori=pelajar', $this->booking(['companions' => [['name' => 'Teman', 'category' => 'pelajar', 'fare' => 0]]]))
            ->assertRedirect('/pembayaran')->assertSessionHas('ticket.order.total', 6000)
            ->assertSessionHas('ticket.order.passengers.1.category', 'umum');
        $this->get('/pembayaran')->assertSee('Rp6.000');
        $this->post('/pembayaran/simulasi')->assertRedirect('/struk');
        $this->get('/struk')->assertSee('Rp6.000');
    }

    public function test_live_mode_cannot_create_or_reuse_a_demo_ticket(): void
    {
        $this->post('/tiket/tinjau', $this->booking())->assertRedirect('/pembayaran');
        config(['smartstop.data_mode' => 'live']);
        $this->get('/tiket')->assertSee('Masuk sebagai penumpang')->assertDontSee('id="ticket-form"', false);
        $this->get('/pembayaran')->assertOk()->assertSee('Masuk untuk melihat pesanan');
        $this->post('/tiket/tinjau', $this->booking())->assertStatus(503);
        $this->post('/pembayaran/simulasi')->assertStatus(503);
        $this->get('/struk')->assertOk()->assertSee('Masuk untuk melihat pesanan');
    }

    public function test_ticket_preview_can_be_disabled_by_backend_configuration(): void
    {
        config(['smartstop.ticket_demo' => false]);
        $this->post('/tiket/tinjau', $this->booking())->assertStatus(503);
    }
}
