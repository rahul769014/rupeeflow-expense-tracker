async function verifyCsrfEndpoint(url, fetchImpl = globalThis.fetch) {
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload?.success === true && typeof payload?.data?.csrfToken === 'string' &&
      /^[a-f0-9]{64}$/i.test(payload.data.csrfToken);
  } catch {
    return false;
  }
}
module.exports = { verifyCsrfEndpoint };
