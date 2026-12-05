import test from "node:test";
import assert from "node:assert/strict";
import { createTicketDraft, createTicketOrder, validateTicketDraft, cardFileError, todayWib, departureIsPast } from "../resources/js/domain/ticketModel.js";
import { createDemoFleet, advanceDemoFleet, arrivalAt, ticketQuote } from "../resources/js/domain/fleet.js";
import { normalizeFleetSnapshot } from "../resources/js/services/fleetAdapter.js";
import { createApiClient, createSmartStopApi, ApiError } from "../resources/js/services/smartstopApi.js";
import { locateBus, stationArrival, incomingBuses, stationBooking } from "../resources/js/domain/station.js";
import { wibDateTimeInput, evidenceError, buildFeedbackPayload, validateFeedbackDraft } from "../resources/js/domain/feedback.js";
import { paymentView, ticketView } from "../resources/js/domain/paymentView.js";

test('cancelling one paid passenger preserves usable tickets for the rest of the group', () => {
  for(const method of ['cash','midtrans']) {
    const order={payment:method==='midtrans'?{status:'paid',needs_refund:true}:null,tickets:[
      {status:'cancelled',payment_status:'paid',payment_method:method},
      {status:'reserved',payment_status:'paid',payment_method:method}
    ]};
    assert.equal(paymentView(order).refund,true);
    assert.equal(ticketView(order.tickets[0],order).label,'Dibatalkan');
    assert.equal(ticketView(order.tickets[1],order).label,'Siap diperiksa supir');
    assert.equal(paymentView(order).canPay,false);
  }
});

test('payment UI keeps pending online tickets unpaid and blocks expired or late payments', () => {
  const order = {payment:{status:'pending'},tickets:[{payment_method:'midtrans',payment_status:'pending',status:'reserved'}]};
  assert.equal(paymentView(order).allPaid,false);
  assert.equal(paymentView(order).canPay,true);
  assert.equal(ticketView(order.tickets[0],order).label,'Menunggu pembayaran');
  order.payment.status='paid'; order.tickets[0].payment_status='paid';
  assert.equal(paymentView(order).usable,true);
  order.payment.needs_refund=true;
  assert.equal(paymentView(order).canPay,false);
  assert.equal(paymentView(order).usable,false);
  assert.equal(ticketView(order.tickets[0],order).label,'Tidak dapat digunakan');
});

test('cash group summary is not fully paid after only one ticket is paid', () => {
  const order = {tickets:[{payment_method:'cash',payment_status:'paid',status:'boarded'},{payment_method:'cash',payment_status:'pending',status:'reserved'}]};
  assert.equal(paymentView(order).state,'partial');
  assert.equal(paymentView(order).allPaid,false);
  assert.equal(ticketView(order.tickets[0],order).label,'Sudah naik');
  assert.equal(ticketView(order.tickets[1],order).label,'Bayar saat naik');
  order.tickets[1].payment_status='paid';
  assert.equal(paymentView(order).state,'paid');
});

test('failed and unknown online statuses never authorize boarding in the UI', () => {
  for (const state of ['failed','cancelled','expired','refunded','review','unknown','initializing']) {
    const order={payment:{status:state},tickets:[{payment_method:'midtrans',payment_status:state,status:'reserved'}]};
    assert.equal(paymentView(order).usable,false);
    if (['review','unknown','initializing'].includes(state)) assert.equal(paymentView(order).canPay,false);
  }
});

const now = new Date("2026-11-27T13:00:00Z");
const trip = { from: "Terminal Bulupitu", to: "Terminal Bukateja" };
const validCard = { name: "kartu-contoh.png", type: "image/png", size: 1200 };
const draft = () => createTicketDraft({ name: "Penumpang Uji", trip }, now);
const feedbackDraft = () => ({ topic:'fasilitas', location:'Terminal Bulupitu', incident_at:'2026-11-27T19:30', urgency:'standar', details:'Papan informasi rusak di area tunggu.', contact:'' });

test('reports preserve location, WIB time, urgency and optional contact in the existing API contract', () => {
  const payload = buildFeedbackPayload({ ...feedbackDraft(), urgency:'mendesak', contact:'operator@example.test' }, now);
  assert.equal(payload.category, 'Keluhan');
  assert.deepEqual(Object.keys(payload).sort(), ['category','message','subject']);
  for (const text of ['Terminal Bulupitu','2026-11-27 19:30','Mendesak','operator@example.test','Papan informasi rusak']) assert.ok(payload.message.includes(text));
  assert.equal(buildFeedbackPayload({ ...feedbackDraft(), topic:'barang' }, now).category, 'Lainnya');
  assert.match(buildFeedbackPayload(feedbackDraft(), now).message, /Tidak dicantumkan/);
});

