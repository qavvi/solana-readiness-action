// Only the verified configuration bit distinguishes an explicit zero limit
// from the SDK's zero default. Classic transactions have no configuration.
export function exceedsSignedComputeLimit({ config }, { execution, computeUnitsConsumed }) {
  return execution === "success" && computeUnitsConsumed != null &&
    (config?.mask & 4) !== 0 && computeUnitsConsumed > config.computeUnitLimit;
}
