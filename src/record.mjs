// Preserve exact transaction numbers in both the root and migration actions.
const integerFields = new Set([
  "version", "slot", "transactionIndex", "fee", "computeUnitsConsumed", "loadedAccountsDataSize",
  "accountIndex", "decimals", "index", "programIdIndex", "stackHeight",
]);
const integerArrays = new Set(["preBalances", "postBalances", "accounts"]);

// Every unquoted colon in valid JSON introduces one object member. Bound
// nesting before the reviver runs, then compare with the surviving keys.
function countMembers(text) {
  let members = 0;
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ":") members++;
    else if (c === "{" || c === "[") {
      if (++depth > 32) throw Error();
    } else if (c === "}" || c === "]") depth--;
  }
  return members;
}

export function parseRecord(raw) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  let members = countMembers(text);
  const inexactArrays = new WeakSet();
  const record = JSON.parse(text, function (key, value, context) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      members -= Object.keys(value).length;
    }
    // A fractional token can round to an integer. Check the original spelling
    // for transaction metadata without banning fractional SPL display amounts.
    if (typeof value === "number" &&
        (!Number.isSafeInteger(value) || value < 0 || context.source !== String(value))) {
      if (!Number.isFinite(value) || integerFields.has(key)) throw Error();
      // Array elements are visited before the reviver sees the array's name.
      if (Array.isArray(this)) inexactArrays.add(this);
    }
    if (integerArrays.has(key) && inexactArrays.has(value)) throw Error();
    return value;
  });
  // JSON.parse collapses duplicate names, including escaped aliases.
  if (members !== 0 || !record || typeof record !== "object" || Array.isArray(record) ||
      ["jsonrpc", "result", "error"].some(key => Object.hasOwn(record, key))) throw Error();
  return record;
}
