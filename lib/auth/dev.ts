/** Local UI preview only. Never enable this in production. */
export function isDevAuthBypass() {
  return process.env.NODE_ENV === "development" && process.env.EIGHTSQUARE_DEV_BYPASS_AUTH === "true";
}
