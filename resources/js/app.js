import { initSite } from './modules/site.js';
import { initTracking } from './modules/tracking.js';
import { initTickets } from './modules/tickets.js';
import { initAccount } from './modules/account.js';
import { initAdmin } from './modules/admin.js';
import { initStationMap } from './modules/station-map.js';

initSite();
initTracking();
initStationMap();
initTickets();
initAccount();
initAdmin();
