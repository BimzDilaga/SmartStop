import { initSite } from './modules/site.js';
import { initTracking } from './modules/tracking.js';
import { initTickets } from './modules/tickets.js';
import { initAccount } from './modules/account.js';
import { initAdmin } from './modules/admin.js';
import { initStationMap } from './modules/station-map.js';
import { initReports } from './modules/reports.js';

import { initLiveTickets } from './modules/liveTickets.js';
import { initLiveCheckout } from './modules/liveCheckout.js';

initLiveTickets();
initLiveCheckout();
initSite();
initTracking();
initStationMap();
initReports();
initTickets();
initAccount();
initAdmin();
