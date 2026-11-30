import { BusyBarAppClient } from "@busy-app/busy-lib";

/**
 * Shared device client, for the standalone request functions. The app
 * client has no request timeout: the firmware cannot cancel a request.
 */
export const device = new BusyBarAppClient({ addr: __BUSY_ADDR__ });
