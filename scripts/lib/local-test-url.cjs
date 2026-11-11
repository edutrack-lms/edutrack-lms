// Validate the same connection string that will be passed to node-postgres.
// URI query parameters can override host/database/options in the driver.
function localTestUrl(value, code = 'ISOLATED_TEST_CONFIG_REQUIRED') {
  try {
    const url = new URL(value);
    const database = decodeURIComponent(url.pathname.slice(1));
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.search || url.hash ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        !/^[a-z0-9_]*(?:test|qa)[a-z0-9_]*$/i.test(database)) throw new Error();
    return url;
  } catch {
    const error = new Error(code);
    error.code = code;
    throw error;
  }
}
module.exports = { localTestUrl };
