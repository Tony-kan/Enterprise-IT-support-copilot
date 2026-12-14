/** Identifies the signed-in browser's server-side session. Never holds a token. */
export const SESSION_COOKIE = "relay_session";

/** Ties the sign-in callback to the browser that started it. Lives ten minutes. */
export const LOGIN_COOKIE = "relay_login";
