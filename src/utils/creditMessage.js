// The one message every blocked action shows (backend services/wallet/guard.js MSG).
export const CREDIT_LIMIT_MESSAGE = 'Credit limit reached, contact admin to add funds.';
// A 402 with code CREDIT_LIMIT is the backend refusing a paid action because nothing is left to spend.
export const isCreditLimit = (error) => error?.response?.status === 402 && error?.response?.data?.code === 'CREDIT_LIMIT';
// Message for a blocked action, or null when the error is something else.
export const creditMessage = (error) => (isCreditLimit(error) ? (error.response.data.error || CREDIT_LIMIT_MESSAGE) : null);
// Drop-in for the usual err.response.data.error || fallback: a credit refusal gets the clear message first.
export const errorOrCredit = (error, fallback) => creditMessage(error) || error?.response?.data?.error || error?.response?.data?.message || fallback;