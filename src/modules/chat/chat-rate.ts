/**
 * Limits of chat routes, counted per signed-in account: a whole hospital behind one
 * address must not share one allowance. Short windows allow a burst and stop only
 * what no person could produce (a looping client, a stolen session).
 */
const perAccount = (limit: number) => ({
  default: {
    limit,
    ttl: 10_000,
    getTracker: (req: Record<string, any>) => `account:${req.user?.userId ?? req.ip}`,
  },
});

/** Ten messages a second. */
export const CHAT_SEND_LIMIT = perAccount(100);
/** Reading and read receipts. */
export const CHAT_SYNC_LIMIT = perAccount(300);