test('reports reject impossible or future WIB dates and invalid contact details', () => {
  assert.equal(wibDateTimeInput(new Date('2026-11-27T18:04:00Z')), '2026-11-28T01:04');
  for (const incident_at of ['2026-02-30T12:00','2026-11-28T12:00','invalid']) assert.ok(validateFeedbackDraft({ ...feedbackDraft(), incident_at }, now).incident_at);
  assert.ok(validateFeedbackDraft({ ...feedbackDraft(), contact:'not an email' }, now).contact);
  assert.deepEqual(validateFeedbackDraft({ ...feedbackDraft(), contact:'+62 812-3456-7890' }, now), {});
  assert.throws(() => buildFeedbackPayload({ ...feedbackDraft(), location:'' }, now), /lokasi/);
});

test('rich report payloads stay within backend text limits and photo previews reject unsafe files', () => {
  const payload = buildFeedbackPayload({ ...feedbackDraft(), location:'A'.repeat(200), details:'B'.repeat(4000) }, now);
  assert.ok([...payload.subject].length <= 150);
  assert.ok([...payload.message].length <= 5000);
  assert.ok(evidenceError({ name:'file.svg', type:'image/svg+xml', size:1024 }));
  assert.ok(evidenceError({ name:'file.png', type:'image/png', size:6*1024*1024 }));
  assert.ok(evidenceError({ name:'file.png', type:'image/png', size:0 }));
  assert.equal(evidenceError({ name:'foto.webp', type:'image/webp', size:1200 }), '');
});

const stationRoutes = [
  { id: 'route-db-17', stops: ['Terminal A', 'Halte B', 'Terminal C'] },
  { id: 'route-db-92', stops: ['Terminal C', 'Halte D', 'Terminal A'] }
];

test('station arrivals support database route IDs and exclude passed or finished trips', () => {
  const buses = [
    { id: 'a', code: 'A', direction: 'route-db-17', stopPosition: 1.5 },
    { id: 'b', code: 'B', direction: 'route-db-17', stopPosition: .5 },
    { id: 'c', code: 'C', direction: 'route-db-17', stopPosition: 0, movement: 'finished' },
    { id: 'd', code: 'D', direction: 'unknown', stopPosition: 0 }
  ];
  assert.deepEqual(incomingBuses(buses, 'Halte B', stationRoutes, true).map(row => row.bus.id), ['b']);
  assert.equal(locateBus(buses[3], stationRoutes), null);
  assert.equal(locateBus({ ...buses[0], stopPosition: null }, stationRoutes), null);
  assert.equal(locateBus({ ...buses[0], stopPosition: 99 }, stationRoutes).percent, 100);
});

test('live station ETA uses operator data and never substitutes demo estimates', () => {
  const bus = { direction: 'route-db-17', stopPosition: 0, movement: 'at_stop' };
  assert.equal(stationArrival(bus, 1, stationRoutes).minutes, null);
  assert.equal(stationArrival(bus, 0, stationRoutes).state, 'arrived');
  assert.equal(stationArrival({ ...bus, movement: 'en_route' }, 0, stationRoutes).state, 'passed');
  assert.equal(stationArrival({ ...bus, arrivalByStop: { 1: { state: 'approaching', minutes: 7 } } }, 1, stationRoutes).minutes, 7);
  assert.equal(stationArrival(bus, 1, stationRoutes, true).minutes, 2);
});

test('booking from an end terminal finds the valid departure direction and later destinations', () => {
  const booking = stationBooking(stationRoutes, 'Terminal C', 'route-db-17', 'Terminal C');
  assert.equal(booking.route.id, 'route-db-92');
  assert.equal(booking.to, 'Terminal A');
  assert.deepEqual(booking.destinations, ['Halte D', 'Terminal A']);
  assert.equal(stationBooking(stationRoutes, 'Missing station', 'route-db-17'), null);
});

test("departure dates follow WIB and skip today's finished demo schedule", () => {
  assert.equal(todayWib(new Date("2026-11-27T18:00:00Z")), "2026-11-28");
  assert.equal(draft().date, "2026-11-28");
  assert.equal(departureIsPast("2026-11-28", "06:00", now), false);
  assert.equal(departureIsPast("2027-02-30", "06:00", now), true);
  assert.equal(departureIsPast("2026-11-27", "15:00", now), true);
});

test("group booking accepts named companions, max five people", () => {
  const record = { ...draft(), companions: [{ id: "friend", name: "Teman Uji", file: null }] };
  assert.deepEqual(validateTicketDraft(record, "pelajar", now), {});
  assert.deepEqual(validateTicketDraft(record, "umum", now), {});
  record.companions[0].file = validCard;
  assert.deepEqual(validateTicketDraft(record, "pelajar", now), {});
  record.companions = Array.from({ length: 5 }, () => ({ name: "Teman", file: validCard }));
  assert.match(validateTicketDraft(record, "pelajar", now).quantity, /5 tiket/);
});

