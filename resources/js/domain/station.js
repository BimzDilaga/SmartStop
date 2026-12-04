// Route IDs come from Laravel. Positions are driver-confirmed stop indexes, not GPS.
export function locateBus(bus, directions) {
  const route = directions.find(item => String(item.id) === String(bus?.direction));
  if (!route?.stops?.length || bus?.stopPosition == null || !Number.isFinite(Number(bus.stopPosition))) return null;
  const position = Math.max(0, Math.min(route.stops.length - 1, Number(bus.stopPosition)));
  const last = Math.floor(position), next = Math.min(last + 1, route.stops.length - 1);
  return { route, position, last, next, lastName: route.stops[last], nextName: route.stops[next], percent: route.stops.length > 1 ? position / (route.stops.length - 1) * 100 : 0 };
}

export function stationArrival(bus, stopIndex, directions, demo = false) {
  const position = locateBus(bus, directions);
  if (!position || stopIndex < 0) return { state: 'unavailable', minutes: null, label: 'Halte tidak dilalui' };
  const distance = stopIndex - position.position;
  if (distance < -.15 || (!demo && distance === 0 && bus.movement === 'en_route')) return { state: 'passed', minutes: null, label: 'Sudah melewati halte' };
  if (demo) {
    const minutes = Math.max(0, Math.ceil(distance * 1.8));
    return { state: minutes ? 'approaching' : 'arrived', minutes, label: minutes ? `± ${minutes} menit` : 'Tiba di halte' };
  }
  if (distance === 0 && bus.movement === 'at_stop') return { state: 'arrived', minutes: 0, label: 'Tiba di halte' };
  const estimate = bus.arrivalByStop?.[stopIndex];
  if (estimate?.state === 'approaching' && Number.isInteger(estimate.minutes) && estimate.minutes > 0) return { state: 'approaching', minutes: estimate.minutes, label: `± ${estimate.minutes} menit` };
  return { state: 'unavailable', minutes: null, label: 'Estimasi belum tersedia' };
}

export function incomingBuses(fleet, stopName, directions, demo = false) {
  return fleet.flatMap(bus => {
    const position = locateBus(bus, directions);
    const index = position?.route.stops.indexOf(stopName) ?? -1;
    if (index < 0 || bus.movement === 'finished') return [];
    const arrival = stationArrival(bus, index, directions, demo);
    return arrival.state === 'passed' ? [] : [{ bus, position, arrival, index }];
  }).sort((a, b) => (a.arrival.minutes ?? Infinity) - (b.arrival.minutes ?? Infinity) || String(a.bus.code).localeCompare(String(b.bus.code)));
}

export function stationBooking(directions, from, preferredDirection, target) {
  const route = directions.find(item => String(item.id) === String(preferredDirection) && item.stops.includes(from) && item.stops.indexOf(from) < item.stops.length - 1)
    || directions.find(item => item.stops.includes(from) && item.stops.indexOf(from) < item.stops.length - 1);
  if (!route) return null;
  const destinations = route.stops.slice(route.stops.indexOf(from) + 1);
  return { route, from, to: destinations.includes(target) ? target : destinations.at(-1), destinations };
}
