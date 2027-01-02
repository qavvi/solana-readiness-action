// Only the verified configuration bit distinguishes an explicit zero limit
// from the SDK's zero default. Classic transactions have no configuration.
export function exceedsSignedComputeLimit({ config }, { execution, computeUnitsConsumed }) {
  return execution === "success" && computeUnitsConsumed != null &&
    (config?.mask & 4) !== 0 && computeUnitsConsumed > config.computeUnitLimit;
}

// Always validate the provider's byte count. Only a successful replay has
// to fit a signed limit, which callers supply from the verified wire.
export function checkedLoadedAccountsDataSize(meta, config) {
  const bytes = Object.hasOwn(meta, "loadedAccountsDataSize") ? meta.loadedAccountsDataSize : null;
  if (bytes === null) return null;
  if (!Number.isInteger(bytes) || bytes < 0 || Object.is(bytes, -0) || bytes > 0xffff_ffff) throw Error();
  if ((config?.mask & 8) !== 0 && bytes > config.loadedAccountsDataSizeLimit)
    throw Error();
  return bytes;
}