test("invalid file types, empty files and oversized cards cannot pass client checks", () => {
  assert.equal(cardFileError(validCard), "");
  assert.ok(cardFileError({ ...validCard, type: "application/javascript" }));
  assert.ok(cardFileError({ ...validCard, name: "kartu.svg" }));
  assert.ok(cardFileError({ ...validCard, size: 0 }));
  assert.ok(cardFileError({ ...validCard, size: 5 * 1024 * 1024 + 1 }));
});

test("same-stop and reversed same-direction bookings are rejected", () => {
  assert.ok(validateTicketDraft({ ...draft(), to: trip.from }, "umum", now).route);
  assert.ok(validateTicketDraft({ ...draft(), from: "Depo Pelita", to: "SPBU Candimas" }, "umum", now).route);
});

test("student group total charges general fare for companions", () => {
  const record = { ...draft(), companions: [{ name: "Teman", file: validCard }] };
  const order = createTicketOrder(record, "pelajar");
  assert.equal(order.total, 6000);
  assert.equal(order.status, "reserved");
  assert.equal(order.passengers[1].category, "umum");
  assert.equal(order.passengers[1].fare, 4000);
  const fleet = createDemoFleet();
  const before = structuredClone(fleet);
  createTicketOrder(record, "umum");
  assert.deepEqual(fleet, before, "a reservation must not add onboard passengers");
});

test("map booking rejects passed stops, full buses and oversized groups", () => {
  const fleet = createDemoFleet();
  const bus = fleet.find(item => item.id === "4");
  const quote = props => ticketQuote({ bus, from: "Terminal Jompo", to: "Terminal Bukateja", quantity: 1, category: "umum", ...props });
  assert.equal(quote({}).eligible, true);
  assert.equal(quote({ from: "SPBU Candimas" }).eligible, false);
  assert.equal(quote({ quantity: 6 }).eligible, false);
  assert.equal(quote({ bus: { ...bus, passengers: bus.capacity } }).eligible, false);
  const advanced = advanceDemoFleet([{ ...bus, stopPosition: 22.95 }])[0];
  assert.equal(advanced.stopPosition, 23);
  assert.equal(bus.stopPosition, 6.35);
});

const apiRecord = { id: "vehicle-a", number: "21", code: "TJ-21", direction: "bukateja", currentStopIndex: 6,
  passengers: 22, capacity: 40, movement: "at_stop", reportedAt: "2026-11-27T12:30:00Z",
  arrivals: [{ stopIndex: 8, state: "approaching", minutes: 4 }] };

test("driver reports do not invent an ETA when the server did not supply one", () => {
  const [bus] = normalizeFleetSnapshot({ buses: [apiRecord] });
  assert.equal(arrivalAt(bus, 6).state, "arrived");
  assert.equal(arrivalAt(bus, 5).state, "passed");
  assert.equal(arrivalAt(bus, 8).minutes, 4);
  assert.equal(arrivalAt(bus, 7).state, "unavailable");
  assert.equal(bus.id, "vehicle-a");
  assert.deepEqual(normalizeFleetSnapshot({ buses: [] }), []);
});

test("invalid API snapshots cannot silently render impossible passenger counts", () => {
  assert.throws(() => normalizeFleetSnapshot({ buses: [{ ...apiRecord, passengers: 41 }] }));
  assert.throws(() => normalizeFleetSnapshot({ buses: [apiRecord, apiRecord] }));
  assert.throws(() => normalizeFleetSnapshot({ buses: [{ ...apiRecord, currentStopIndex: 99 }] }));
});

test("API client sends JSON and abort signal, unwraps data and reports server failures", async () => {
  let request;
  const signal = new AbortController().signal;
  const client = createApiClient({ baseURL: "https://api.example.test/api/", fetchImpl: async (url, options) => {
    request = { url, ...options };
    return { ok: true, status: 200, json: async () => ({ data: { buses: [apiRecord] } }) };
  } });
  const api = createSmartStopApi(client);
  assert.equal((await api.fleet.snapshot(signal)).buses.length, 1);
  assert.equal(request.url, "https://api.example.test/api/armada");
  assert.equal(request.signal, signal);
  await api.driver.reportStatus({ tripId: "trip-a", stopIndex: 6, movement: "at_stop", eventId: "unique-event" });
  assert.equal(request.credentials, "include");
  assert.equal(JSON.parse(request.body).tripId, "trip-a");
  const failing = createApiClient({ fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ message: "Akses ditolak" }) }) });
  await assert.rejects(failing.request("admin/akun"), error => error instanceof ApiError && error.status === 403);
});
