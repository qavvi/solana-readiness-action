// Only the verified configuration bit distinguishes an explicit zero limit
// from the SDK's zero default. Classic transactions have no configuration.
export function exceedsSignedComputeLimit({ config }, { execution, computeUnitsConsumed }) {
  return execution === "success" && computeUnitsConsumed != null &&
    (config?.mask & 4) !== 0 && computeUnitsConsumed > config.computeUnitLimit;
}

// The pinned SDK exposes the signed limit but omits the RPC byte count from replay.
export function checkedLoadedAccountsDataSize({ config }, { execution }, meta) {
  const bytes = Object.hasOwn(meta, "loadedAccountsDataSize") ? meta.loadedAccountsDataSize : null;
  if (bytes === null) return null;
  if (!Number.isInteger(bytes) || bytes < 0 || Object.is(bytes, -0) || bytes > 0xffff_ffff) throw Error();
  if (execution === "success" && (config?.mask & 8) !== 0 && bytes > config.loadedAccountsDataSizeLimit)
    throw Error();
  return bytes;
}
