import { initSite } from './modules/site.js';
import { initTracking } from './modules/tracking.js';
import { initTickets } from './modules/tickets.js';
import { initAccount } from './modules/account.js';
import { initAdmin } from './modules/admin.js';

import { initLiveTickets } from './modules/liveTickets.js';

initLiveTickets();
initSite();
initTracking();
initTickets();
initAccount();
initAdmin();
