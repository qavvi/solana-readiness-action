// src/index.mjs
import { appendFileSync } from "node:fs";

// node_modules/base-x/src/esm/index.js
function base(ALPHABET2) {
  if (ALPHABET2.length >= 255) {
    throw new TypeError("Alphabet too long");
  }
  const BASE_MAP = new Uint8Array(256);
  for (let j = 0; j < BASE_MAP.length; j++) {
    BASE_MAP[j] = 255;
  }
  for (let i = 0; i < ALPHABET2.length; i++) {
    const x = ALPHABET2.charAt(i);
    const xc = x.charCodeAt(0);
    if (BASE_MAP[xc] !== 255) {
      throw new TypeError(x + " is ambiguous");
    }
    BASE_MAP[xc] = i;
  }
  const BASE = ALPHABET2.length;
  const LEADER = ALPHABET2.charAt(0);
  const FACTOR = Math.log(BASE) / Math.log(256);
  const iFACTOR = Math.log(256) / Math.log(BASE);
  function encode2(source) {
    if (source instanceof Uint8Array) {
    } else if (ArrayBuffer.isView(source)) {
      source = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    } else if (Array.isArray(source)) {
      source = Uint8Array.from(source);
    }
    if (!(source instanceof Uint8Array)) {
      throw new TypeError("Expected Uint8Array");
    }
    if (source.length === 0) {
      return "";
    }
    let zeroes = 0;
    let length = 0;
    let pbegin = 0;
    const pend = source.length;
    while (pbegin !== pend && source[pbegin] === 0) {
      pbegin++;
      zeroes++;
    }
    const size2 = (pend - pbegin) * iFACTOR + 1 >>> 0;
    const b58 = new Uint8Array(size2);
    while (pbegin !== pend) {
      let carry = source[pbegin];
      let i = 0;
      for (let it1 = size2 - 1; (carry !== 0 || i < length) && it1 !== -1; it1--, i++) {
        carry += 256 * b58[it1] >>> 0;
        b58[it1] = carry % BASE >>> 0;
        carry = carry / BASE >>> 0;
      }
      if (carry !== 0) {
        throw new Error("Non-zero carry");
      }
      length = i;
      pbegin++;
    }
    let it2 = size2 - length;
    while (it2 !== size2 && b58[it2] === 0) {
      it2++;
    }
    let str = LEADER.repeat(zeroes);
    for (; it2 < size2; ++it2) {
      str += ALPHABET2.charAt(b58[it2]);
    }
    return str;
  }
  function decodeUnsafe(source) {
    if (typeof source !== "string") {
      throw new TypeError("Expected String");
    }
    if (source.length === 0) {
      return new Uint8Array();
    }
    let psz = 0;
    let zeroes = 0;
    let length = 0;
    while (source[psz] === LEADER) {
      zeroes++;
      psz++;
    }
    const size2 = (source.length - psz) * FACTOR + 1 >>> 0;
    const b256 = new Uint8Array(size2);
    while (psz < source.length) {
      const charCode = source.charCodeAt(psz);
      if (charCode > 255) {
        return;
      }
      let carry = BASE_MAP[charCode];
      if (carry === 255) {
        return;
      }
      let i = 0;
      for (let it3 = size2 - 1; (carry !== 0 || i < length) && it3 !== -1; it3--, i++) {
        carry += BASE * b256[it3] >>> 0;
        b256[it3] = carry % 256 >>> 0;
        carry = carry / 256 >>> 0;
      }
      if (carry !== 0) {
        throw new Error("Non-zero carry");
      }
      length = i;
      psz++;
    }
    let it4 = size2 - length;
    while (it4 !== size2 && b256[it4] === 0) {
      it4++;
    }
    const vch = new Uint8Array(zeroes + (size2 - it4));
    let j = zeroes;
    while (it4 !== size2) {
      vch[j++] = b256[it4++];
    }
    return vch;
  }
  function decode(string) {
    const buffer = decodeUnsafe(string);
    if (buffer) {
      return buffer;
    }
    throw new Error("Non-base" + BASE + " character");
  }
  return {
    encode: encode2,
    decodeUnsafe,
    decode
  };
}
var esm_default = base;

// node_modules/bs58/src/esm/index.js
var ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
var esm_default2 = esm_default(ALPHABET);

// node_modules/@noble/curves/node_modules/@noble/hashes/esm/cryptoNode.js
import * as nc from "node:crypto";
var crypto2 = nc && typeof nc === "object" && "webcrypto" in nc ? nc.webcrypto : nc && typeof nc === "object" && "randomBytes" in nc ? nc : void 0;

// node_modules/@noble/curves/node_modules/@noble/hashes/esm/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array";
}
function anumber(n) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new Error("positive integer expected, got " + n);
}
function abytes(b, ...lengths) {
  if (!isBytes(b))
    throw new Error("Uint8Array expected");
  if (lengths.length > 0 && !lengths.includes(b.length))
    throw new Error("Uint8Array expected of length " + lengths + ", got length=" + b.length);
}
function aexists(instance, checkFinished = true) {
  if (instance.destroyed)
    throw new Error("Hash instance has been destroyed");
  if (checkFinished && instance.finished)
    throw new Error("Hash#digest() has already been called");
}
function aoutput(out, instance) {
  abytes(out);
  const min = instance.outputLen;
  if (out.length < min) {
    throw new Error("digestInto() expects output buffer of length at least " + min);
  }
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
var hasHexBuiltin = /* @__PURE__ */ (() => (
  // @ts-ignore
  typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
))();
var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function bytesToHex(bytes) {
  abytes(bytes);
  if (hasHexBuiltin)
    return bytes.toHex();
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += hexes[bytes[i]];
  }
  return hex;
}
var asciis = { _0: 48, _9: 57, A: 65, F: 70, a: 97, f: 102 };
function asciiToBase16(ch) {
  if (ch >= asciis._0 && ch <= asciis._9)
    return ch - asciis._0;
  if (ch >= asciis.A && ch <= asciis.F)
    return ch - (asciis.A - 10);
  if (ch >= asciis.a && ch <= asciis.f)
    return ch - (asciis.a - 10);
  return;
}
function hexToBytes(hex) {
  if (typeof hex !== "string")
    throw new Error("hex string expected, got " + typeof hex);
  if (hasHexBuiltin)
    return Uint8Array.fromHex(hex);
  const hl = hex.length;
  const al = hl / 2;
  if (hl % 2)
    throw new Error("hex string expected, got unpadded hex of length " + hl);
  const array = new Uint8Array(al);
  for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
    const n1 = asciiToBase16(hex.charCodeAt(hi));
    const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
    if (n1 === void 0 || n2 === void 0) {
      const char = hex[hi] + hex[hi + 1];
      throw new Error('hex string expected, got non-hex character "' + char + '" at index ' + hi);
    }
    array[ai] = n1 * 16 + n2;
  }
  return array;
}
function utf8ToBytes(str) {
  if (typeof str !== "string")
    throw new Error("string expected");
  return new Uint8Array(new TextEncoder().encode(str));
}
function toBytes(data) {
  if (typeof data === "string")
    data = utf8ToBytes(data);
  abytes(data);
  return data;
}
function concatBytes(...arrays) {
  let sum = 0;
  for (let i = 0; i < arrays.length; i++) {
    const a = arrays[i];
    abytes(a);
    sum += a.length;
  }
  const res = new Uint8Array(sum);
  for (let i = 0, pad = 0; i < arrays.length; i++) {
    const a = arrays[i];
    res.set(a, pad);
    pad += a.length;
  }
  return res;
}
var Hash = class {
};
function createHasher(hashCons) {
  const hashC = (msg) => hashCons().update(toBytes(msg)).digest();
  const tmp = hashCons();
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.create = () => hashCons();
  return hashC;
}
function randomBytes(bytesLength = 32) {
  if (crypto2 && typeof crypto2.getRandomValues === "function") {
    return crypto2.getRandomValues(new Uint8Array(bytesLength));
  }
  if (crypto2 && typeof crypto2.randomBytes === "function") {
    return Uint8Array.from(crypto2.randomBytes(bytesLength));
  }
  throw new Error("crypto.getRandomValues must be defined");
}

// node_modules/@noble/curves/node_modules/@noble/hashes/esm/_md.js
function setBigUint64(view, byteOffset, value, isLE2) {
  if (typeof view.setBigUint64 === "function")
    return view.setBigUint64(byteOffset, value, isLE2);
  const _32n3 = BigInt(32);
  const _u32_max = BigInt(4294967295);
  const wh = Number(value >> _32n3 & _u32_max);
  const wl = Number(value & _u32_max);
  const h = isLE2 ? 4 : 0;
  const l = isLE2 ? 0 : 4;
  view.setUint32(byteOffset + h, wh, isLE2);
  view.setUint32(byteOffset + l, wl, isLE2);
}
var HashMD = class extends Hash {
  constructor(blockLen, outputLen, padOffset, isLE2) {
    super();
    this.finished = false;
    this.length = 0;
    this.pos = 0;
    this.destroyed = false;
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE2;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView(this.buffer);
  }
  update(data) {
    aexists(this);
    data = toBytes(data);
    abytes(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        const dataView = createView(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        continue;
      }
      buffer.set(data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
      }
    }
    this.length += data.length;
    this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE: isLE2 } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    clean(this.buffer.subarray(pos));
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      pos = 0;
    }
    for (let i = pos; i < blockLen; i++)
      buffer[i] = 0;
    setBigUint64(view, blockLen - 8, BigInt(this.length * 8), isLE2);
    this.process(view, 0);
    const oview = createView(out);
    const len = this.outputLen;
    if (len % 4)
      throw new Error("_sha2: outputLen should be aligned to 32bit");
    const outLen = len / 4;
    const state = this.get();
    if (outLen > state.length)
      throw new Error("_sha2: outputLen bigger than state");
    for (let i = 0; i < outLen; i++)
      oview.setUint32(4 * i, state[i], isLE2);
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneInto(to) {
    to || (to = new this.constructor());
    to.set(...this.get());
    const { blockLen, buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (length % blockLen)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
var SHA512_IV = /* @__PURE__ */ Uint32Array.from([
  1779033703,
  4089235720,
  3144134277,
  2227873595,
  1013904242,
  4271175723,
  2773480762,
  1595750129,
  1359893119,
  2917565137,
  2600822924,
  725511199,
  528734635,
  4215389547,
  1541459225,
  327033209
]);

// node_modules/@noble/curves/node_modules/@noble/hashes/esm/_u64.js
var U32_MASK64 = /* @__PURE__ */ BigInt(2 ** 32 - 1);
var _32n = /* @__PURE__ */ BigInt(32);
function fromBig(n, le = false) {
  if (le)
    return { h: Number(n & U32_MASK64), l: Number(n >> _32n & U32_MASK64) };
  return { h: Number(n >> _32n & U32_MASK64) | 0, l: Number(n & U32_MASK64) | 0 };
}
function split(lst, le = false) {
  const len = lst.length;
  let Ah = new Uint32Array(len);
  let Al = new Uint32Array(len);
  for (let i = 0; i < len; i++) {
    const { h, l } = fromBig(lst[i], le);
    [Ah[i], Al[i]] = [h, l];
  }
  return [Ah, Al];
}
var shrSH = (h, _l, s) => h >>> s;
var shrSL = (h, l, s) => h << 32 - s | l >>> s;
var rotrSH = (h, l, s) => h >>> s | l << 32 - s;
var rotrSL = (h, l, s) => h << 32 - s | l >>> s;
var rotrBH = (h, l, s) => h << 64 - s | l >>> s - 32;
var rotrBL = (h, l, s) => h >>> s - 32 | l << 64 - s;
function add(Ah, Al, Bh, Bl) {
  const l = (Al >>> 0) + (Bl >>> 0);
  return { h: Ah + Bh + (l / 2 ** 32 | 0) | 0, l: l | 0 };
}
var add3L = (Al, Bl, Cl) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0);
var add3H = (low, Ah, Bh, Ch) => Ah + Bh + Ch + (low / 2 ** 32 | 0) | 0;
var add4L = (Al, Bl, Cl, Dl) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0) + (Dl >>> 0);
var add4H = (low, Ah, Bh, Ch, Dh) => Ah + Bh + Ch + Dh + (low / 2 ** 32 | 0) | 0;
var add5L = (Al, Bl, Cl, Dl, El) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0) + (Dl >>> 0) + (El >>> 0);
var add5H = (low, Ah, Bh, Ch, Dh, Eh) => Ah + Bh + Ch + Dh + Eh + (low / 2 ** 32 | 0) | 0;

// node_modules/@noble/curves/node_modules/@noble/hashes/esm/sha2.js
var K512 = /* @__PURE__ */ (() => split([
  "0x428a2f98d728ae22",
  "0x7137449123ef65cd",
  "0xb5c0fbcfec4d3b2f",
  "0xe9b5dba58189dbbc",
  "0x3956c25bf348b538",
  "0x59f111f1b605d019",
  "0x923f82a4af194f9b",
  "0xab1c5ed5da6d8118",
  "0xd807aa98a3030242",
  "0x12835b0145706fbe",
  "0x243185be4ee4b28c",
  "0x550c7dc3d5ffb4e2",
  "0x72be5d74f27b896f",
  "0x80deb1fe3b1696b1",
  "0x9bdc06a725c71235",
  "0xc19bf174cf692694",
  "0xe49b69c19ef14ad2",
  "0xefbe4786384f25e3",
  "0x0fc19dc68b8cd5b5",
  "0x240ca1cc77ac9c65",
  "0x2de92c6f592b0275",
  "0x4a7484aa6ea6e483",
  "0x5cb0a9dcbd41fbd4",
  "0x76f988da831153b5",
  "0x983e5152ee66dfab",
  "0xa831c66d2db43210",
  "0xb00327c898fb213f",
  "0xbf597fc7beef0ee4",
  "0xc6e00bf33da88fc2",
  "0xd5a79147930aa725",
  "0x06ca6351e003826f",
  "0x142929670a0e6e70",
  "0x27b70a8546d22ffc",
  "0x2e1b21385c26c926",
  "0x4d2c6dfc5ac42aed",
  "0x53380d139d95b3df",
  "0x650a73548baf63de",
  "0x766a0abb3c77b2a8",
  "0x81c2c92e47edaee6",
  "0x92722c851482353b",
  "0xa2bfe8a14cf10364",
  "0xa81a664bbc423001",
  "0xc24b8b70d0f89791",
  "0xc76c51a30654be30",
  "0xd192e819d6ef5218",
  "0xd69906245565a910",
  "0xf40e35855771202a",
  "0x106aa07032bbd1b8",
  "0x19a4c116b8d2d0c8",
  "0x1e376c085141ab53",
  "0x2748774cdf8eeb99",
  "0x34b0bcb5e19b48a8",
  "0x391c0cb3c5c95a63",
  "0x4ed8aa4ae3418acb",
  "0x5b9cca4f7763e373",
  "0x682e6ff3d6b2b8a3",
  "0x748f82ee5defb2fc",
  "0x78a5636f43172f60",
  "0x84c87814a1f0ab72",
  "0x8cc702081a6439ec",
  "0x90befffa23631e28",
  "0xa4506cebde82bde9",
  "0xbef9a3f7b2c67915",
  "0xc67178f2e372532b",
  "0xca273eceea26619c",
  "0xd186b8c721c0c207",
  "0xeada7dd6cde0eb1e",
  "0xf57d4f7fee6ed178",
  "0x06f067aa72176fba",
  "0x0a637dc5a2c898a6",
  "0x113f9804bef90dae",
  "0x1b710b35131c471b",
  "0x28db77f523047d84",
  "0x32caab7b40c72493",
  "0x3c9ebe0a15c9bebc",
  "0x431d67c49c100d4c",
  "0x4cc5d4becb3e42b6",
  "0x597f299cfc657e2a",
  "0x5fcb6fab3ad6faec",
  "0x6c44198c4a475817"
].map((n) => BigInt(n))))();
var SHA512_Kh = /* @__PURE__ */ (() => K512[0])();
var SHA512_Kl = /* @__PURE__ */ (() => K512[1])();
var SHA512_W_H = /* @__PURE__ */ new Uint32Array(80);
var SHA512_W_L = /* @__PURE__ */ new Uint32Array(80);
var SHA512 = class extends HashMD {
  constructor(outputLen = 64) {
    super(128, outputLen, 16, false);
    this.Ah = SHA512_IV[0] | 0;
    this.Al = SHA512_IV[1] | 0;
    this.Bh = SHA512_IV[2] | 0;
    this.Bl = SHA512_IV[3] | 0;
    this.Ch = SHA512_IV[4] | 0;
    this.Cl = SHA512_IV[5] | 0;
    this.Dh = SHA512_IV[6] | 0;
    this.Dl = SHA512_IV[7] | 0;
    this.Eh = SHA512_IV[8] | 0;
    this.El = SHA512_IV[9] | 0;
    this.Fh = SHA512_IV[10] | 0;
    this.Fl = SHA512_IV[11] | 0;
    this.Gh = SHA512_IV[12] | 0;
    this.Gl = SHA512_IV[13] | 0;
    this.Hh = SHA512_IV[14] | 0;
    this.Hl = SHA512_IV[15] | 0;
  }
  // prettier-ignore
  get() {
    const { Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl } = this;
    return [Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl];
  }
  // prettier-ignore
  set(Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl) {
    this.Ah = Ah | 0;
    this.Al = Al | 0;
    this.Bh = Bh | 0;
    this.Bl = Bl | 0;
    this.Ch = Ch | 0;
    this.Cl = Cl | 0;
    this.Dh = Dh | 0;
    this.Dl = Dl | 0;
    this.Eh = Eh | 0;
    this.El = El | 0;
    this.Fh = Fh | 0;
    this.Fl = Fl | 0;
    this.Gh = Gh | 0;
    this.Gl = Gl | 0;
    this.Hh = Hh | 0;
    this.Hl = Hl | 0;
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4) {
      SHA512_W_H[i] = view.getUint32(offset);
      SHA512_W_L[i] = view.getUint32(offset += 4);
    }
    for (let i = 16; i < 80; i++) {
      const W15h = SHA512_W_H[i - 15] | 0;
      const W15l = SHA512_W_L[i - 15] | 0;
      const s0h = rotrSH(W15h, W15l, 1) ^ rotrSH(W15h, W15l, 8) ^ shrSH(W15h, W15l, 7);
      const s0l = rotrSL(W15h, W15l, 1) ^ rotrSL(W15h, W15l, 8) ^ shrSL(W15h, W15l, 7);
      const W2h = SHA512_W_H[i - 2] | 0;
      const W2l = SHA512_W_L[i - 2] | 0;
      const s1h = rotrSH(W2h, W2l, 19) ^ rotrBH(W2h, W2l, 61) ^ shrSH(W2h, W2l, 6);
      const s1l = rotrSL(W2h, W2l, 19) ^ rotrBL(W2h, W2l, 61) ^ shrSL(W2h, W2l, 6);
      const SUMl = add4L(s0l, s1l, SHA512_W_L[i - 7], SHA512_W_L[i - 16]);
      const SUMh = add4H(SUMl, s0h, s1h, SHA512_W_H[i - 7], SHA512_W_H[i - 16]);
      SHA512_W_H[i] = SUMh | 0;
      SHA512_W_L[i] = SUMl | 0;
    }
    let { Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl } = this;
    for (let i = 0; i < 80; i++) {
      const sigma1h = rotrSH(Eh, El, 14) ^ rotrSH(Eh, El, 18) ^ rotrBH(Eh, El, 41);
      const sigma1l = rotrSL(Eh, El, 14) ^ rotrSL(Eh, El, 18) ^ rotrBL(Eh, El, 41);
      const CHIh = Eh & Fh ^ ~Eh & Gh;
      const CHIl = El & Fl ^ ~El & Gl;
      const T1ll = add5L(Hl, sigma1l, CHIl, SHA512_Kl[i], SHA512_W_L[i]);
      const T1h = add5H(T1ll, Hh, sigma1h, CHIh, SHA512_Kh[i], SHA512_W_H[i]);
      const T1l = T1ll | 0;
      const sigma0h = rotrSH(Ah, Al, 28) ^ rotrBH(Ah, Al, 34) ^ rotrBH(Ah, Al, 39);
      const sigma0l = rotrSL(Ah, Al, 28) ^ rotrBL(Ah, Al, 34) ^ rotrBL(Ah, Al, 39);
      const MAJh = Ah & Bh ^ Ah & Ch ^ Bh & Ch;
      const MAJl = Al & Bl ^ Al & Cl ^ Bl & Cl;
      Hh = Gh | 0;
      Hl = Gl | 0;
      Gh = Fh | 0;
      Gl = Fl | 0;
      Fh = Eh | 0;
      Fl = El | 0;
      ({ h: Eh, l: El } = add(Dh | 0, Dl | 0, T1h | 0, T1l | 0));
      Dh = Ch | 0;
      Dl = Cl | 0;
      Ch = Bh | 0;
      Cl = Bl | 0;
      Bh = Ah | 0;
      Bl = Al | 0;
      const All = add3L(T1l, sigma0l, MAJl);
      Ah = add3H(All, T1h, sigma0h, MAJh);
      Al = All | 0;
    }
    ({ h: Ah, l: Al } = add(this.Ah | 0, this.Al | 0, Ah | 0, Al | 0));
    ({ h: Bh, l: Bl } = add(this.Bh | 0, this.Bl | 0, Bh | 0, Bl | 0));
    ({ h: Ch, l: Cl } = add(this.Ch | 0, this.Cl | 0, Ch | 0, Cl | 0));
    ({ h: Dh, l: Dl } = add(this.Dh | 0, this.Dl | 0, Dh | 0, Dl | 0));
    ({ h: Eh, l: El } = add(this.Eh | 0, this.El | 0, Eh | 0, El | 0));
    ({ h: Fh, l: Fl } = add(this.Fh | 0, this.Fl | 0, Fh | 0, Fl | 0));
    ({ h: Gh, l: Gl } = add(this.Gh | 0, this.Gl | 0, Gh | 0, Gl | 0));
    ({ h: Hh, l: Hl } = add(this.Hh | 0, this.Hl | 0, Hh | 0, Hl | 0));
    this.set(Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl);
  }
  roundClean() {
    clean(SHA512_W_H, SHA512_W_L);
  }
  destroy() {
    clean(this.buffer);
    this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
};
var sha512 = /* @__PURE__ */ createHasher(() => new SHA512());

// node_modules/@noble/curves/esm/utils.js
var _0n = /* @__PURE__ */ BigInt(0);
var _1n = /* @__PURE__ */ BigInt(1);
function _abool2(value, title = "") {
  if (typeof value !== "boolean") {
    const prefix = title && `"${title}"`;
    throw new Error(prefix + "expected boolean, got type=" + typeof value);
  }
  return value;
}
function _abytes2(value, length, title = "") {
  const bytes = isBytes(value);
  const len = value?.length;
  const needsLen = length !== void 0;
  if (!bytes || needsLen && len !== length) {
    const prefix = title && `"${title}" `;
    const ofLen = needsLen ? ` of length ${length}` : "";
    const got = bytes ? `length=${len}` : `type=${typeof value}`;
    throw new Error(prefix + "expected Uint8Array" + ofLen + ", got " + got);
  }
  return value;
}
function hexToNumber(hex) {
  if (typeof hex !== "string")
    throw new Error("hex string expected, got " + typeof hex);
  return hex === "" ? _0n : BigInt("0x" + hex);
}
function bytesToNumberBE(bytes) {
  return hexToNumber(bytesToHex(bytes));
}
function bytesToNumberLE(bytes) {
  abytes(bytes);
  return hexToNumber(bytesToHex(Uint8Array.from(bytes).reverse()));
}
function numberToBytesBE(n, len) {
  return hexToBytes(n.toString(16).padStart(len * 2, "0"));
}
function numberToBytesLE(n, len) {
  return numberToBytesBE(n, len).reverse();
}
function ensureBytes(title, hex, expectedLength) {
  let res;
  if (typeof hex === "string") {
    try {
      res = hexToBytes(hex);
    } catch (e) {
      throw new Error(title + " must be hex string or Uint8Array, cause: " + e);
    }
  } else if (isBytes(hex)) {
    res = Uint8Array.from(hex);
  } else {
    throw new Error(title + " must be hex string or Uint8Array");
  }
  const len = res.length;
  if (typeof expectedLength === "number" && len !== expectedLength)
    throw new Error(title + " of length " + expectedLength + " expected, got " + len);
  return res;
}
function equalBytes(a, b) {
  if (a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++)
    diff |= a[i] ^ b[i];
  return diff === 0;
}
function copyBytes(bytes) {
  return Uint8Array.from(bytes);
}
var isPosBig = (n) => typeof n === "bigint" && _0n <= n;
function inRange(n, min, max) {
  return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
}
function aInRange(title, n, min, max) {
  if (!inRange(n, min, max))
    throw new Error("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
}
function bitLen(n) {
  let len;
  for (len = 0; n > _0n; n >>= _1n, len += 1)
    ;
  return len;
}
var bitMask = (n) => (_1n << BigInt(n)) - _1n;
function _validateObject(object, fields2, optFields = {}) {
  if (!object || typeof object !== "object")
    throw new Error("expected valid options object");
  function checkField(fieldName, expectedType, isOpt) {
    const val = object[fieldName];
    if (isOpt && val === void 0)
      return;
    const current = typeof val;
    if (current !== expectedType || val === null)
      throw new Error(`param "${fieldName}" is invalid: expected ${expectedType}, got ${current}`);
  }
  Object.entries(fields2).forEach(([k, v]) => checkField(k, v, false));
  Object.entries(optFields).forEach(([k, v]) => checkField(k, v, true));
}
var notImplemented = () => {
  throw new Error("not implemented");
};
function memoized(fn) {
  const map = /* @__PURE__ */ new WeakMap();
  return (arg, ...args) => {
    const val = map.get(arg);
    if (val !== void 0)
      return val;
    const computed = fn(arg, ...args);
    map.set(arg, computed);
    return computed;
  };
}

// node_modules/@noble/curves/esm/abstract/modular.js
var _0n2 = BigInt(0);
var _1n2 = BigInt(1);
var _2n = /* @__PURE__ */ BigInt(2);
var _3n = /* @__PURE__ */ BigInt(3);
var _4n = /* @__PURE__ */ BigInt(4);
var _5n = /* @__PURE__ */ BigInt(5);
var _7n = /* @__PURE__ */ BigInt(7);
var _8n = /* @__PURE__ */ BigInt(8);
var _9n = /* @__PURE__ */ BigInt(9);
var _16n = /* @__PURE__ */ BigInt(16);
function mod(a, b) {
  const result = a % b;
  return result >= _0n2 ? result : b + result;
}
function pow2(x, power, modulo) {
  let res = x;
  while (power-- > _0n2) {
    res *= res;
    res %= modulo;
  }
  return res;
}
function invert(number, modulo) {
  if (number === _0n2)
    throw new Error("invert: expected non-zero number");
  if (modulo <= _0n2)
    throw new Error("invert: expected positive modulus, got " + modulo);
  let a = mod(number, modulo);
  let b = modulo;
  let x = _0n2, y = _1n2, u = _1n2, v = _0n2;
  while (a !== _0n2) {
    const q = b / a;
    const r = b % a;
    const m = x - u * q;
    const n = y - v * q;
    b = a, a = r, x = u, y = v, u = m, v = n;
  }
  const gcd = b;
  if (gcd !== _1n2)
    throw new Error("invert: does not exist");
  return mod(x, modulo);
}
function assertIsSquare(Fp2, root, n) {
  if (!Fp2.eql(Fp2.sqr(root), n))
    throw new Error("Cannot find square root");
}
function sqrt3mod4(Fp2, n) {
  const p1div4 = (Fp2.ORDER + _1n2) / _4n;
  const root = Fp2.pow(n, p1div4);
  assertIsSquare(Fp2, root, n);
  return root;
}
function sqrt5mod8(Fp2, n) {
  const p5div8 = (Fp2.ORDER - _5n) / _8n;
  const n2 = Fp2.mul(n, _2n);
  const v = Fp2.pow(n2, p5div8);
  const nv = Fp2.mul(n, v);
  const i = Fp2.mul(Fp2.mul(nv, _2n), v);
  const root = Fp2.mul(nv, Fp2.sub(i, Fp2.ONE));
  assertIsSquare(Fp2, root, n);
  return root;
}
function sqrt9mod16(P) {
  const Fp_ = Field(P);
  const tn = tonelliShanks(P);
  const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
  const c2 = tn(Fp_, c1);
  const c3 = tn(Fp_, Fp_.neg(c1));
  const c4 = (P + _7n) / _16n;
  return (Fp2, n) => {
    let tv1 = Fp2.pow(n, c4);
    let tv2 = Fp2.mul(tv1, c1);
    const tv3 = Fp2.mul(tv1, c2);
    const tv4 = Fp2.mul(tv1, c3);
    const e1 = Fp2.eql(Fp2.sqr(tv2), n);
    const e2 = Fp2.eql(Fp2.sqr(tv3), n);
    tv1 = Fp2.cmov(tv1, tv2, e1);
    tv2 = Fp2.cmov(tv4, tv3, e2);
    const e3 = Fp2.eql(Fp2.sqr(tv2), n);
    const root = Fp2.cmov(tv1, tv2, e3);
    assertIsSquare(Fp2, root, n);
    return root;
  };
}
function tonelliShanks(P) {
  if (P < _3n)
    throw new Error("sqrt is not defined for small field");
  let Q2 = P - _1n2;
  let S = 0;
  while (Q2 % _2n === _0n2) {
    Q2 /= _2n;
    S++;
  }
  let Z = _2n;
  const _Fp = Field(P);
  while (FpLegendre(_Fp, Z) === 1) {
    if (Z++ > 1e3)
      throw new Error("Cannot find square root: probably non-prime P");
  }
  if (S === 1)
    return sqrt3mod4;
  let cc = _Fp.pow(Z, Q2);
  const Q1div2 = (Q2 + _1n2) / _2n;
  return function tonelliSlow(Fp2, n) {
    if (Fp2.is0(n))
      return n;
    if (FpLegendre(Fp2, n) !== 1)
      throw new Error("Cannot find square root");
    let M = S;
    let c = Fp2.mul(Fp2.ONE, cc);
    let t = Fp2.pow(n, Q2);
    let R = Fp2.pow(n, Q1div2);
    while (!Fp2.eql(t, Fp2.ONE)) {
      if (Fp2.is0(t))
        return Fp2.ZERO;
      let i = 1;
      let t_tmp = Fp2.sqr(t);
      while (!Fp2.eql(t_tmp, Fp2.ONE)) {
        i++;
        t_tmp = Fp2.sqr(t_tmp);
        if (i === M)
          throw new Error("Cannot find square root");
      }
      const exponent = _1n2 << BigInt(M - i - 1);
      const b = Fp2.pow(c, exponent);
      M = i;
      c = Fp2.sqr(b);
      t = Fp2.mul(t, c);
      R = Fp2.mul(R, b);
    }
    return R;
  };
}
function FpSqrt(P) {
  if (P % _4n === _3n)
    return sqrt3mod4;
  if (P % _8n === _5n)
    return sqrt5mod8;
  if (P % _16n === _9n)
    return sqrt9mod16(P);
  return tonelliShanks(P);
}
var isNegativeLE = (num, modulo) => (mod(num, modulo) & _1n2) === _1n2;
var FIELD_FIELDS = [
  "create",
  "isValid",
  "is0",
  "neg",
  "inv",
  "sqrt",
  "sqr",
  "eql",
  "add",
  "sub",
  "mul",
  "pow",
  "div",
  "addN",
  "subN",
  "mulN",
  "sqrN"
];
function validateField(field) {
  const initial = {
    ORDER: "bigint",
    MASK: "bigint",
    BYTES: "number",
    BITS: "number"
  };
  const opts = FIELD_FIELDS.reduce((map, val) => {
    map[val] = "function";
    return map;
  }, initial);
  _validateObject(field, opts);
  return field;
}
function FpPow(Fp2, num, power) {
  if (power < _0n2)
    throw new Error("invalid exponent, negatives unsupported");
  if (power === _0n2)
    return Fp2.ONE;
  if (power === _1n2)
    return num;
  let p = Fp2.ONE;
  let d = num;
  while (power > _0n2) {
    if (power & _1n2)
      p = Fp2.mul(p, d);
    d = Fp2.sqr(d);
    power >>= _1n2;
  }
  return p;
}
function FpInvertBatch(Fp2, nums, passZero = false) {
  const inverted = new Array(nums.length).fill(passZero ? Fp2.ZERO : void 0);
  const multipliedAcc = nums.reduce((acc, num, i) => {
    if (Fp2.is0(num))
      return acc;
    inverted[i] = acc;
    return Fp2.mul(acc, num);
  }, Fp2.ONE);
  const invertedAcc = Fp2.inv(multipliedAcc);
  nums.reduceRight((acc, num, i) => {
    if (Fp2.is0(num))
      return acc;
    inverted[i] = Fp2.mul(acc, inverted[i]);
    return Fp2.mul(acc, num);
  }, invertedAcc);
  return inverted;
}
function FpLegendre(Fp2, n) {
  const p1mod2 = (Fp2.ORDER - _1n2) / _2n;
  const powered = Fp2.pow(n, p1mod2);
  const yes = Fp2.eql(powered, Fp2.ONE);
  const zero = Fp2.eql(powered, Fp2.ZERO);
  const no = Fp2.eql(powered, Fp2.neg(Fp2.ONE));
  if (!yes && !zero && !no)
    throw new Error("invalid Legendre symbol result");
  return yes ? 1 : zero ? 0 : -1;
}
function nLength(n, nBitLength) {
  if (nBitLength !== void 0)
    anumber(nBitLength);
  const _nBitLength = nBitLength !== void 0 ? nBitLength : n.toString(2).length;
  const nByteLength = Math.ceil(_nBitLength / 8);
  return { nBitLength: _nBitLength, nByteLength };
}
function Field(ORDER, bitLenOrOpts, isLE2 = false, opts = {}) {
  if (ORDER <= _0n2)
    throw new Error("invalid field: expected ORDER > 0, got " + ORDER);
  let _nbitLength = void 0;
  let _sqrt = void 0;
  let modFromBytes = false;
  let allowedLengths = void 0;
  if (typeof bitLenOrOpts === "object" && bitLenOrOpts != null) {
    if (opts.sqrt || isLE2)
      throw new Error("cannot specify opts in two arguments");
    const _opts = bitLenOrOpts;
    if (_opts.BITS)
      _nbitLength = _opts.BITS;
    if (_opts.sqrt)
      _sqrt = _opts.sqrt;
    if (typeof _opts.isLE === "boolean")
      isLE2 = _opts.isLE;
    if (typeof _opts.modFromBytes === "boolean")
      modFromBytes = _opts.modFromBytes;
    allowedLengths = _opts.allowedLengths;
  } else {
    if (typeof bitLenOrOpts === "number")
      _nbitLength = bitLenOrOpts;
    if (opts.sqrt)
      _sqrt = opts.sqrt;
  }
  const { nBitLength: BITS, nByteLength: BYTES } = nLength(ORDER, _nbitLength);
  if (BYTES > 2048)
    throw new Error("invalid field: expected ORDER of <= 2048 bytes");
  let sqrtP;
  const f = Object.freeze({
    ORDER,
    isLE: isLE2,
    BITS,
    BYTES,
    MASK: bitMask(BITS),
    ZERO: _0n2,
    ONE: _1n2,
    allowedLengths,
    create: (num) => mod(num, ORDER),
    isValid: (num) => {
      if (typeof num !== "bigint")
        throw new Error("invalid field element: expected bigint, got " + typeof num);
      return _0n2 <= num && num < ORDER;
    },
    is0: (num) => num === _0n2,
    // is valid and invertible
    isValidNot0: (num) => !f.is0(num) && f.isValid(num),
    isOdd: (num) => (num & _1n2) === _1n2,
    neg: (num) => mod(-num, ORDER),
    eql: (lhs, rhs) => lhs === rhs,
    sqr: (num) => mod(num * num, ORDER),
    add: (lhs, rhs) => mod(lhs + rhs, ORDER),
    sub: (lhs, rhs) => mod(lhs - rhs, ORDER),
    mul: (lhs, rhs) => mod(lhs * rhs, ORDER),
    pow: (num, power) => FpPow(f, num, power),
    div: (lhs, rhs) => mod(lhs * invert(rhs, ORDER), ORDER),
    // Same as above, but doesn't normalize
    sqrN: (num) => num * num,
    addN: (lhs, rhs) => lhs + rhs,
    subN: (lhs, rhs) => lhs - rhs,
    mulN: (lhs, rhs) => lhs * rhs,
    inv: (num) => invert(num, ORDER),
    sqrt: _sqrt || ((n) => {
      if (!sqrtP)
        sqrtP = FpSqrt(ORDER);
      return sqrtP(f, n);
    }),
    toBytes: (num) => isLE2 ? numberToBytesLE(num, BYTES) : numberToBytesBE(num, BYTES),
    fromBytes: (bytes, skipValidation = true) => {
      if (allowedLengths) {
        if (!allowedLengths.includes(bytes.length) || bytes.length > BYTES) {
          throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes.length);
        }
        const padded = new Uint8Array(BYTES);
        padded.set(bytes, isLE2 ? 0 : padded.length - bytes.length);
        bytes = padded;
      }
      if (bytes.length !== BYTES)
        throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes.length);
      let scalar = isLE2 ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes);
      if (modFromBytes)
        scalar = mod(scalar, ORDER);
      if (!skipValidation) {
        if (!f.isValid(scalar))
          throw new Error("invalid field element: outside of range 0..ORDER");
      }
      return scalar;
    },
    // TODO: we don't need it here, move out to separate fn
    invertBatch: (lst) => FpInvertBatch(f, lst),
    // We can't move this out because Fp6, Fp12 implement it
    // and it's unclear what to return in there.
    cmov: (a, b, c) => c ? b : a
  });
  return Object.freeze(f);
}

// node_modules/@noble/curves/esm/abstract/curve.js
var _0n3 = BigInt(0);
var _1n3 = BigInt(1);
function negateCt(condition, item) {
  const neg = item.negate();
  return condition ? neg : item;
}
function normalizeZ(c, points) {
  const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
  return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
}
function validateW(W, bits) {
  if (!Number.isSafeInteger(W) || W <= 0 || W > bits)
    throw new Error("invalid window size, expected [1.." + bits + "], got W=" + W);
}
function calcWOpts(W, scalarBits) {
  validateW(W, scalarBits);
  const windows = Math.ceil(scalarBits / W) + 1;
  const windowSize = 2 ** (W - 1);
  const maxNumber = 2 ** W;
  const mask = bitMask(W);
  const shiftBy = BigInt(W);
  return { windows, windowSize, mask, maxNumber, shiftBy };
}
function calcOffsets(n, window, wOpts) {
  const { windowSize, mask, maxNumber, shiftBy } = wOpts;
  let wbits = Number(n & mask);
  let nextN = n >> shiftBy;
  if (wbits > windowSize) {
    wbits -= maxNumber;
    nextN += _1n3;
  }
  const offsetStart = window * windowSize;
  const offset = offsetStart + Math.abs(wbits) - 1;
  const isZero = wbits === 0;
  const isNeg = wbits < 0;
  const isNegF = window % 2 !== 0;
  const offsetF = offsetStart;
  return { nextN, offset, isZero, isNeg, isNegF, offsetF };
}
function validateMSMPoints(points, c) {
  if (!Array.isArray(points))
    throw new Error("array expected");
  points.forEach((p, i) => {
    if (!(p instanceof c))
      throw new Error("invalid point at index " + i);
  });
}
function validateMSMScalars(scalars, field) {
  if (!Array.isArray(scalars))
    throw new Error("array of scalars expected");
  scalars.forEach((s, i) => {
    if (!field.isValid(s))
      throw new Error("invalid scalar at index " + i);
  });
}
var pointPrecomputes = /* @__PURE__ */ new WeakMap();
var pointWindowSizes = /* @__PURE__ */ new WeakMap();
function getW(P) {
  return pointWindowSizes.get(P) || 1;
}
function assert0(n) {
  if (n !== _0n3)
    throw new Error("invalid wNAF");
}
var wNAF = class {
  // Parametrized with a given Point class (not individual point)
  constructor(Point, bits) {
    this.BASE = Point.BASE;
    this.ZERO = Point.ZERO;
    this.Fn = Point.Fn;
    this.bits = bits;
  }
  // non-const time multiplication ladder
  _unsafeLadder(elm, n, p = this.ZERO) {
    let d = elm;
    while (n > _0n3) {
      if (n & _1n3)
        p = p.add(d);
      d = d.double();
      n >>= _1n3;
    }
    return p;
  }
  /**
   * Creates a wNAF precomputation window. Used for caching.
   * Default window size is set by `utils.precompute()` and is equal to 8.
   * Number of precomputed points depends on the curve size:
   * 2^(𝑊−1) * (Math.ceil(𝑛 / 𝑊) + 1), where:
   * - 𝑊 is the window size
   * - 𝑛 is the bitlength of the curve order.
   * For a 256-bit curve and window size 8, the number of precomputed points is 128 * 33 = 4224.
   * @param point Point instance
   * @param W window size
   * @returns precomputed point tables flattened to a single array
   */
  precomputeWindow(point, W) {
    const { windows, windowSize } = calcWOpts(W, this.bits);
    const points = [];
    let p = point;
    let base2 = p;
    for (let window = 0; window < windows; window++) {
      base2 = p;
      points.push(base2);
      for (let i = 1; i < windowSize; i++) {
        base2 = base2.add(p);
        points.push(base2);
      }
      p = base2.double();
    }
    return points;
  }
  /**
   * Implements ec multiplication using precomputed tables and w-ary non-adjacent form.
   * More compact implementation:
   * https://github.com/paulmillr/noble-secp256k1/blob/47cb1669b6e506ad66b35fe7d76132ae97465da2/index.ts#L502-L541
   * @returns real and fake (for const-time) points
   */
  wNAF(W, precomputes, n) {
    if (!this.Fn.isValid(n))
      throw new Error("invalid scalar");
    let p = this.ZERO;
    let f = this.BASE;
    const wo = calcWOpts(W, this.bits);
    for (let window = 0; window < wo.windows; window++) {
      const { nextN, offset, isZero, isNeg, isNegF, offsetF } = calcOffsets(n, window, wo);
      n = nextN;
      if (isZero) {
        f = f.add(negateCt(isNegF, precomputes[offsetF]));
      } else {
        p = p.add(negateCt(isNeg, precomputes[offset]));
      }
    }
    assert0(n);
    return { p, f };
  }
  /**
   * Implements ec unsafe (non const-time) multiplication using precomputed tables and w-ary non-adjacent form.
   * @param acc accumulator point to add result of multiplication
   * @returns point
   */
  wNAFUnsafe(W, precomputes, n, acc = this.ZERO) {
    const wo = calcWOpts(W, this.bits);
    for (let window = 0; window < wo.windows; window++) {
      if (n === _0n3)
        break;
      const { nextN, offset, isZero, isNeg } = calcOffsets(n, window, wo);
      n = nextN;
      if (isZero) {
        continue;
      } else {
        const item = precomputes[offset];
        acc = acc.add(isNeg ? item.negate() : item);
      }
    }
    assert0(n);
    return acc;
  }
  getPrecomputes(W, point, transform) {
    let comp = pointPrecomputes.get(point);
    if (!comp) {
      comp = this.precomputeWindow(point, W);
      if (W !== 1) {
        if (typeof transform === "function")
          comp = transform(comp);
        pointPrecomputes.set(point, comp);
      }
    }
    return comp;
  }
  cached(point, scalar, transform) {
    const W = getW(point);
    return this.wNAF(W, this.getPrecomputes(W, point, transform), scalar);
  }
  unsafe(point, scalar, transform, prev) {
    const W = getW(point);
    if (W === 1)
      return this._unsafeLadder(point, scalar, prev);
    return this.wNAFUnsafe(W, this.getPrecomputes(W, point, transform), scalar, prev);
  }
  // We calculate precomputes for elliptic curve point multiplication
  // using windowed method. This specifies window size and
  // stores precomputed values. Usually only base point would be precomputed.
  createCache(P, W) {
    validateW(W, this.bits);
    pointWindowSizes.set(P, W);
    pointPrecomputes.delete(P);
  }
  hasCache(elm) {
    return getW(elm) !== 1;
  }
};
function pippenger(c, fieldN, points, scalars) {
  validateMSMPoints(points, c);
  validateMSMScalars(scalars, fieldN);
  const plength = points.length;
  const slength = scalars.length;
  if (plength !== slength)
    throw new Error("arrays of points and scalars must have equal length");
  const zero = c.ZERO;
  const wbits = bitLen(BigInt(plength));
  let windowSize = 1;
  if (wbits > 12)
    windowSize = wbits - 3;
  else if (wbits > 4)
    windowSize = wbits - 2;
  else if (wbits > 0)
    windowSize = 2;
  const MASK = bitMask(windowSize);
  const buckets = new Array(Number(MASK) + 1).fill(zero);
  const lastBits = Math.floor((fieldN.BITS - 1) / windowSize) * windowSize;
  let sum = zero;
  for (let i = lastBits; i >= 0; i -= windowSize) {
    buckets.fill(zero);
    for (let j = 0; j < slength; j++) {
      const scalar = scalars[j];
      const wbits2 = Number(scalar >> BigInt(i) & MASK);
      buckets[wbits2] = buckets[wbits2].add(points[j]);
    }
    let resI = zero;
    for (let j = buckets.length - 1, sumI = zero; j > 0; j--) {
      sumI = sumI.add(buckets[j]);
      resI = resI.add(sumI);
    }
    sum = sum.add(resI);
    if (i !== 0)
      for (let j = 0; j < windowSize; j++)
        sum = sum.double();
  }
  return sum;
}
function createField(order, field, isLE2) {
  if (field) {
    if (field.ORDER !== order)
      throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
    validateField(field);
    return field;
  } else {
    return Field(order, { isLE: isLE2 });
  }
}
function _createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
  if (FpFnLE === void 0)
    FpFnLE = type === "edwards";
  if (!CURVE || typeof CURVE !== "object")
    throw new Error(`expected valid ${type} CURVE object`);
  for (const p of ["p", "n", "h"]) {
    const val = CURVE[p];
    if (!(typeof val === "bigint" && val > _0n3))
      throw new Error(`CURVE.${p} must be positive bigint`);
  }
  const Fp2 = createField(CURVE.p, curveOpts.Fp, FpFnLE);
  const Fn2 = createField(CURVE.n, curveOpts.Fn, FpFnLE);
  const _b = type === "weierstrass" ? "b" : "d";
  const params = ["Gx", "Gy", "a", _b];
  for (const p of params) {
    if (!Fp2.isValid(CURVE[p]))
      throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
  }
  CURVE = Object.freeze(Object.assign({}, CURVE));
  return { CURVE, Fp: Fp2, Fn: Fn2 };
}

// node_modules/@noble/curves/esm/abstract/edwards.js
var _0n4 = BigInt(0);
var _1n4 = BigInt(1);
var _2n2 = BigInt(2);
var _8n2 = BigInt(8);
function isEdValidXY(Fp2, CURVE, x, y) {
  const x2 = Fp2.sqr(x);
  const y2 = Fp2.sqr(y);
  const left = Fp2.add(Fp2.mul(CURVE.a, x2), y2);
  const right = Fp2.add(Fp2.ONE, Fp2.mul(CURVE.d, Fp2.mul(x2, y2)));
  return Fp2.eql(left, right);
}
function edwards(params, extraOpts = {}) {
  const validated = _createCurveFields("edwards", params, extraOpts, extraOpts.FpFnLE);
  const { Fp: Fp2, Fn: Fn2 } = validated;
  let CURVE = validated.CURVE;
  const { h: cofactor } = CURVE;
  _validateObject(extraOpts, {}, { uvRatio: "function" });
  const MASK = _2n2 << BigInt(Fn2.BYTES * 8) - _1n4;
  const modP = (n) => Fp2.create(n);
  const uvRatio2 = extraOpts.uvRatio || ((u, v) => {
    try {
      return { isValid: true, value: Fp2.sqrt(Fp2.div(u, v)) };
    } catch (e) {
      return { isValid: false, value: _0n4 };
    }
  });
  if (!isEdValidXY(Fp2, CURVE, CURVE.Gx, CURVE.Gy))
    throw new Error("bad curve params: generator point");
  function acoord(title, n, banZero = false) {
    const min = banZero ? _1n4 : _0n4;
    aInRange("coordinate " + title, n, min, MASK);
    return n;
  }
  function aextpoint(other) {
    if (!(other instanceof Point))
      throw new Error("ExtendedPoint expected");
  }
  const toAffineMemo = memoized((p, iz) => {
    const { X, Y, Z } = p;
    const is0 = p.is0();
    if (iz == null)
      iz = is0 ? _8n2 : Fp2.inv(Z);
    const x = modP(X * iz);
    const y = modP(Y * iz);
    const zz = Fp2.mul(Z, iz);
    if (is0)
      return { x: _0n4, y: _1n4 };
    if (zz !== _1n4)
      throw new Error("invZ was invalid");
    return { x, y };
  });
  const assertValidMemo = memoized((p) => {
    const { a, d } = CURVE;
    if (p.is0())
      throw new Error("bad point: ZERO");
    const { X, Y, Z, T } = p;
    const X2 = modP(X * X);
    const Y2 = modP(Y * Y);
    const Z2 = modP(Z * Z);
    const Z4 = modP(Z2 * Z2);
    const aX2 = modP(X2 * a);
    const left = modP(Z2 * modP(aX2 + Y2));
    const right = modP(Z4 + modP(d * modP(X2 * Y2)));
    if (left !== right)
      throw new Error("bad point: equation left != right (1)");
    const XY = modP(X * Y);
    const ZT = modP(Z * T);
    if (XY !== ZT)
      throw new Error("bad point: equation left != right (2)");
    return true;
  });
  class Point {
    constructor(X, Y, Z, T) {
      this.X = acoord("x", X);
      this.Y = acoord("y", Y);
      this.Z = acoord("z", Z, true);
      this.T = acoord("t", T);
      Object.freeze(this);
    }
    static CURVE() {
      return CURVE;
    }
    static fromAffine(p) {
      if (p instanceof Point)
        throw new Error("extended point not allowed");
      const { x, y } = p || {};
      acoord("x", x);
      acoord("y", y);
      return new Point(x, y, _1n4, modP(x * y));
    }
    // Uses algo from RFC8032 5.1.3.
    static fromBytes(bytes, zip215 = false) {
      const len = Fp2.BYTES;
      const { a, d } = CURVE;
      bytes = copyBytes(_abytes2(bytes, len, "point"));
      _abool2(zip215, "zip215");
      const normed = copyBytes(bytes);
      const lastByte = bytes[len - 1];
      normed[len - 1] = lastByte & ~128;
      const y = bytesToNumberLE(normed);
      const max = zip215 ? MASK : Fp2.ORDER;
      aInRange("point.y", y, _0n4, max);
      const y2 = modP(y * y);
      const u = modP(y2 - _1n4);
      const v = modP(d * y2 - a);
      let { isValid, value: x } = uvRatio2(u, v);
      if (!isValid)
        throw new Error("bad point: invalid y coordinate");
      const isXOdd = (x & _1n4) === _1n4;
      const isLastByteOdd = (lastByte & 128) !== 0;
      if (!zip215 && x === _0n4 && isLastByteOdd)
        throw new Error("bad point: x=0 and x_0=1");
      if (isLastByteOdd !== isXOdd)
        x = modP(-x);
      return Point.fromAffine({ x, y });
    }
    static fromHex(bytes, zip215 = false) {
      return Point.fromBytes(ensureBytes("point", bytes), zip215);
    }
    get x() {
      return this.toAffine().x;
    }
    get y() {
      return this.toAffine().y;
    }
    precompute(windowSize = 8, isLazy = true) {
      wnaf.createCache(this, windowSize);
      if (!isLazy)
        this.multiply(_2n2);
      return this;
    }
    // Useful in fromAffine() - not for fromBytes(), which always created valid points.
    assertValidity() {
      assertValidMemo(this);
    }
    // Compare one point to another.
    equals(other) {
      aextpoint(other);
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = other;
      const X1Z2 = modP(X1 * Z2);
      const X2Z1 = modP(X2 * Z1);
      const Y1Z2 = modP(Y1 * Z2);
      const Y2Z1 = modP(Y2 * Z1);
      return X1Z2 === X2Z1 && Y1Z2 === Y2Z1;
    }
    is0() {
      return this.equals(Point.ZERO);
    }
    negate() {
      return new Point(modP(-this.X), this.Y, this.Z, modP(-this.T));
    }
    // Fast algo for doubling Extended Point.
    // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#doubling-dbl-2008-hwcd
    // Cost: 4M + 4S + 1*a + 6add + 1*2.
    double() {
      const { a } = CURVE;
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const A = modP(X1 * X1);
      const B2 = modP(Y1 * Y1);
      const C = modP(_2n2 * modP(Z1 * Z1));
      const D2 = modP(a * A);
      const x1y1 = X1 + Y1;
      const E = modP(modP(x1y1 * x1y1) - A - B2);
      const G = D2 + B2;
      const F2 = G - C;
      const H = D2 - B2;
      const X3 = modP(E * F2);
      const Y3 = modP(G * H);
      const T3 = modP(E * H);
      const Z3 = modP(F2 * G);
      return new Point(X3, Y3, Z3, T3);
    }
    // Fast algo for adding 2 Extended Points.
    // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#addition-add-2008-hwcd
    // Cost: 9M + 1*a + 1*d + 7add.
    add(other) {
      aextpoint(other);
      const { a, d } = CURVE;
      const { X: X1, Y: Y1, Z: Z1, T: T1 } = this;
      const { X: X2, Y: Y2, Z: Z2, T: T2 } = other;
      const A = modP(X1 * X2);
      const B2 = modP(Y1 * Y2);
      const C = modP(T1 * d * T2);
      const D2 = modP(Z1 * Z2);
      const E = modP((X1 + Y1) * (X2 + Y2) - A - B2);
      const F2 = D2 - C;
      const G = D2 + C;
      const H = modP(B2 - a * A);
      const X3 = modP(E * F2);
      const Y3 = modP(G * H);
      const T3 = modP(E * H);
      const Z3 = modP(F2 * G);
      return new Point(X3, Y3, Z3, T3);
    }
    subtract(other) {
      return this.add(other.negate());
    }
    // Constant-time multiplication.
    multiply(scalar) {
      if (!Fn2.isValidNot0(scalar))
        throw new Error("invalid scalar: expected 1 <= sc < curve.n");
      const { p, f } = wnaf.cached(this, scalar, (p2) => normalizeZ(Point, p2));
      return normalizeZ(Point, [p, f])[0];
    }
    // Non-constant-time multiplication. Uses double-and-add algorithm.
    // It's faster, but should only be used when you don't care about
    // an exposed private key e.g. sig verification.
    // Does NOT allow scalars higher than CURVE.n.
    // Accepts optional accumulator to merge with multiply (important for sparse scalars)
    multiplyUnsafe(scalar, acc = Point.ZERO) {
      if (!Fn2.isValid(scalar))
        throw new Error("invalid scalar: expected 0 <= sc < curve.n");
      if (scalar === _0n4)
        return Point.ZERO;
      if (this.is0() || scalar === _1n4)
        return this;
      return wnaf.unsafe(this, scalar, (p) => normalizeZ(Point, p), acc);
    }
    // Checks if point is of small order.
    // If you add something to small order point, you will have "dirty"
    // point with torsion component.
    // Multiplies point by cofactor and checks if the result is 0.
    isSmallOrder() {
      return this.multiplyUnsafe(cofactor).is0();
    }
    // Multiplies point by curve order and checks if the result is 0.
    // Returns `false` is the point is dirty.
    isTorsionFree() {
      return wnaf.unsafe(this, CURVE.n).is0();
    }
    // Converts Extended point to default (x, y) coordinates.
    // Can accept precomputed Z^-1 - for example, from invertBatch.
    toAffine(invertedZ) {
      return toAffineMemo(this, invertedZ);
    }
    clearCofactor() {
      if (cofactor === _1n4)
        return this;
      return this.multiplyUnsafe(cofactor);
    }
    toBytes() {
      const { x, y } = this.toAffine();
      const bytes = Fp2.toBytes(y);
      bytes[bytes.length - 1] |= x & _1n4 ? 128 : 0;
      return bytes;
    }
    toHex() {
      return bytesToHex(this.toBytes());
    }
    toString() {
      return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
    }
    // TODO: remove
    get ex() {
      return this.X;
    }
    get ey() {
      return this.Y;
    }
    get ez() {
      return this.Z;
    }
    get et() {
      return this.T;
    }
    static normalizeZ(points) {
      return normalizeZ(Point, points);
    }
    static msm(points, scalars) {
      return pippenger(Point, Fn2, points, scalars);
    }
    _setWindowSize(windowSize) {
      this.precompute(windowSize);
    }
    toRawBytes() {
      return this.toBytes();
    }
  }
  Point.BASE = new Point(CURVE.Gx, CURVE.Gy, _1n4, modP(CURVE.Gx * CURVE.Gy));
  Point.ZERO = new Point(_0n4, _1n4, _1n4, _0n4);
  Point.Fp = Fp2;
  Point.Fn = Fn2;
  const wnaf = new wNAF(Point, Fn2.BITS);
  Point.BASE.precompute(8);
  return Point;
}
var PrimeEdwardsPoint = class {
  constructor(ep) {
    this.ep = ep;
  }
  // Static methods that must be implemented by subclasses
  static fromBytes(_bytes) {
    notImplemented();
  }
  static fromHex(_hex) {
    notImplemented();
  }
  get x() {
    return this.toAffine().x;
  }
  get y() {
    return this.toAffine().y;
  }
  // Common implementations
  clearCofactor() {
    return this;
  }
  assertValidity() {
    this.ep.assertValidity();
  }
  toAffine(invertedZ) {
    return this.ep.toAffine(invertedZ);
  }
  toHex() {
    return bytesToHex(this.toBytes());
  }
  toString() {
    return this.toHex();
  }
  isTorsionFree() {
    return true;
  }
  isSmallOrder() {
    return false;
  }
  add(other) {
    this.assertSame(other);
    return this.init(this.ep.add(other.ep));
  }
  subtract(other) {
    this.assertSame(other);
    return this.init(this.ep.subtract(other.ep));
  }
  multiply(scalar) {
    return this.init(this.ep.multiply(scalar));
  }
  multiplyUnsafe(scalar) {
    return this.init(this.ep.multiplyUnsafe(scalar));
  }
  double() {
    return this.init(this.ep.double());
  }
  negate() {
    return this.init(this.ep.negate());
  }
  precompute(windowSize, isLazy) {
    return this.init(this.ep.precompute(windowSize, isLazy));
  }
  /** @deprecated use `toBytes` */
  toRawBytes() {
    return this.toBytes();
  }
};
function eddsa(Point, cHash, eddsaOpts = {}) {
  if (typeof cHash !== "function")
    throw new Error('"hash" function param is required');
  _validateObject(eddsaOpts, {}, {
    adjustScalarBytes: "function",
    randomBytes: "function",
    domain: "function",
    prehash: "function",
    mapToCurve: "function"
  });
  const { prehash } = eddsaOpts;
  const { BASE, Fp: Fp2, Fn: Fn2 } = Point;
  const randomBytes4 = eddsaOpts.randomBytes || randomBytes;
  const adjustScalarBytes2 = eddsaOpts.adjustScalarBytes || ((bytes) => bytes);
  const domain4 = eddsaOpts.domain || ((data, ctx, phflag) => {
    _abool2(phflag, "phflag");
    if (ctx.length || phflag)
      throw new Error("Contexts/pre-hash are not supported");
    return data;
  });
  function modN_LE(hash) {
    return Fn2.create(bytesToNumberLE(hash));
  }
  function getPrivateScalar(key2) {
    const len = lengths.secretKey;
    key2 = ensureBytes("private key", key2, len);
    const hashed = ensureBytes("hashed private key", cHash(key2), 2 * len);
    const head = adjustScalarBytes2(hashed.slice(0, len));
    const prefix = hashed.slice(len, 2 * len);
    const scalar = modN_LE(head);
    return { head, prefix, scalar };
  }
  function getExtendedPublicKey(secretKey) {
    const { head, prefix, scalar } = getPrivateScalar(secretKey);
    const point = BASE.multiply(scalar);
    const pointBytes = point.toBytes();
    return { head, prefix, scalar, point, pointBytes };
  }
  function getPublicKey(secretKey) {
    return getExtendedPublicKey(secretKey).pointBytes;
  }
  function hashDomainToScalar(context = Uint8Array.of(), ...msgs) {
    const msg = concatBytes(...msgs);
    return modN_LE(cHash(domain4(msg, ensureBytes("context", context), !!prehash)));
  }
  function sign(msg, secretKey, options = {}) {
    msg = ensureBytes("message", msg);
    if (prehash)
      msg = prehash(msg);
    const { prefix, scalar, pointBytes } = getExtendedPublicKey(secretKey);
    const r = hashDomainToScalar(options.context, prefix, msg);
    const R = BASE.multiply(r).toBytes();
    const k = hashDomainToScalar(options.context, R, pointBytes, msg);
    const s = Fn2.create(r + k * scalar);
    if (!Fn2.isValid(s))
      throw new Error("sign failed: invalid s");
    const rs = concatBytes(R, Fn2.toBytes(s));
    return _abytes2(rs, lengths.signature, "result");
  }
  const verifyOpts = { zip215: true };
  function verify(sig, msg, publicKey, options = verifyOpts) {
    const { context, zip215 } = options;
    const len = lengths.signature;
    sig = ensureBytes("signature", sig, len);
    msg = ensureBytes("message", msg);
    publicKey = ensureBytes("publicKey", publicKey, lengths.publicKey);
    if (zip215 !== void 0)
      _abool2(zip215, "zip215");
    if (prehash)
      msg = prehash(msg);
    const mid = len / 2;
    const r = sig.subarray(0, mid);
    const s = bytesToNumberLE(sig.subarray(mid, len));
    let A, R, SB;
    try {
      A = Point.fromBytes(publicKey, zip215);
      R = Point.fromBytes(r, zip215);
      SB = BASE.multiplyUnsafe(s);
    } catch (error) {
      return false;
    }
    if (!zip215 && A.isSmallOrder())
      return false;
    const k = hashDomainToScalar(context, R.toBytes(), A.toBytes(), msg);
    const RkA = R.add(A.multiplyUnsafe(k));
    return RkA.subtract(SB).clearCofactor().is0();
  }
  const _size = Fp2.BYTES;
  const lengths = {
    secretKey: _size,
    publicKey: _size,
    signature: 2 * _size,
    seed: _size
  };
  function randomSecretKey(seed2 = randomBytes4(lengths.seed)) {
    return _abytes2(seed2, lengths.seed, "seed");
  }
  function keygen(seed2) {
    const secretKey = utils.randomSecretKey(seed2);
    return { secretKey, publicKey: getPublicKey(secretKey) };
  }
  function isValidSecretKey(key2) {
    return isBytes(key2) && key2.length === Fn2.BYTES;
  }
  function isValidPublicKey(key2, zip215) {
    try {
      return !!Point.fromBytes(key2, zip215);
    } catch (error) {
      return false;
    }
  }
  const utils = {
    getExtendedPublicKey,
    randomSecretKey,
    isValidSecretKey,
    isValidPublicKey,
    /**
     * Converts ed public key to x public key. Uses formula:
     * - ed25519:
     *   - `(u, v) = ((1+y)/(1-y), sqrt(-486664)*u/x)`
     *   - `(x, y) = (sqrt(-486664)*u/v, (u-1)/(u+1))`
     * - ed448:
     *   - `(u, v) = ((y-1)/(y+1), sqrt(156324)*u/x)`
     *   - `(x, y) = (sqrt(156324)*u/v, (1+u)/(1-u))`
     */
    toMontgomery(publicKey) {
      const { y } = Point.fromBytes(publicKey);
      const size2 = lengths.publicKey;
      const is25519 = size2 === 32;
      if (!is25519 && size2 !== 57)
        throw new Error("only defined for 25519 and 448");
      const u = is25519 ? Fp2.div(_1n4 + y, _1n4 - y) : Fp2.div(y - _1n4, y + _1n4);
      return Fp2.toBytes(u);
    },
    toMontgomerySecret(secretKey) {
      const size2 = lengths.secretKey;
      _abytes2(secretKey, size2);
      const hashed = cHash(secretKey.subarray(0, size2));
      return adjustScalarBytes2(hashed).subarray(0, size2);
    },
    /** @deprecated */
    randomPrivateKey: randomSecretKey,
    /** @deprecated */
    precompute(windowSize = 8, point = Point.BASE) {
      return point.precompute(windowSize, false);
    }
  };
  return Object.freeze({
    keygen,
    getPublicKey,
    sign,
    verify,
    utils,
    Point,
    lengths
  });
}
function _eddsa_legacy_opts_to_new(c) {
  const CURVE = {
    a: c.a,
    d: c.d,
    p: c.Fp.ORDER,
    n: c.n,
    h: c.h,
    Gx: c.Gx,
    Gy: c.Gy
  };
  const Fp2 = c.Fp;
  const Fn2 = Field(CURVE.n, c.nBitLength, true);
  const curveOpts = { Fp: Fp2, Fn: Fn2, uvRatio: c.uvRatio };
  const eddsaOpts = {
    randomBytes: c.randomBytes,
    adjustScalarBytes: c.adjustScalarBytes,
    domain: c.domain,
    prehash: c.prehash,
    mapToCurve: c.mapToCurve
  };
  return { CURVE, curveOpts, hash: c.hash, eddsaOpts };
}
function _eddsa_new_output_to_legacy(c, eddsa2) {
  const Point = eddsa2.Point;
  const legacy = Object.assign({}, eddsa2, {
    ExtendedPoint: Point,
    CURVE: c,
    nBitLength: Point.Fn.BITS,
    nByteLength: Point.Fn.BYTES
  });
  return legacy;
}
function twistedEdwards(c) {
  const { CURVE, curveOpts, hash, eddsaOpts } = _eddsa_legacy_opts_to_new(c);
  const Point = edwards(CURVE, curveOpts);
  const EDDSA = eddsa(Point, hash, eddsaOpts);
  return _eddsa_new_output_to_legacy(c, EDDSA);
}

// node_modules/@noble/curves/esm/ed25519.js
var _0n5 = /* @__PURE__ */ BigInt(0);
var _1n5 = BigInt(1);
var _2n3 = BigInt(2);
var _3n2 = BigInt(3);
var _5n2 = BigInt(5);
var _8n3 = BigInt(8);
var ed25519_CURVE_p = BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffed");
var ed25519_CURVE = /* @__PURE__ */ (() => ({
  p: ed25519_CURVE_p,
  n: BigInt("0x1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed"),
  h: _8n3,
  a: BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffec"),
  d: BigInt("0x52036cee2b6ffe738cc740797779e89800700a4d4141d8ab75eb4dca135978a3"),
  Gx: BigInt("0x216936d3cd6e53fec0a4e231fdd6dc5c692cc7609525a7b2c9562d608f25d51a"),
  Gy: BigInt("0x6666666666666666666666666666666666666666666666666666666666666658")
}))();
function ed25519_pow_2_252_3(x) {
  const _10n = BigInt(10), _20n = BigInt(20), _40n = BigInt(40), _80n = BigInt(80);
  const P = ed25519_CURVE_p;
  const x2 = x * x % P;
  const b2 = x2 * x % P;
  const b4 = pow2(b2, _2n3, P) * b2 % P;
  const b5 = pow2(b4, _1n5, P) * x % P;
  const b10 = pow2(b5, _5n2, P) * b5 % P;
  const b20 = pow2(b10, _10n, P) * b10 % P;
  const b40 = pow2(b20, _20n, P) * b20 % P;
  const b80 = pow2(b40, _40n, P) * b40 % P;
  const b160 = pow2(b80, _80n, P) * b80 % P;
  const b240 = pow2(b160, _80n, P) * b80 % P;
  const b250 = pow2(b240, _10n, P) * b10 % P;
  const pow_p_5_8 = pow2(b250, _2n3, P) * x % P;
  return { pow_p_5_8, b2 };
}
function adjustScalarBytes(bytes) {
  bytes[0] &= 248;
  bytes[31] &= 127;
  bytes[31] |= 64;
  return bytes;
}
var ED25519_SQRT_M1 = /* @__PURE__ */ BigInt("19681161376707505956807079304988542015446066515923890162744021073123829784752");
function uvRatio(u, v) {
  const P = ed25519_CURVE_p;
  const v3 = mod(v * v * v, P);
  const v7 = mod(v3 * v3 * v, P);
  const pow = ed25519_pow_2_252_3(u * v7).pow_p_5_8;
  let x = mod(u * v3 * pow, P);
  const vx2 = mod(v * x * x, P);
  const root1 = x;
  const root2 = mod(x * ED25519_SQRT_M1, P);
  const useRoot1 = vx2 === u;
  const useRoot2 = vx2 === mod(-u, P);
  const noRoot = vx2 === mod(-u * ED25519_SQRT_M1, P);
  if (useRoot1)
    x = root1;
  if (useRoot2 || noRoot)
    x = root2;
  if (isNegativeLE(x, P))
    x = mod(-x, P);
  return { isValid: useRoot1 || useRoot2, value: x };
}
var Fp = /* @__PURE__ */ (() => Field(ed25519_CURVE.p, { isLE: true }))();
var Fn = /* @__PURE__ */ (() => Field(ed25519_CURVE.n, { isLE: true }))();
var ed25519Defaults = /* @__PURE__ */ (() => ({
  ...ed25519_CURVE,
  Fp,
  hash: sha512,
  adjustScalarBytes,
  // dom2
  // Ratio of u to v. Allows us to combine inversion and square root. Uses algo from RFC8032 5.1.3.
  // Constant-time, u/√v
  uvRatio
}))();
var ed25519 = /* @__PURE__ */ (() => twistedEdwards(ed25519Defaults))();
var SQRT_M1 = ED25519_SQRT_M1;
var SQRT_AD_MINUS_ONE = /* @__PURE__ */ BigInt("25063068953384623474111414158702152701244531502492656460079210482610430750235");
var INVSQRT_A_MINUS_D = /* @__PURE__ */ BigInt("54469307008909316920995813868745141605393597292927456921205312896311721017578");
var ONE_MINUS_D_SQ = /* @__PURE__ */ BigInt("1159843021668779879193775521855586647937357759715417654439879720876111806838");
var D_MINUS_ONE_SQ = /* @__PURE__ */ BigInt("40440834346308536858101042469323190826248399146238708352240133220865137265952");
var invertSqrt = (number) => uvRatio(_1n5, number);
var MAX_255B = /* @__PURE__ */ BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff");
var bytes255ToNumberLE = (bytes) => ed25519.Point.Fp.create(bytesToNumberLE(bytes) & MAX_255B);
function calcElligatorRistrettoMap(r0) {
  const { d } = ed25519_CURVE;
  const P = ed25519_CURVE_p;
  const mod2 = (n) => Fp.create(n);
  const r = mod2(SQRT_M1 * r0 * r0);
  const Ns = mod2((r + _1n5) * ONE_MINUS_D_SQ);
  let c = BigInt(-1);
  const D2 = mod2((c - d * r) * mod2(r + d));
  let { isValid: Ns_D_is_sq, value: s } = uvRatio(Ns, D2);
  let s_ = mod2(s * r0);
  if (!isNegativeLE(s_, P))
    s_ = mod2(-s_);
  if (!Ns_D_is_sq)
    s = s_;
  if (!Ns_D_is_sq)
    c = r;
  const Nt = mod2(c * (r - _1n5) * D_MINUS_ONE_SQ - D2);
  const s2 = s * s;
  const W0 = mod2((s + s) * D2);
  const W1 = mod2(Nt * SQRT_AD_MINUS_ONE);
  const W2 = mod2(_1n5 - s2);
  const W3 = mod2(_1n5 + s2);
  return new ed25519.Point(mod2(W0 * W3), mod2(W2 * W1), mod2(W1 * W3), mod2(W0 * W2));
}
function ristretto255_map(bytes) {
  abytes(bytes, 64);
  const r1 = bytes255ToNumberLE(bytes.subarray(0, 32));
  const R1 = calcElligatorRistrettoMap(r1);
  const r2 = bytes255ToNumberLE(bytes.subarray(32, 64));
  const R2 = calcElligatorRistrettoMap(r2);
  return new _RistrettoPoint(R1.add(R2));
}
var _RistrettoPoint = class __RistrettoPoint extends PrimeEdwardsPoint {
  constructor(ep) {
    super(ep);
  }
  static fromAffine(ap) {
    return new __RistrettoPoint(ed25519.Point.fromAffine(ap));
  }
  assertSame(other) {
    if (!(other instanceof __RistrettoPoint))
      throw new Error("RistrettoPoint expected");
  }
  init(ep) {
    return new __RistrettoPoint(ep);
  }
  /** @deprecated use `import { ristretto255_hasher } from '@noble/curves/ed25519.js';` */
  static hashToCurve(hex) {
    return ristretto255_map(ensureBytes("ristrettoHash", hex, 64));
  }
  static fromBytes(bytes) {
    abytes(bytes, 32);
    const { a, d } = ed25519_CURVE;
    const P = ed25519_CURVE_p;
    const mod2 = (n) => Fp.create(n);
    const s = bytes255ToNumberLE(bytes);
    if (!equalBytes(Fp.toBytes(s), bytes) || isNegativeLE(s, P))
      throw new Error("invalid ristretto255 encoding 1");
    const s2 = mod2(s * s);
    const u1 = mod2(_1n5 + a * s2);
    const u2 = mod2(_1n5 - a * s2);
    const u1_2 = mod2(u1 * u1);
    const u2_2 = mod2(u2 * u2);
    const v = mod2(a * d * u1_2 - u2_2);
    const { isValid, value: I } = invertSqrt(mod2(v * u2_2));
    const Dx = mod2(I * u2);
    const Dy = mod2(I * Dx * v);
    let x = mod2((s + s) * Dx);
    if (isNegativeLE(x, P))
      x = mod2(-x);
    const y = mod2(u1 * Dy);
    const t = mod2(x * y);
    if (!isValid || isNegativeLE(t, P) || y === _0n5)
      throw new Error("invalid ristretto255 encoding 2");
    return new __RistrettoPoint(new ed25519.Point(x, y, _1n5, t));
  }
  /**
   * Converts ristretto-encoded string to ristretto point.
   * Described in [RFC9496](https://www.rfc-editor.org/rfc/rfc9496#name-decode).
   * @param hex Ristretto-encoded 32 bytes. Not every 32-byte string is valid ristretto encoding
   */
  static fromHex(hex) {
    return __RistrettoPoint.fromBytes(ensureBytes("ristrettoHex", hex, 32));
  }
  static msm(points, scalars) {
    return pippenger(__RistrettoPoint, ed25519.Point.Fn, points, scalars);
  }
  /**
   * Encodes ristretto point to Uint8Array.
   * Described in [RFC9496](https://www.rfc-editor.org/rfc/rfc9496#name-encode).
   */
  toBytes() {
    let { X, Y, Z, T } = this.ep;
    const P = ed25519_CURVE_p;
    const mod2 = (n) => Fp.create(n);
    const u1 = mod2(mod2(Z + Y) * mod2(Z - Y));
    const u2 = mod2(X * Y);
    const u2sq = mod2(u2 * u2);
    const { value: invsqrt } = invertSqrt(mod2(u1 * u2sq));
    const D1 = mod2(invsqrt * u1);
    const D2 = mod2(invsqrt * u2);
    const zInv = mod2(D1 * D2 * T);
    let D3;
    if (isNegativeLE(T * zInv, P)) {
      let _x = mod2(Y * SQRT_M1);
      let _y = mod2(X * SQRT_M1);
      X = _x;
      Y = _y;
      D3 = mod2(D1 * INVSQRT_A_MINUS_D);
    } else {
      D3 = D2;
    }
    if (isNegativeLE(X * zInv, P))
      Y = mod2(-Y);
    let s = mod2((Z - Y) * D3);
    if (isNegativeLE(s, P))
      s = mod2(-s);
    return Fp.toBytes(s);
  }
  /**
   * Compares two Ristretto points.
   * Described in [RFC9496](https://www.rfc-editor.org/rfc/rfc9496#name-equals).
   */
  equals(other) {
    this.assertSame(other);
    const { X: X1, Y: Y1 } = this.ep;
    const { X: X2, Y: Y2 } = other.ep;
    const mod2 = (n) => Fp.create(n);
    const one = mod2(X1 * Y2) === mod2(Y1 * X2);
    const two = mod2(Y1 * Y2) === mod2(X1 * X2);
    return one || two;
  }
  is0() {
    return this.equals(__RistrettoPoint.ZERO);
  }
};
_RistrettoPoint.BASE = /* @__PURE__ */ (() => new _RistrettoPoint(ed25519.Point.BASE))();
_RistrettoPoint.ZERO = /* @__PURE__ */ (() => new _RistrettoPoint(ed25519.Point.ZERO))();
_RistrettoPoint.Fp = /* @__PURE__ */ (() => Fp)();
_RistrettoPoint.Fn = /* @__PURE__ */ (() => Fn)();

// node_modules/@noble/hashes/_u64.js
var U32_MASK642 = /* @__PURE__ */ (() => BigInt(2 ** 32 - 1))();
var _32n2 = /* @__PURE__ */ BigInt(32);
function fromBig2(n, le = false) {
  if (le)
    return { h: Number(n & U32_MASK642), l: Number(n >> _32n2 & U32_MASK642) };
  return { h: Number(n >> _32n2 & U32_MASK642) | 0, l: Number(n & U32_MASK642) | 0 };
}
function split2(lst, le = false) {
  const len = lst.length;
  let Ah = new Uint32Array(len);
  let Al = new Uint32Array(len);
  for (let i = 0; i < len; i++) {
    const { h, l } = fromBig2(lst[i], le);
    [Ah[i], Al[i]] = [h, l];
  }
  return [Ah, Al];
}
var fromNumH = (n) => n / 2 ** 32 | 0;
var fromNumL = (n) => n >>> 0;
function setU64FromNum(view, byteOffset, n, isLE2) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
  view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
}

// node_modules/@noble/hashes/utils.js
function isBytes2(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
var atitle = (title) => title ? `"${title}" ` : "";
function anumber2(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
}
function abool(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abytes2(value, length, title = "") {
  if (isBytes2(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber2(length, "length");
  const bytes = isBytes2(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
}
function copyBytes2(bytes) {
  return Uint8Array.from(abytes2(bytes));
}
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new TypeError("expected hash wrapped by utils.createHasher");
  anumber2(h.outputLen);
  anumber2(h.blockLen);
  if (h.outputLen < 1 || h.blockLen < 1)
    throw new Error("hash blockLen / outputLen must be >= 1");
}
var aobject = (value, label) => {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError((label === "object" ? "" : `"${label}" `) + "expected object, got type=" + typeof value);
};
var aopts = (value, label) => {
  aobject(value, label);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null)
    throw new TypeError(`"${label}" expected plain object`);
  if (Object.hasOwn(value, "__proto__"))
    throw new TypeError(`"${label}.__proto__" is not allowed`);
};
function aexists2(instance, checkFinished = true) {
  if (instance.destroyed)
    throw new Error("hash was destroyed");
  if (checkFinished && instance.finished)
    throw new Error("digest() was already called");
}
function aoutput2(out, instance) {
  abytes2(out, void 0, "output");
  const min = instance.outputLen;
  if (!(out.length >= min)) {
    throw new RangeError('"output" expected length >= ' + min);
  }
}
function u8(arr) {
  return new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
}
function u32(arr) {
  return new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
}
function clean2(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView2(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
function rotr2(word, shift) {
  return word << 32 - shift | word >>> shift;
}
var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
function byteSwap(word) {
  return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
}
var swap8IfBE = isLE ? (n) => n : (n) => byteSwap(n) >>> 0;
function byteSwap32(arr) {
  for (let i = 0; i < arr.length; i++) {
    arr[i] = byteSwap(arr[i]);
  }
  return arr;
}
var swap32IfBE = isLE ? (u) => u : byteSwap32;
var hasHexBuiltin2 = /* @__PURE__ */ (() => (
  // @ts-ignore
  typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
))();
var hexes2 = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function bytesToHex2(bytes) {
  abytes2(bytes);
  if (hasHexBuiltin2)
    return bytes.toHex();
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += hexes2[bytes[i]];
  }
  return hex;
}
function concatBytes2(...arrays) {
  let sum = 0;
  for (let i = 0; i < arrays.length; i++) {
    const a = arrays[i];
    abytes2(a);
    sum += a.length;
  }
  const res = new Uint8Array(sum);
  for (let i = 0, pad = 0; i < arrays.length; i++) {
    const a = arrays[i];
    res.set(a, pad);
    pad += a.length;
  }
  return res;
}
function checkOpts(defaults, opts, title = "opts") {
  aopts(defaults, "defaults");
  if (opts !== void 0)
    aopts(opts, title);
  const merged = Object.assign(/* @__PURE__ */ Object.create(null), defaults, opts);
  return merged;
}
function createHasher2(hashCons, info = {}) {
  if (typeof hashCons !== "function")
    throw new TypeError('"hashCons" expected function, got type=' + typeof hashCons);
  info = checkOpts({}, info, "info");
  const hashC = (msg, opts) => hashCons(opts).update(msg).digest();
  const tmp = hashCons(void 0);
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.canXOF = tmp.canXOF;
  hashC.create = (opts) => hashCons(opts);
  Object.assign(hashC, info);
  return Object.freeze(hashC);
}
function randomBytes2(bytesLength = 32) {
  anumber2(bytesLength, "bytesLength");
  const cr = typeof globalThis === "object" ? globalThis.crypto : null;
  if (typeof cr?.getRandomValues !== "function")
    throw new Error("crypto.getRandomValues must be defined");
  if (bytesLength > 65536)
    throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
  return cr.getRandomValues(new Uint8Array(bytesLength));
}
var oidNist = (suffix) => ({
  // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
  // Larger suffix values would need base-128 OID encoding and a different length byte.
  oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
});

// node_modules/@noble/hashes/_md.js
function Chi2(a, b, c) {
  return a & b ^ ~a & c;
}
function Maj2(a, b, c) {
  return a & b ^ a & c ^ b & c;
}
var HashMD2 = class {
  blockLen;
  outputLen;
  canXOF = false;
  padOffset;
  isLE;
  // For partial updates less than block size
  buffer;
  view;
  finished = false;
  length = 0;
  pos = 0;
  destroyed = false;
  constructor(blockLen, outputLen, padOffset, isLE2) {
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE2;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView2(this.buffer);
  }
  update(data) {
    aexists2(this);
    abytes2(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    let processed = false;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        const dataView = createView2(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        processed = true;
        continue;
      }
      buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
        processed = true;
      }
    }
    this.length += data.length;
    if (processed)
      this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists2(this);
    aoutput2(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE: isLE2 } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    buffer.fill(0, pos);
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      buffer.fill(0);
    }
    setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
    this.process(view, 0);
    this.roundClean();
    const oview = out === buffer ? view : createView2(out);
    const len = this.outputLen;
    const outLen = len / 4;
    const state = this.get();
    if (len % 4 || outLen > state.length)
      throw new Error("invalid outputLen");
    for (let i = 0; i < outLen; i++)
      oview.setUint32(4 * i, state[i], isLE2);
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneIntoMeta(to) {
    const { buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (pos)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
var SHA256_IV2 = /* @__PURE__ */ Uint32Array.from([
  1779033703,
  3144134277,
  1013904242,
  2773480762,
  1359893119,
  2600822924,
  528734635,
  1541459225
]);

// node_modules/@noble/hashes/_blake.js
function G1s(a, b, c, d, x) {
  a = a + b + x | 0;
  d = rotr2(d ^ a, 16);
  c = c + d | 0;
  b = rotr2(b ^ c, 12);
  return { a, b, c, d };
}
function G2s(a, b, c, d, x) {
  a = a + b + x | 0;
  d = rotr2(d ^ a, 8);
  c = c + d | 0;
  b = rotr2(b ^ c, 7);
  return { a, b, c, d };
}

// node_modules/@noble/hashes/blake2.js
var _BLAKE2 = class {
  buffer;
  buffer32;
  finished = false;
  destroyed = false;
  length = 0;
  pos = 0;
  blockLen;
  outputLen;
  canXOF = false;
  constructor(blockLen, outputLen) {
    anumber2(blockLen);
    anumber2(outputLen);
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.buffer = new Uint8Array(blockLen);
    this.buffer32 = u32(this.buffer);
  }
  update(data) {
    aexists2(this);
    abytes2(data);
    const { blockLen, buffer, buffer32 } = this;
    const len = data.length;
    const offset = data.byteOffset;
    const buf = data.buffer;
    for (let pos = 0; pos < len; ) {
      if (this.pos === blockLen) {
        swap32IfBE(buffer32);
        this.compress(buffer32, 0, false);
        swap32IfBE(buffer32);
        this.pos = 0;
      }
      const take = Math.min(blockLen - this.pos, len - pos);
      const dataOffset = offset + pos;
      if (take === blockLen && !(dataOffset % 4) && pos + take < len) {
        const data32 = new Uint32Array(buf, dataOffset, Math.floor((len - pos) / 4));
        swap32IfBE(data32);
        for (let pos32 = 0; pos + blockLen < len; pos32 += buffer32.length, pos += blockLen) {
          this.length += blockLen;
          this.compress(data32, pos32, false);
        }
        swap32IfBE(data32);
        continue;
      }
      buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      this.length += take;
      pos += take;
    }
    return this;
  }
  digestInto(out) {
    aexists2(this);
    aoutput2(out, this);
    if (out.byteOffset & 3)
      throw new RangeError('"output" expected 4-byte aligned byteOffset, got ' + out.byteOffset);
    const { pos, buffer32 } = this;
    this.finished = true;
    this.buffer.fill(0, pos);
    swap32IfBE(buffer32);
    this.compress(buffer32, 0, true);
    swap32IfBE(buffer32);
    const state = this.get();
    const out32 = out === this.buffer ? buffer32 : u32(out);
    const full = Math.floor(this.outputLen / 4);
    for (let i = 0; i < full; i++)
      out32[i] = swap8IfBE(state[i]);
    const tail = this.outputLen % 4;
    if (!tail)
      return;
    const off = full * 4;
    const word = state[full];
    for (let i = 0; i < tail; i++)
      out[off + i] = word >>> 8 * i;
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneInto(to) {
    const { buffer, length, finished, destroyed, outputLen, pos } = this;
    to ||= new this.constructor({ dkLen: outputLen });
    to.set(...this.get());
    to.buffer.set(buffer);
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    to.outputLen = outputLen;
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
function _compress(s, offset, msg, rounds, v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15) {
  let j = 0;
  for (let i = 0; i < rounds; i++) {
    ({ a: v0, b: v4, c: v8, d: v12 } = G1s(v0, v4, v8, v12, msg[offset + s[j++]]));
    ({ a: v0, b: v4, c: v8, d: v12 } = G2s(v0, v4, v8, v12, msg[offset + s[j++]]));
    ({ a: v1, b: v5, c: v9, d: v13 } = G1s(v1, v5, v9, v13, msg[offset + s[j++]]));
    ({ a: v1, b: v5, c: v9, d: v13 } = G2s(v1, v5, v9, v13, msg[offset + s[j++]]));
    ({ a: v2, b: v6, c: v10, d: v14 } = G1s(v2, v6, v10, v14, msg[offset + s[j++]]));
    ({ a: v2, b: v6, c: v10, d: v14 } = G2s(v2, v6, v10, v14, msg[offset + s[j++]]));
    ({ a: v3, b: v7, c: v11, d: v15 } = G1s(v3, v7, v11, v15, msg[offset + s[j++]]));
    ({ a: v3, b: v7, c: v11, d: v15 } = G2s(v3, v7, v11, v15, msg[offset + s[j++]]));
    ({ a: v0, b: v5, c: v10, d: v15 } = G1s(v0, v5, v10, v15, msg[offset + s[j++]]));
    ({ a: v0, b: v5, c: v10, d: v15 } = G2s(v0, v5, v10, v15, msg[offset + s[j++]]));
    ({ a: v1, b: v6, c: v11, d: v12 } = G1s(v1, v6, v11, v12, msg[offset + s[j++]]));
    ({ a: v1, b: v6, c: v11, d: v12 } = G2s(v1, v6, v11, v12, msg[offset + s[j++]]));
    ({ a: v2, b: v7, c: v8, d: v13 } = G1s(v2, v7, v8, v13, msg[offset + s[j++]]));
    ({ a: v2, b: v7, c: v8, d: v13 } = G2s(v2, v7, v8, v13, msg[offset + s[j++]]));
    ({ a: v3, b: v4, c: v9, d: v14 } = G1s(v3, v4, v9, v14, msg[offset + s[j++]]));
    ({ a: v3, b: v4, c: v9, d: v14 } = G2s(v3, v4, v9, v14, msg[offset + s[j++]]));
  }
  return { v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15 };
}

// node_modules/@noble/hashes/blake3.js
var B3_Flags = {
  CHUNK_START: 1,
  CHUNK_END: 2,
  PARENT: 4,
  ROOT: 8,
  KEYED_HASH: 16,
  DERIVE_KEY_CONTEXT: 32,
  DERIVE_KEY_MATERIAL: 64
};
var B3_IV = /* @__PURE__ */ SHA256_IV2.slice();
var B3_SIGMA = /* @__PURE__ */ (() => {
  const Id = Array.from({ length: 16 }, (_, i) => i);
  const permute = (arr) => [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8].map((i) => arr[i]);
  const res = [];
  for (let i = 0, v = Id; i < 7; i++, v = permute(v))
    res.push(...v);
  return Uint8Array.from(res);
})();
var _BLAKE3 = class __BLAKE3 extends _BLAKE2 {
  canXOF = true;
  chunkPos = 0;
  // Position of current block in chunk
  // How many chunks we already have; exact while this stays within
  // JS's safe-integer range.
  chunksDone = 0;
  flags = 0 | 0;
  IV;
  state;
  stack = [];
  // Output
  posOut = 0;
  bufferOut32 = new Uint32Array(16);
  bufferOut;
  // Index of output chunk; exact while this stays within JS's
  // safe-integer range.
  chunkOut = 0;
  enableXOF = true;
  constructor(opts = {}, flags = 0) {
    opts = checkOpts({}, opts);
    super(64, opts.dkLen === void 0 ? 32 : opts.dkLen);
    const { key: key2, context } = opts;
    const hasContext = context !== void 0;
    if (key2 !== void 0) {
      if (hasContext)
        throw new Error('cannot use both "key" and "context"');
      abytes2(key2, 32, "key");
      const k = copyBytes2(key2);
      this.IV = u32(k);
      swap32IfBE(this.IV);
      this.flags = flags | B3_Flags.KEYED_HASH;
    } else if (hasContext) {
      abytes2(context, void 0, "context");
      const ctx = context;
      const contextKey = new __BLAKE3({ dkLen: 32 }, B3_Flags.DERIVE_KEY_CONTEXT).update(ctx).digest();
      this.IV = u32(contextKey);
      swap32IfBE(this.IV);
      this.flags = flags | B3_Flags.DERIVE_KEY_MATERIAL;
    } else {
      this.IV = B3_IV;
      this.flags = flags;
    }
    this.state = this.IV.slice();
    this.bufferOut = u8(this.bufferOut32);
  }
  // _BLAKE2's scalar-state hooks are unused here: BLAKE3 keeps its tree/XOF state in arrays and
  // copies it directly in _cloneInto().
  get() {
    return [];
  }
  set() {
  }
  // Truncated chunk/parent compression: seed v8..v15 as IV[0..3], t0, t1,
  // block length, and flags, then keep only the first 8 output words.
  b2Compress(counter, flags, buf, bufPos = 0) {
    const { state: s, pos } = this;
    const t0 = fromNumL(counter);
    const t1 = fromNumH(counter);
    const { v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15 } = _compress(B3_SIGMA, bufPos, buf, 7, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], B3_IV[0], B3_IV[1], B3_IV[2], B3_IV[3], t0, t1, pos, flags);
    s[0] = v0 ^ v8;
    s[1] = v1 ^ v9;
    s[2] = v2 ^ v10;
    s[3] = v3 ^ v11;
    s[4] = v4 ^ v12;
    s[5] = v5 ^ v13;
    s[6] = v6 ^ v14;
    s[7] = v7 ^ v15;
  }
  compress(buf, bufPos = 0, isLast = false) {
    let flags = this.flags;
    if (!this.chunkPos)
      flags |= B3_Flags.CHUNK_START;
    if (this.chunkPos === 15 || isLast)
      flags |= B3_Flags.CHUNK_END;
    if (!isLast)
      this.pos = this.blockLen;
    this.b2Compress(this.chunksDone, flags, buf, bufPos);
    this.chunkPos += 1;
    if (this.chunkPos === 16 || isLast) {
      let chunk = this.state;
      this.state = this.IV.slice();
      for (let last, chunks = this.chunksDone + 1; isLast || !(chunks & 1); chunks = Math.floor(chunks / 2)) {
        if (!(last = this.stack.pop()))
          break;
        this.buffer32.set(last, 0);
        this.buffer32.set(chunk, 8);
        this.pos = this.blockLen;
        this.b2Compress(0, this.flags | B3_Flags.PARENT, this.buffer32, 0);
        chunk = this.state;
        this.state = this.IV.slice();
      }
      this.chunksDone++;
      this.chunkPos = 0;
      this.stack.push(chunk);
    }
    this.pos = 0;
  }
  // Overriding hides _BLAKE2's flat implementation, which would otherwise be inherited
  // and silently miss the tree state (CV stack, chunk counters; get()/set() are stubs here).
  _cloneInto(to) {
    const staleOutput = !!to && to.finished && !to.destroyed;
    to = super._cloneInto(to);
    const { IV, flags, state, chunkPos, posOut, chunkOut, stack, chunksDone } = this;
    to.state.set(state);
    to.stack = stack.map((i) => Uint32Array.from(i));
    if (IV === B3_IV) {
      if (to.IV !== B3_IV)
        clean2(to.IV);
      to.IV = B3_IV;
    } else if (to.IV === B3_IV) {
      to.IV = IV.slice();
    } else {
      to.IV.set(IV);
    }
    to.flags = flags;
    to.chunkPos = chunkPos;
    to.chunksDone = chunksDone;
    to.posOut = posOut;
    to.chunkOut = chunkOut;
    to.enableXOF = this.enableXOF;
    if (this.finished) {
      to.bufferOut32.set(this.bufferOut32);
    } else if (staleOutput) {
      clean2(to.bufferOut32);
    }
    return to;
  }
  destroy() {
    this.destroyed = true;
    clean2(this.state, this.buffer32, this.bufferOut32);
    if (this.IV !== B3_IV)
      clean2(this.IV);
    clean2(...this.stack);
  }
  // Root/XOF compression: rerun the same ROOT inputs with incrementing output
  // counter `t` and materialize all 16 output words.
  // Same as b2Compress, but doesn't modify state and returns 16 u32 array (instead of 8)
  b2CompressOut() {
    const { state: s, pos, flags, buffer32, bufferOut32: out32 } = this;
    const outCounter = this.chunkOut++;
    const t0 = fromNumL(outCounter);
    const t1 = fromNumH(outCounter);
    swap32IfBE(buffer32);
    const { v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15 } = _compress(B3_SIGMA, 0, buffer32, 7, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], B3_IV[0], B3_IV[1], B3_IV[2], B3_IV[3], t0, t1, pos, flags);
    out32[0] = v0 ^ v8;
    out32[1] = v1 ^ v9;
    out32[2] = v2 ^ v10;
    out32[3] = v3 ^ v11;
    out32[4] = v4 ^ v12;
    out32[5] = v5 ^ v13;
    out32[6] = v6 ^ v14;
    out32[7] = v7 ^ v15;
    out32[8] = s[0] ^ v8;
    out32[9] = s[1] ^ v9;
    out32[10] = s[2] ^ v10;
    out32[11] = s[3] ^ v11;
    out32[12] = s[4] ^ v12;
    out32[13] = s[5] ^ v13;
    out32[14] = s[6] ^ v14;
    out32[15] = s[7] ^ v15;
    swap32IfBE(buffer32);
    swap32IfBE(out32);
    this.posOut = 0;
  }
  finish() {
    if (this.finished)
      return;
    this.finished = true;
    this.buffer.fill(0, this.pos);
    let flags = this.flags | B3_Flags.ROOT;
    if (this.stack.length) {
      flags |= B3_Flags.PARENT;
      swap32IfBE(this.buffer32);
      this.compress(this.buffer32, 0, true);
      swap32IfBE(this.buffer32);
      this.chunksDone = 0;
      this.pos = this.blockLen;
    } else {
      flags |= (!this.chunkPos ? B3_Flags.CHUNK_START : 0) | B3_Flags.CHUNK_END;
    }
    this.flags = flags;
    this.b2CompressOut();
  }
  writeInto(out) {
    aexists2(this, false);
    abytes2(out);
    this.finish();
    const { blockLen, bufferOut } = this;
    for (let pos = 0, len = out.length; pos < len; ) {
      if (this.posOut >= blockLen)
        this.b2CompressOut();
      const take = Math.min(blockLen - this.posOut, len - pos);
      out.set(bufferOut.subarray(this.posOut, this.posOut + take), pos);
      this.posOut += take;
      pos += take;
    }
    return out;
  }
  xofInto(out) {
    if (!this.enableXOF)
      throw new Error("no XOF after digest()");
    return this.writeInto(out);
  }
  xof(bytes) {
    anumber2(bytes);
    return this.xofInto(new Uint8Array(bytes));
  }
  digestInto(out) {
    aoutput2(out, this);
    if (this.finished)
      throw new Error("digest() was already called");
    this.enableXOF = false;
    this.writeInto(out.length === this.outputLen ? out : out.subarray(0, this.outputLen));
    this.destroy();
  }
  digest() {
    const out = new Uint8Array(this.outputLen);
    this.digestInto(out);
    return out;
  }
};
var blake3 = /* @__PURE__ */ createHasher2((opts = {}) => new _BLAKE3(opts));

// node_modules/@noble/hashes/sha2.js
var SHA256_K = /* @__PURE__ */ Uint32Array.from([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
var SHA256_W = /* @__PURE__ */ new Uint32Array(64);
var SHA2_32B = class extends HashMD2 {
  // We cannot use array here since array allows indexing by variable
  // which means optimizer/compiler cannot use registers.
  // Numeric initializers matter: starting the fields as `undefined` changes
  // V8's field representation and makes sha256 3x slower (measured).
  A = 0;
  B = 0;
  C = 0;
  D = 0;
  E = 0;
  F = 0;
  G = 0;
  H = 0;
  constructor(outputLen, IV) {
    super(64, outputLen, 8, false);
    this.A = IV[0] | 0;
    this.B = IV[1] | 0;
    this.C = IV[2] | 0;
    this.D = IV[3] | 0;
    this.E = IV[4] | 0;
    this.F = IV[5] | 0;
    this.G = IV[6] | 0;
    this.H = IV[7] | 0;
  }
  get() {
    const { A, B: B2, C, D: D2, E, F: F2, G, H } = this;
    return [A, B2, C, D2, E, F2, G, H];
  }
  // prettier-ignore
  set(A, B2, C, D2, E, F2, G, H) {
    this.A = A | 0;
    this.B = B2 | 0;
    this.C = C | 0;
    this.D = D2 | 0;
    this.E = E | 0;
    this.F = F2 | 0;
    this.G = G | 0;
    this.H = H | 0;
  }
  _cloneInto(to) {
    (to ||= new this.constructor()).set(...this.get());
    return this._cloneIntoMeta(to);
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      SHA256_W[i] = view.getUint32(offset, false);
    for (let i = 16; i < 64; i++) {
      const W15 = SHA256_W[i - 15];
      const W2 = SHA256_W[i - 2];
      const s0 = rotr2(W15, 7) ^ rotr2(W15, 18) ^ W15 >>> 3;
      const s1 = rotr2(W2, 17) ^ rotr2(W2, 19) ^ W2 >>> 10;
      SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
    }
    let { A, B: B2, C, D: D2, E, F: F2, G, H } = this;
    for (let i = 0; i < 64; i++) {
      const sigma1 = rotr2(E, 6) ^ rotr2(E, 11) ^ rotr2(E, 25);
      const T1 = H + sigma1 + Chi2(E, F2, G) + SHA256_K[i] + SHA256_W[i] | 0;
      const sigma0 = rotr2(A, 2) ^ rotr2(A, 13) ^ rotr2(A, 22);
      const T2 = sigma0 + Maj2(A, B2, C) | 0;
      H = G;
      G = F2;
      F2 = E;
      E = D2 + T1 | 0;
      D2 = C;
      C = B2;
      B2 = A;
      A = T1 + T2 | 0;
    }
    A = A + this.A | 0;
    B2 = B2 + this.B | 0;
    C = C + this.C | 0;
    D2 = D2 + this.D | 0;
    E = E + this.E | 0;
    F2 = F2 + this.F | 0;
    G = G + this.G | 0;
    H = H + this.H | 0;
    this.set(A, B2, C, D2, E, F2, G, H);
  }
  roundClean() {
    clean2(SHA256_W);
  }
  destroy() {
    this.destroyed = true;
    this.set(0, 0, 0, 0, 0, 0, 0, 0);
    clean2(this.buffer);
  }
};
var _SHA256 = class extends SHA2_32B {
  constructor() {
    super(32, SHA256_IV2);
  }
};
var sha256 = /* @__PURE__ */ createHasher2(
  () => new _SHA256(),
  /* @__PURE__ */ oidNist(1)
);

// node_modules/@noble/post-quantum/node_modules/@noble/curves/utils.js
function aobject2(value, title = "object") {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
  return value;
}
var atitle2 = (title) => title ? `"${title}" ` : "";
function abool2(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle2(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function validateObject2(object, fields2 = {}, optFields = {}, title = "object") {
  aobject2(object, title);
  aobject2(fields2, "fields");
  aobject2(optFields, "optFields");
  function checkField(fieldName, expectedType, isOpt) {
    const label = title === "object" ? `param "${String(fieldName)}"` : `"${title}.${String(fieldName)}"`;
    const val = object[fieldName];
    if (!Object.hasOwn(object, fieldName) && (isOpt ? val !== void 0 : expectedType !== "function")) {
      throw new TypeError(`${label} is invalid: expected own property`);
    }
    if (isOpt && val === void 0)
      return;
    const current = typeof val;
    if (current !== expectedType || val === null)
      throw new TypeError(`${label} is invalid: expected ${expectedType}, got ${current}`);
  }
  const iter = (f, isOpt) => Object.entries(f).forEach(([k, v]) => checkField(k, v, isOpt));
  iter(fields2, false);
  iter(optFields, true);
}

// node_modules/@noble/hashes/sha3.js
var _0n6 = BigInt(0);
var _1n6 = BigInt(1);
var _2n4 = BigInt(2);
var _7n2 = BigInt(7);
var _256n = BigInt(256);
var _0x71n = BigInt(113);
var SHA3_PI = [];
var SHA3_ROTL = [];
var _SHA3_IOTA = [];
for (let round = 0, R = _1n6, x = 1, y = 0; round < 24; round++) {
  [x, y] = [y, (2 * x + 3 * y) % 5];
  SHA3_PI.push(2 * (5 * y + x));
  SHA3_ROTL.push((round + 1) * (round + 2) / 2 % 64);
  let t = _0n6;
  for (let j = 0; j < 7; j++) {
    R = (R << _1n6 ^ (R >> _7n2) * _0x71n) % _256n;
    if (R & _2n4)
      t ^= _1n6 << (_1n6 << BigInt(j)) - _1n6;
  }
  _SHA3_IOTA.push(t);
}
var IOTAS = split2(_SHA3_IOTA, true);
var SHA3_IOTA_H = IOTAS[0];
var SHA3_IOTA_L = IOTAS[1];
var rotlSH = (h, l, s) => h << s | l >>> 32 - s;
var rotlSL = (h, l, s) => l << s | h >>> 32 - s;
var rotlBH = (h, l, s) => l << s - 32 | h >>> 64 - s;
var rotlBL = (h, l, s) => h << s - 32 | l >>> 64 - s;
var rotlH = (h, l, s) => s > 32 ? rotlBH(h, l, s) : rotlSH(h, l, s);
var rotlL = (h, l, s) => s > 32 ? rotlBL(h, l, s) : rotlSL(h, l, s);
var B = new Uint32Array(5 * 2);
function keccakP(s, rounds = 24) {
  if (!(s instanceof Uint32Array))
    throw new TypeError('"s" expected Uint32Array(50), got type=' + typeof s);
  if (s.length !== 50)
    throw new RangeError('"s" expected Uint32Array(50), got length=' + s.length);
  anumber2(rounds, "rounds");
  if (rounds < 1 || rounds > 24)
    throw new Error('"rounds" expected integer 1..24');
  for (let round = 24 - rounds; round < 24; round++) {
    for (let x = 0; x < 10; x++)
      B[x] = s[x] ^ s[x + 10] ^ s[x + 20] ^ s[x + 30] ^ s[x + 40];
    for (let x = 0; x < 10; x += 2) {
      const idx1 = (x + 8) % 10;
      const idx0 = (x + 2) % 10;
      const B0 = B[idx0];
      const B1 = B[idx0 + 1];
      const Th = rotlH(B0, B1, 1) ^ B[idx1];
      const Tl = rotlL(B0, B1, 1) ^ B[idx1 + 1];
      for (let y = 0; y < 50; y += 10) {
        s[x + y] ^= Th;
        s[x + y + 1] ^= Tl;
      }
    }
    let curH = s[2];
    let curL = s[3];
    for (let t = 0; t < 24; t++) {
      const shift = SHA3_ROTL[t];
      const Th = rotlH(curH, curL, shift);
      const Tl = rotlL(curH, curL, shift);
      const PI = SHA3_PI[t];
      curH = s[PI];
      curL = s[PI + 1];
      s[PI] = Th;
      s[PI + 1] = Tl;
    }
    for (let y = 0; y < 50; y += 10) {
      const b0 = s[y], b1 = s[y + 1], b2 = s[y + 2], b3 = s[y + 3];
      s[y] ^= ~s[y + 2] & s[y + 4];
      s[y + 1] ^= ~s[y + 3] & s[y + 5];
      s[y + 2] ^= ~s[y + 4] & s[y + 6];
      s[y + 3] ^= ~s[y + 5] & s[y + 7];
      s[y + 4] ^= ~s[y + 6] & s[y + 8];
      s[y + 5] ^= ~s[y + 7] & s[y + 9];
      s[y + 6] ^= ~s[y + 8] & b0;
      s[y + 7] ^= ~s[y + 9] & b1;
      s[y + 8] ^= ~b0 & b2;
      s[y + 9] ^= ~b1 & b3;
    }
    s[0] ^= SHA3_IOTA_H[round];
    s[1] ^= SHA3_IOTA_L[round];
  }
  clean2(B);
}
var Keccak = class _Keccak {
  state;
  pos = 0;
  posOut = 0;
  finished = false;
  state32;
  destroyed = false;
  blockLen;
  suffix;
  outputLen;
  canXOF;
  enableXOF = false;
  rounds;
  // NOTE: we accept arguments in bytes instead of bits here.
  constructor(blockLen, suffix, outputLen, enableXOF = false, rounds = 24) {
    anumber2(blockLen, "blockLen");
    anumber2(suffix, "suffix");
    anumber2(rounds, "rounds");
    abool(enableXOF, "enableXOF");
    this.blockLen = blockLen;
    this.suffix = suffix;
    this.outputLen = outputLen;
    this.enableXOF = enableXOF;
    this.canXOF = enableXOF;
    this.rounds = rounds;
    anumber2(outputLen, "outputLen");
    if (!(0 < blockLen && blockLen < 200))
      throw new Error('"blockLen" must be 1..199');
    this.state = new Uint8Array(200);
    this.state32 = u32(this.state);
  }
  clone() {
    return this._cloneInto();
  }
  keccak() {
    swap32IfBE(this.state32);
    keccakP(this.state32, this.rounds);
    swap32IfBE(this.state32);
    this.posOut = 0;
    this.pos = 0;
  }
  update(data) {
    aexists2(this);
    abytes2(data);
    const { blockLen, state, state32 } = this;
    const len = data.length;
    const canUseU32 = blockLen % 4 === 0 && data.byteOffset % 4 === 0;
    const blockLen32 = blockLen / 4;
    const data32 = canUseU32 && len >= blockLen ? u32(data) : void 0;
    for (let pos = 0; pos < len; ) {
      if (data32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
        for (let i = 0, o = pos / 4; i < blockLen32; i++)
          state32[i] ^= data32[o + i];
        pos += blockLen;
        this.pos = blockLen;
        this.keccak();
        continue;
      }
      const take = Math.min(blockLen - this.pos, len - pos);
      for (let i = 0; i < take; i++)
        state[this.pos++] ^= data[pos++];
      if (this.pos === blockLen)
        this.keccak();
    }
    return this;
  }
  finish() {
    if (this.finished)
      return;
    this.finished = true;
    const { state, suffix, pos, blockLen } = this;
    state[pos] ^= suffix;
    if ((suffix & 128) !== 0 && pos === blockLen - 1)
      this.keccak();
    state[blockLen - 1] ^= 128;
    this.keccak();
  }
  writeInto(out) {
    aexists2(this, false);
    abytes2(out);
    this.finish();
    const bufferOut = this.state;
    const { blockLen } = this;
    for (let pos = 0, len = out.length; pos < len; ) {
      if (this.posOut >= blockLen)
        this.keccak();
      const take = Math.min(blockLen - this.posOut, len - pos);
      out.set(bufferOut.subarray(this.posOut, this.posOut + take), pos);
      this.posOut += take;
      pos += take;
    }
    return out;
  }
  xofInto(out) {
    if (!this.enableXOF)
      throw new Error("XOF is not enabled");
    return this.writeInto(out);
  }
  xof(bytes) {
    anumber2(bytes);
    return this.xofInto(new Uint8Array(bytes));
  }
  digestInto(out) {
    aoutput2(out, this);
    if (this.finished)
      throw new Error("digest() was already called");
    this.writeInto(out.length === this.outputLen ? out : out.subarray(0, this.outputLen));
    this.destroy();
  }
  digest() {
    const out = new Uint8Array(this.outputLen);
    this.digestInto(out);
    return out;
  }
  destroy() {
    this.destroyed = true;
    clean2(this.state);
  }
  _cloneInto(to) {
    const { blockLen, suffix, outputLen, rounds, enableXOF } = this;
    to ||= new _Keccak(blockLen, suffix, outputLen, enableXOF, rounds);
    to.blockLen = blockLen;
    to.state32.set(this.state32);
    to.pos = this.pos;
    to.posOut = this.posOut;
    to.finished = this.finished;
    to.rounds = rounds;
    to.suffix = suffix;
    to.outputLen = outputLen;
    to.enableXOF = enableXOF;
    to.canXOF = this.canXOF;
    to.destroyed = this.destroyed;
    return to;
  }
};
var genShake = (suffix, blockLen, outputLen, info = {}) => createHasher2((opts = {}) => {
  opts = checkOpts({}, opts);
  return new Keccak(blockLen, suffix, opts.dkLen === void 0 ? outputLen : opts.dkLen, true);
}, info);
var shake128 = /* @__PURE__ */ genShake(31, 168, 16, /* @__PURE__ */ oidNist(11));
var shake256 = /* @__PURE__ */ genShake(31, 136, 32, /* @__PURE__ */ oidNist(12));

// node_modules/@noble/post-quantum/node_modules/@noble/curves/abstract/fft.js
function checkU32(n, title = "n") {
  if (typeof n !== "number")
    throw new TypeError(`wrong u32 integer "${title}": expected number, got type=${typeof n}`);
  if (!Number.isSafeInteger(n) || n < 0 || n > 4294967295)
    throw new RangeError(`wrong u32 integer "${title}": expected 0..4294967295, got ${n}`);
  return n;
}
function isPowerOfTwo(x) {
  checkU32(x, "x");
  return (x & x - 1) === 0 && x !== 0;
}
function reverseBits(n, bits) {
  checkU32(n);
  if (typeof bits !== "number")
    throw new TypeError('"bits" expected number, got type=' + typeof bits);
  if (!Number.isSafeInteger(bits) || bits < 0 || bits > 32)
    throw new Error(`expected integer 0 <= bits <= 32, got ${bits}`);
  let reversed = 0;
  for (let i = 0; i < bits; i++, n >>>= 1)
    reversed = reversed << 1 | n & 1;
  return reversed >>> 0;
}
function log2(n) {
  checkU32(n);
  return 31 - Math.clz32(n);
}
function bitReversalInplace(values) {
  if (!values || typeof values !== "object" || typeof values.length !== "number")
    throw new TypeError('"values" expected array-like, got type=' + typeof values);
  const n = values.length;
  if (!isPowerOfTwo(n))
    throw new Error("expected positive power-of-two length, got " + n);
  const bits = log2(n);
  for (let i = 0; i < n; i++) {
    const j = reverseBits(i, bits);
    if (i < j) {
      const tmp = values[i];
      values[i] = values[j];
      values[j] = tmp;
    }
  }
  return values;
}
var FFTCore = (F2, coreOpts) => {
  validateObject2(coreOpts, { N: "number", roots: "object", dit: "boolean" }, { invertButterflies: "boolean", skipStages: "number", brp: "boolean" }, "coreOpts");
  const { N: N2, roots, dit, invertButterflies = false, skipStages = 0, brp = true } = coreOpts;
  checkU32(N2, "coreOpts.N");
  const bits = log2(N2);
  if (!isPowerOfTwo(N2))
    throw new Error("FFT: Polynomial size should be power of two");
  checkU32(skipStages, "coreOpts.skipStages");
  const maxSkipStages = bits === 0 ? 0 : bits - 1;
  if (skipStages > maxSkipStages)
    throw new Error(`FFT: wrong skipStages: expected 0 <= skipStages <= ${maxSkipStages}`);
  if (roots.length !== N2)
    throw new Error(`FFT: wrong roots length: expected ${N2}, got ${roots.length}`);
  const isDit = dit !== invertButterflies;
  return (values) => {
    if (values.length !== N2)
      throw new Error("FFT: wrong Polynomial length");
    if (dit && brp)
      bitReversalInplace(values);
    for (let i = 0, g = 1; i < bits - skipStages; i++) {
      const s = dit ? i + 1 + skipStages : bits - i;
      const m = 1 << s;
      const m2 = m >> 1;
      const stride = N2 >> s;
      for (let k = 0; k < N2; k += m) {
        for (let j = 0, grp = g++; j < m2; j++) {
          const rootPos = invertButterflies ? dit ? N2 - grp : grp : j * stride;
          const i0 = k + j;
          const i1 = k + j + m2;
          const omega = roots[rootPos];
          const b = values[i1];
          const a = values[i0];
          if (isDit) {
            const t = F2.mul(b, omega);
            values[i0] = F2.add(a, t);
            values[i1] = F2.sub(a, t);
          } else if (invertButterflies) {
            values[i0] = F2.add(b, a);
            values[i1] = F2.mul(F2.sub(b, a), omega);
          } else {
            values[i0] = F2.add(a, b);
            values[i1] = F2.mul(F2.sub(a, b), omega);
          }
        }
      }
    }
    if (!dit && brp)
      bitReversalInplace(values);
    return values;
  };
};

// node_modules/@noble/post-quantum/utils.js
var abytesDoc = abytes2;
var randomBytes3 = randomBytes2;
function aarray2(item, title, inner = () => {
}) {
  if (!Array.isArray(item))
    throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
  for (let i = 0; i < item.length; i++)
    inner(item[i], `${title}[${i}]`);
  return item;
}
function aobject3(value, title = "object") {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
  return value;
}
function equalBytes2(a, b) {
  a = abytes2(a);
  b = abytes2(b);
  if (a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++)
    diff |= a[i] ^ b[i];
  return diff === 0;
}
function validateOpts(opts) {
  if (isBytes2(opts))
    throw new TypeError('"opts" expected object, got Uint8Array');
  aobject3(opts, "opts");
  const proto = Object.getPrototypeOf(opts);
  if (proto !== null && proto !== Object.prototype)
    throw new TypeError('"opts" expected a plain object');
}
var VER_OPT_KEYS = /* @__PURE__ */ Object.freeze([
  "context"
]);
var SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
  "context",
  "extraEntropy"
]);
function checkOptKeys(opts, allowed) {
  validateOpts(opts);
  const normalized = Object.assign(/* @__PURE__ */ Object.create(null), opts);
  for (const [k, v] of Object.entries(normalized)) {
    if (v === void 0)
      continue;
    if (!allowed.includes(k))
      throw new TypeError('unexpected option "' + String(k) + '"; expected one of: ' + allowed.join(", "));
  }
  return Object.freeze(normalized);
}
function validateVerOpts(opts, allowed = VER_OPT_KEYS) {
  const normalized = checkOptKeys(opts, allowed);
  if (normalized.context !== void 0)
    abytes2(normalized.context, void 0, "opts.context");
  return normalized;
}
function validateSigOpts(opts, allowed = SIG_OPT_KEYS) {
  const normalized = checkOptKeys(opts, allowed);
  if (normalized.context !== void 0)
    abytes2(normalized.context, void 0, "opts.context");
  if (normalized.extraEntropy !== false && normalized.extraEntropy !== void 0)
    abytes2(normalized.extraEntropy, void 0, "opts.extraEntropy");
  return normalized;
}
function splitCoder(label, ...lengths) {
  const getLength = (c) => typeof c === "number" ? c : c.bytesLen;
  const bytesLen = lengths.reduce((sum, a) => sum + getLength(a), 0);
  return {
    bytesLen,
    encode: (bufs) => {
      const res = new Uint8Array(bytesLen);
      for (let i = 0, pos = 0; i < lengths.length; i++) {
        const c = lengths[i];
        const l = getLength(c);
        const b = typeof c === "number" ? bufs[i] : c.encode(bufs[i]);
        abytes2(b, l, label);
        res.set(b, pos);
        if (typeof c !== "number")
          b.fill(0);
        pos += l;
      }
      return res;
    },
    decode: (buf) => {
      abytes2(buf, bytesLen, label);
      const res = [];
      for (const c of lengths) {
        const l = getLength(c);
        const b = buf.subarray(0, l);
        res.push(typeof c === "number" ? b : c.decode(b));
        buf = buf.subarray(l);
      }
      return res;
    }
  };
}
function vecCoder(c, vecLen) {
  const coder = c;
  const bytesLen = vecLen * coder.bytesLen;
  return {
    bytesLen,
    encode: (u) => {
      const uArr = aarray2(u, "u");
      if (uArr.length !== vecLen)
        throw new RangeError(`vecCoder.encode: wrong length=${uArr.length}. Expected: ${vecLen}`);
      const res = new Uint8Array(bytesLen);
      for (let i = 0, pos = 0; i < uArr.length; i++) {
        const b = coder.encode(uArr[i]);
        res.set(b, pos);
        b.fill(0);
        pos += b.length;
      }
      return res;
    },
    decode: (a) => {
      abytes2(a, bytesLen);
      const r = [];
      for (let i = 0; i < a.length; i += coder.bytesLen)
        r.push(coder.decode(a.subarray(i, i + coder.bytesLen)));
      return r;
    }
  };
}
function cleanBytes(...list) {
  for (const t of list) {
    if (Array.isArray(t))
      for (const b of t)
        b.fill(0);
    else
      t.fill(0);
  }
}
function getMask(bits) {
  anumber2(bits, "bits");
  if (bits > 32)
    throw new RangeError('"bits" expected <= 32, got ' + bits);
  return bits === 32 ? 4294967295 : ~(-1 << bits) >>> 0;
}
var EMPTY = /* @__PURE__ */ Uint8Array.of();
function getMessage(msg, ctx = EMPTY) {
  abytes2(msg, void 0, "msg");
  abytes2(ctx, void 0, "ctx");
  if (ctx.length > 255)
    throw new RangeError("context should be 255 bytes or less");
  return concatBytes2(new Uint8Array([0, ctx.length]), ctx, msg);
}
var oidNistP = /* @__PURE__ */ Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2]);
var XOF_OID_OUTPUT_LEN = /* @__PURE__ */ (() => ({
  "060960864801650304020b": 32,
  // id-shake128, SHAKE128(M, 256)
  "060960864801650304020c": 64
  // id-shake256, SHAKE256(M, 512)
}))();
function checkHash(hash, requiredStrength = 0) {
  if (typeof hash !== "function" || typeof hash.create !== "function")
    throw new TypeError('"hash" expected hash function, got type=' + typeof hash);
  ahash(hash);
  anumber2(requiredStrength, "requiredStrength");
  const oid = hash.oid;
  abytes2(oid, void 0, "hash.oid");
  if (!equalBytes2(oid.subarray(0, 10), oidNistP))
    throw new Error('"hash.oid" is invalid: expected NIST hash');
  const xofLen = XOF_OID_OUTPUT_LEN[bytesToHex2(oid)];
  if (xofLen !== void 0 && hash.outputLen !== xofLen) {
    throw new Error("Pre-hash XOF output length must be " + xofLen + " bytes for this OID, got: " + hash.outputLen);
  }
  const collisionResistance = hash.outputLen * 8 / 2;
  if (requiredStrength > collisionResistance) {
    throw new Error("Pre-hash security strength too low: " + collisionResistance + ", required: " + requiredStrength);
  }
}
function getMessagePrehash(hash, msg, ctx = EMPTY) {
  checkHash(hash);
  abytes2(msg, void 0, "msg");
  abytes2(ctx, void 0, "ctx");
  if (ctx.length > 255)
    throw new RangeError("context should be 255 bytes or less");
  const hashed = hash(msg);
  return concatBytes2(new Uint8Array([1, ctx.length]), ctx, hash.oid, hashed);
}

// node_modules/@noble/post-quantum/_crystals.js
var genCrystals = (opts) => {
  const { newPoly: newPoly2, N: N2, Q: Q2, F: F2, ROOT_OF_UNITY: ROOT_OF_UNITY2, brvBits, isKyber } = opts;
  const mod2 = (a, modulo = Q2) => {
    const result = a % modulo | 0;
    return (result >= 0 ? result | 0 : modulo + result | 0) | 0;
  };
  const smod = (a, modulo = Q2) => {
    const r = mod2(a, modulo) | 0;
    return (r > modulo >> 1 ? r - modulo | 0 : r) | 0;
  };
  function getZettas() {
    const out = newPoly2(N2);
    for (let i = 0; i < N2; i++) {
      const b = reverseBits(i, brvBits);
      const p = BigInt(ROOT_OF_UNITY2) ** BigInt(b) % BigInt(Q2);
      out[i] = Number(p) | 0;
    }
    return out;
  }
  const nttZetas = getZettas();
  const inv = (_a) => {
    throw new Error("not implemented");
  };
  const field = isKyber ? {
    add: (a, b) => {
      const r = a + b | 0;
      return r >= Q2 ? r - Q2 | 0 : r;
    },
    sub: (a, b) => {
      const r = a - b | 0;
      return r < 0 ? r + Q2 | 0 : r;
    },
    mul: (a, b) => mod2((a | 0) * (b | 0)) | 0,
    inv
  } : {
    add: (a, b) => mod2((a | 0) + (b | 0)) | 0,
    sub: (a, b) => mod2((a | 0) - (b | 0)) | 0,
    mul: (a, b) => mod2((a | 0) * (b | 0)) | 0,
    inv
  };
  const nttOpts = {
    N: N2,
    roots: nttZetas,
    invertButterflies: true,
    skipStages: isKyber ? 1 : 0,
    brp: false
  };
  const dif = FFTCore(field, { dit: false, ...nttOpts });
  const dit = FFTCore(field, { dit: true, ...nttOpts });
  const NTT = {
    encode: (r) => {
      return dif(r);
    },
    decode: (r) => {
      dit(r);
      for (let i = 0; i < r.length; i++)
        r[i] = mod2(F2 * r[i]);
      return r;
    }
  };
  const bitsCoder = (d, c) => {
    for (let i = 0, bufLen = 0; i < N2; i++) {
      bufLen += d;
      if (bufLen > 32)
        getMask(bufLen);
      bufLen %= 8;
    }
    const mask = getMask(d);
    const bytesLen = d * (N2 / 8);
    return {
      bytesLen,
      encode: (poly_) => {
        const poly = poly_;
        const r = new Uint8Array(bytesLen);
        for (let i = 0, buf = 0, bufLen = 0, pos = 0; i < poly.length; i++) {
          buf |= (c.encode(poly[i]) & mask) << bufLen;
          bufLen += d;
          for (; bufLen >= 8; bufLen -= 8, buf >>= 8)
            r[pos++] = buf & 255;
        }
        return r;
      },
      decode: (bytes) => {
        const r = newPoly2(N2);
        for (let i = 0, buf = 0, bufLen = 0, pos = 0; i < bytes.length; i++) {
          buf |= bytes[i] << bufLen;
          bufLen += 8;
          for (; bufLen >= d; bufLen -= d, buf >>= d)
            r[pos++] = c.decode(buf & mask);
        }
        return r;
      }
    };
  };
  return {
    mod: mod2,
    smod,
    nttZetas,
    NTT: {
      encode: (r) => NTT.encode(r),
      decode: (r) => NTT.decode(r)
    },
    bitsCoder
  };
};
var createXofShake = (shake) => (seed2, blockLen) => {
  if (!blockLen)
    blockLen = shake.blockLen;
  const _seed = new Uint8Array(seed2.length + 2);
  _seed.set(seed2);
  const seedLen = seed2.length;
  const buf = new Uint8Array(blockLen);
  let h = shake.create({});
  let calls = 0;
  let xofs = 0;
  return {
    stats: () => ({ calls, xofs }),
    get: (x, y) => {
      _seed[seedLen + 0] = x;
      _seed[seedLen + 1] = y;
      h.destroy();
      h = shake.create({}).update(_seed);
      calls++;
      return () => {
        xofs++;
        return h.xofInto(buf);
      };
    },
    clean: () => {
      h.destroy();
      cleanBytes(buf, _seed);
    }
  };
};
var XOF128 = /* @__PURE__ */ createXofShake(shake128);
var XOF256 = /* @__PURE__ */ createXofShake(shake256);

// node_modules/@noble/post-quantum/ml-dsa.js
var INTERNAL_SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
  "extraEntropy",
  "externalMu"
]);
var INTERNAL_VER_OPT_KEYS = /* @__PURE__ */ Object.freeze(["externalMu"]);
function validateInternalOpts(opts, allowed) {
  const normalized = checkOptKeys(opts, allowed);
  if (normalized.externalMu !== void 0)
    abool2(normalized.externalMu, "opts.externalMu");
  return normalized;
}
var N = 256;
var Q = 8380417;
var ROOT_OF_UNITY = 1753;
var F = 8347681;
var D = 13;
var GAMMA2_1 = Math.floor((Q - 1) / 88) | 0;
var GAMMA2_2 = Math.floor((Q - 1) / 32) | 0;
var PARAMS = /* @__PURE__ */ (() => Object.freeze({
  2: Object.freeze({
    K: 4,
    L: 4,
    D,
    GAMMA1: 2 ** 17,
    GAMMA2: GAMMA2_1,
    TAU: 39,
    ETA: 2,
    OMEGA: 80
  }),
  3: Object.freeze({
    K: 6,
    L: 5,
    D,
    GAMMA1: 2 ** 19,
    GAMMA2: GAMMA2_2,
    TAU: 49,
    ETA: 4,
    OMEGA: 55
  }),
  5: Object.freeze({
    K: 8,
    L: 7,
    D,
    GAMMA1: 2 ** 19,
    GAMMA2: GAMMA2_2,
    TAU: 60,
    ETA: 2,
    OMEGA: 75
  })
}))();
var newPoly = (n) => new Int32Array(n);
var crystals = /* @__PURE__ */ genCrystals({
  N,
  Q,
  F,
  ROOT_OF_UNITY,
  newPoly,
  isKyber: false,
  brvBits: 8
});
var id = (n) => n;
var polyCoder = (d, compress = id, verify = id) => crystals.bitsCoder(d, {
  encode: (i) => compress(verify(i)),
  decode: (i) => verify(compress(i))
});
var polyAdd = (a_, b_) => {
  const a = a_;
  const b = b_;
  for (let i = 0; i < a.length; i++)
    a[i] = crystals.mod(a[i] + b[i]);
  return a;
};
var polySub = (a_, b_) => {
  const a = a_;
  const b = b_;
  for (let i = 0; i < a.length; i++)
    a[i] = crystals.mod(a[i] - b[i]);
  return a;
};
var polyShiftl = (p_) => {
  const p = p_;
  for (let i = 0; i < N; i++)
    p[i] <<= D;
  return p;
};
var polyChknorm = (p_, B2) => {
  const p = p_;
  for (let i = 0; i < N; i++)
    if (Math.abs(crystals.smod(p[i])) >= B2)
      return true;
  return false;
};
var MultiplyNTTs = (a_, b_) => {
  const a = a_;
  const b = b_;
  const c = newPoly(N);
  for (let i = 0; i < a.length; i++)
    c[i] = crystals.mod(a[i] * b[i]);
  return c;
};
function RejNTTPoly(xof_) {
  const xof = xof_;
  const r = newPoly(N);
  for (let j = 0; j < N; ) {
    const b = xof();
    if (b.length % 3)
      throw new Error("RejNTTPoly: unaligned block");
    for (let i = 0; j < N && i <= b.length - 3; i += 3) {
      const t = (b[i + 0] | b[i + 1] << 8 | b[i + 2] << 16) & 8388607;
      if (t < Q)
        r[j++] = t;
    }
  }
  return r;
}
function getDilithium(opts_) {
  const opts = opts_;
  const { K, L, GAMMA1, GAMMA2, TAU, ETA, OMEGA } = opts;
  const { CRH_BYTES, TR_BYTES, C_TILDE_BYTES, XOF128: XOF1282, XOF256: XOF2562, securityLevel } = opts;
  if (![2, 4].includes(ETA))
    throw new Error("Wrong ETA");
  if (![1 << 17, 1 << 19].includes(GAMMA1))
    throw new Error("Wrong GAMMA1");
  if (![GAMMA2_1, GAMMA2_2].includes(GAMMA2))
    throw new Error("Wrong GAMMA2");
  const BETA = TAU * ETA;
  const decompose = (r) => {
    const rPlus = crystals.mod(r);
    const r0 = crystals.smod(rPlus, 2 * GAMMA2) | 0;
    if (rPlus - r0 === Q - 1)
      return { r1: 0 | 0, r0: r0 - 1 | 0 };
    const r1 = Math.floor((rPlus - r0) / (2 * GAMMA2)) | 0;
    return { r1, r0 };
  };
  const HighBits = (r) => decompose(r).r1;
  const LowBits = (r) => decompose(r).r0;
  const MakeHint = (z, r) => {
    const res0 = z <= GAMMA2 || z > Q - GAMMA2 || z === Q - GAMMA2 && r === 0 ? 0 : 1;
    return res0;
  };
  const HINT_M = Math.floor((Q - 1) / (2 * GAMMA2));
  const UseHint = (h, r) => {
    const { r1, r0 } = decompose(r);
    if (h === 1)
      return r0 > 0 ? crystals.mod(r1 + 1, HINT_M) | 0 : crystals.mod(r1 - 1, HINT_M) | 0;
    return r1 | 0;
  };
  const Power2Round = (r) => {
    const rPlus = crystals.mod(r);
    const r0 = crystals.smod(rPlus, 2 ** D) | 0;
    return { r1: Math.floor((rPlus - r0) / 2 ** D) | 0, r0 };
  };
  const hintCoder = {
    bytesLen: OMEGA + K,
    encode: (h_) => {
      const h = h_;
      if (h === false)
        throw new Error("hint.encode: hint is false");
      const res = new Uint8Array(OMEGA + K);
      for (let i = 0, k = 0; i < K; i++) {
        for (let j = 0; j < N; j++)
          if (h[i][j] !== 0)
            res[k++] = j;
        res[OMEGA + i] = k;
      }
      return res;
    },
    decode: (buf) => {
      const h = [];
      let k = 0;
      for (let i = 0; i < K; i++) {
        const hi = newPoly(N);
        if (buf[OMEGA + i] < k || buf[OMEGA + i] > OMEGA)
          return false;
        for (let j = k; j < buf[OMEGA + i]; j++) {
          if (j > k && buf[j] <= buf[j - 1])
            return false;
          hi[buf[j]] = 1;
        }
        k = buf[OMEGA + i];
        h.push(hi);
      }
      for (let j = k; j < OMEGA; j++)
        if (buf[j] !== 0)
          return false;
      return h;
    }
  };
  const ETACoder = polyCoder(ETA === 2 ? 3 : 4, (i) => ETA - i, (i) => {
    if (!(-ETA <= i && i <= ETA))
      throw new Error(`malformed key s1/s3 ${i} outside of ETA range [${-ETA}, ${ETA}]`);
    return i;
  });
  const T0Coder = polyCoder(13, (i) => (1 << D - 1) - i);
  const T1Coder = polyCoder(10);
  const ZCoder = polyCoder(GAMMA1 === 1 << 17 ? 18 : 20, (i) => crystals.smod(GAMMA1 - i));
  const W1Coder = polyCoder(GAMMA2 === GAMMA2_1 ? 6 : 4);
  const W1Vec = vecCoder(W1Coder, K);
  const publicCoder = splitCoder("publicKey", 32, vecCoder(T1Coder, K));
  const secretCoder = splitCoder("secretKey", 32, 32, TR_BYTES, vecCoder(ETACoder, L), vecCoder(ETACoder, K), vecCoder(T0Coder, K));
  const sigCoder = splitCoder("signature", C_TILDE_BYTES, vecCoder(ZCoder, L), hintCoder);
  const CoefFromHalfByte = ETA === 2 ? (n) => n < 15 ? 2 - n % 5 : false : (n) => n < 9 ? 4 - n : false;
  function RejBoundedPoly(xof_) {
    const xof = xof_;
    const r = newPoly(N);
    for (let j = 0; j < N; ) {
      const b = xof();
      for (let i = 0; j < N && i < b.length; i += 1) {
        const d1 = CoefFromHalfByte(b[i] & 15);
        const d2 = CoefFromHalfByte(b[i] >> 4 & 15);
        if (d1 !== false)
          r[j++] = d1;
        if (j < N && d2 !== false)
          r[j++] = d2;
      }
    }
    return r;
  }
  const SampleInBall = (seed2) => {
    const pre = newPoly(N);
    const s = shake256.create({}).update(seed2);
    const buf = new Uint8Array(shake256.blockLen);
    s.xofInto(buf);
    const masks = buf.slice(0, 8);
    for (let i = N - TAU, pos = 8, maskPos = 0, maskBit = 0; i < N; i++) {
      let b = i + 1;
      for (; b > i; ) {
        b = buf[pos++];
        if (pos < shake256.blockLen)
          continue;
        s.xofInto(buf);
        pos = 0;
      }
      pre[i] = pre[b];
      pre[b] = 1 - ((masks[maskPos] >> maskBit++ & 1) << 1);
      if (maskBit >= 8) {
        maskPos++;
        maskBit = 0;
      }
    }
    return pre;
  };
  const polyPowerRound = (p_) => {
    const p = p_;
    const res0 = newPoly(N);
    const res1 = newPoly(N);
    for (let i = 0; i < p.length; i++) {
      const { r0, r1 } = Power2Round(p[i]);
      res0[i] = r0;
      res1[i] = r1;
    }
    return { r0: res0, r1: res1 };
  };
  const polyUseHint = (u_, h_) => {
    const u = u_;
    const h = h_;
    for (let i = 0; i < N; i++)
      u[i] = UseHint(h[i], u[i]);
    return u;
  };
  const polyMakeHint = (a_, b_) => {
    const a = a_;
    const b = b_;
    const v = newPoly(N);
    let cnt = 0;
    for (let i = 0; i < N; i++) {
      const h = MakeHint(a[i], b[i]);
      v[i] = h;
      cnt += h;
    }
    return { v, cnt };
  };
  const signRandBytes = 32;
  const seedCoder = splitCoder("seed", 32, 64, 32);
  const internal = Object.freeze({
    info: Object.freeze({ type: "internal-ml-dsa" }),
    lengths: Object.freeze({
      secretKey: secretCoder.bytesLen,
      publicKey: publicCoder.bytesLen,
      seed: 32,
      signature: sigCoder.bytesLen,
      signRand: signRandBytes
    }),
    keygen: (seed2) => {
      const seedDst = new Uint8Array(32 + 2);
      const randSeed = seed2 === void 0;
      if (randSeed)
        seed2 = randomBytes3(32);
      abytesDoc(seed2, 32, "seed");
      seedDst.set(seed2);
      if (randSeed)
        cleanBytes(seed2);
      seedDst[32] = K;
      seedDst[33] = L;
      const [rho, rhoPrime, K_] = seedCoder.decode(shake256(seedDst, { dkLen: seedCoder.bytesLen }));
      const xofPrime = XOF2562(rhoPrime);
      const s1 = [];
      for (let i = 0; i < L; i++)
        s1.push(RejBoundedPoly(xofPrime.get(i & 255, i >> 8 & 255)));
      const s2 = [];
      for (let i = L; i < L + K; i++)
        s2.push(RejBoundedPoly(xofPrime.get(i & 255, i >> 8 & 255)));
      const s1Hat = s1.map((i) => crystals.NTT.encode(i.slice()));
      const t0 = [];
      const t1 = [];
      const xof = XOF1282(rho);
      const t = newPoly(N);
      for (let i = 0; i < K; i++) {
        cleanBytes(t);
        for (let j = 0; j < L; j++) {
          const aij = RejNTTPoly(xof.get(j, i));
          polyAdd(t, MultiplyNTTs(aij, s1Hat[j]));
        }
        crystals.NTT.decode(t);
        const { r0, r1 } = polyPowerRound(polyAdd(t, s2[i]));
        t0.push(r0);
        t1.push(r1);
      }
      const publicKey = publicCoder.encode([rho, t1]);
      const tr = shake256(publicKey, { dkLen: TR_BYTES });
      const secretKey = secretCoder.encode([rho, K_, tr, s1, s2, t0]);
      xof.clean();
      xofPrime.clean();
      cleanBytes(rho, rhoPrime, K_, s1, s2, s1Hat, t, t0, t1, tr, seedDst);
      return {
        publicKey,
        secretKey
      };
    },
    getPublicKey: (secretKey) => {
      const [rho, _K, _tr, s1, s2, _t0] = secretCoder.decode(secretKey);
      const xof = XOF1282(rho);
      const s1Hat = s1.map((p) => crystals.NTT.encode(p.slice()));
      const t1 = [];
      const tmp = newPoly(N);
      for (let i = 0; i < K; i++) {
        tmp.fill(0);
        for (let j = 0; j < L; j++) {
          const aij = RejNTTPoly(xof.get(j, i));
          polyAdd(tmp, MultiplyNTTs(aij, s1Hat[j]));
        }
        crystals.NTT.decode(tmp);
        polyAdd(tmp, s2[i]);
        const { r1 } = polyPowerRound(tmp);
        t1.push(r1);
      }
      xof.clean();
      cleanBytes(tmp, s1Hat, _t0, s1, s2);
      return publicCoder.encode([rho, t1]);
    },
    // NOTE: random is optional.
    sign: (msg, secretKey, opts2 = {}) => {
      opts2 = validateSigOpts(opts2, INTERNAL_SIG_OPT_KEYS);
      opts2 = validateInternalOpts(opts2, INTERNAL_SIG_OPT_KEYS);
      const { extraEntropy: random, externalMu = false } = opts2;
      if (externalMu)
        abytesDoc(msg, CRH_BYTES, "mu");
      const ownRnd = random === false || random === void 0;
      const rnd = random === false ? new Uint8Array(32) : random === void 0 ? randomBytes3(signRandBytes) : random;
      abytesDoc(rnd, 32, "extraEntropy");
      const decoded = (() => {
        try {
          return secretCoder.decode(secretKey);
        } catch (error) {
          if (ownRnd)
            cleanBytes(rnd);
          throw error;
        }
      })();
      const [rho, _K, tr, s1, s2, t0] = decoded;
      const A = [];
      const xof = XOF1282(rho);
      for (let i = 0; i < K; i++) {
        const pv = [];
        for (let j = 0; j < L; j++)
          pv.push(RejNTTPoly(xof.get(j, i)));
        A.push(pv);
      }
      xof.clean();
      for (let i = 0; i < L; i++)
        crystals.NTT.encode(s1[i]);
      for (let i = 0; i < K; i++) {
        crystals.NTT.encode(s2[i]);
        crystals.NTT.encode(t0[i]);
      }
      const mu = externalMu ? msg : (
        // 6: µ ← H(tr||M, 512)
        //    ▷ Compute message representative µ
        shake256.create({ dkLen: CRH_BYTES }).update(tr).update(msg).digest()
      );
      const rhoprime = shake256.create({ dkLen: CRH_BYTES }).update(_K).update(rnd).update(mu).digest();
      if (ownRnd)
        cleanBytes(rnd);
      abytesDoc(rhoprime, CRH_BYTES);
      const x256 = XOF2562(rhoprime, ZCoder.bytesLen);
      main_loop: for (let kappa = 0; ; ) {
        const y = [];
        for (let i = 0; i < L; i++, kappa++)
          y.push(ZCoder.decode(x256.get(kappa & 255, kappa >> 8)()));
        const z = y.map((i) => crystals.NTT.encode(i.slice()));
        const w = [];
        for (let i = 0; i < K; i++) {
          const wi = newPoly(N);
          for (let j = 0; j < L; j++)
            polyAdd(wi, MultiplyNTTs(A[i][j], z[j]));
          crystals.NTT.decode(wi);
          w.push(wi);
        }
        const w1 = w.map((j) => j.map(HighBits));
        const cTilde = shake256.create({ dkLen: C_TILDE_BYTES }).update(mu).update(W1Vec.encode(w1)).digest();
        const cHat = crystals.NTT.encode(SampleInBall(cTilde));
        const cs1 = s1.map((i) => MultiplyNTTs(i, cHat));
        for (let i = 0; i < L; i++) {
          polyAdd(crystals.NTT.decode(cs1[i]), y[i]);
          if (polyChknorm(cs1[i], GAMMA1 - BETA)) {
            cleanBytes(cTilde, cs1, cHat, w1, w, z, y);
            continue main_loop;
          }
        }
        let cnt = 0;
        const h = [];
        for (let i = 0; i < K; i++) {
          const cs2 = crystals.NTT.decode(MultiplyNTTs(s2[i], cHat));
          const r0 = polySub(w[i], cs2).map(LowBits);
          if (polyChknorm(r0, GAMMA2 - BETA)) {
            cleanBytes(cTilde, cs1, cHat, w1, w, z, y, h, cs2, r0);
            continue main_loop;
          }
          const ct0 = crystals.NTT.decode(MultiplyNTTs(t0[i], cHat));
          if (polyChknorm(ct0, GAMMA2)) {
            cleanBytes(cTilde, cs1, cHat, w1, w, z, y, h, cs2, r0, ct0);
            continue main_loop;
          }
          polyAdd(r0, ct0);
          const hint = polyMakeHint(r0, w1[i]);
          h.push(hint.v);
          cnt += hint.cnt;
        }
        if (cnt > OMEGA) {
          cleanBytes(cTilde, cs1, cHat, w1, w, z, y, h);
          continue;
        }
        x256.clean();
        const res = sigCoder.encode([cTilde, cs1, h]);
        cleanBytes(cTilde, cs1, h, cHat, w1, w, z, y, rhoprime, s1, s2, t0, ...A);
        if (!externalMu)
          cleanBytes(mu);
        return res;
      }
      throw new Error("Unreachable code path reached, report this error");
    },
    verify: (sig, msg, publicKey, opts2 = {}) => {
      opts2 = validateInternalOpts(opts2, INTERNAL_VER_OPT_KEYS);
      const { externalMu = false } = opts2;
      if (externalMu)
        abytesDoc(msg, CRH_BYTES, "mu");
      const [rho, t1] = publicCoder.decode(publicKey);
      const tr = shake256(publicKey, { dkLen: TR_BYTES });
      if (sig.length !== sigCoder.bytesLen)
        return false;
      const [cTilde, z, h] = sigCoder.decode(sig);
      if (h === false)
        return false;
      for (let i = 0; i < L; i++)
        if (polyChknorm(z[i], GAMMA1 - BETA))
          return false;
      const mu = externalMu ? msg : (
        // 7: µ ← H(tr||M, 512)
        shake256.create({ dkLen: CRH_BYTES }).update(tr).update(msg).digest()
      );
      const c = crystals.NTT.encode(SampleInBall(cTilde));
      const zNtt = z.map((i) => i.slice());
      for (let i = 0; i < L; i++)
        crystals.NTT.encode(zNtt[i]);
      const wTick1 = [];
      const xof = XOF1282(rho);
      for (let i = 0; i < K; i++) {
        const ct12d = MultiplyNTTs(crystals.NTT.encode(polyShiftl(t1[i])), c);
        const Az = newPoly(N);
        for (let j = 0; j < L; j++) {
          const aij = RejNTTPoly(xof.get(j, i));
          polyAdd(Az, MultiplyNTTs(aij, zNtt[j]));
        }
        const wApprox = crystals.NTT.decode(polySub(Az, ct12d));
        wTick1.push(polyUseHint(wApprox, h[i]));
      }
      xof.clean();
      const c2 = shake256.create({ dkLen: C_TILDE_BYTES }).update(mu).update(W1Vec.encode(wTick1)).digest();
      for (const t of h) {
        const sum = t.reduce((acc, i) => acc + i, 0);
        if (!(sum <= OMEGA))
          return false;
      }
      for (const t of z)
        if (polyChknorm(t, GAMMA1 - BETA))
          return false;
      return equalBytes2(cTilde, c2);
    }
  });
  return Object.freeze({
    info: Object.freeze({ type: "ml-dsa" }),
    internal,
    securityLevel,
    keygen: internal.keygen,
    lengths: internal.lengths,
    getPublicKey: internal.getPublicKey,
    sign: (msg, secretKey, opts2 = {}) => {
      opts2 = validateSigOpts(opts2);
      const M = getMessage(msg, opts2.context);
      const res = internal.sign(M, secretKey, {
        extraEntropy: opts2.extraEntropy,
        externalMu: false
      });
      cleanBytes(M);
      return res;
    },
    verify: (sig, msg, publicKey, opts2 = {}) => {
      opts2 = validateVerOpts(opts2);
      abytesDoc(sig, void 0, "signature");
      return internal.verify(sig, getMessage(msg, opts2.context), publicKey, { externalMu: false });
    },
    prehash: (hash) => {
      checkHash(hash, securityLevel);
      const rawHash = hash;
      return Object.freeze({
        info: Object.freeze({ type: "hashml-dsa" }),
        securityLevel,
        lengths: internal.lengths,
        keygen: internal.keygen,
        getPublicKey: internal.getPublicKey,
        sign: (msg, secretKey, opts2 = {}) => {
          opts2 = validateSigOpts(opts2);
          const M = getMessagePrehash(rawHash, msg, opts2.context);
          const res = internal.sign(M, secretKey, {
            extraEntropy: opts2.extraEntropy,
            externalMu: false
          });
          cleanBytes(M);
          return res;
        },
        verify: (sig, msg, publicKey, opts2 = {}) => {
          opts2 = validateVerOpts(opts2);
          abytesDoc(sig, void 0, "signature");
          return internal.verify(sig, getMessagePrehash(rawHash, msg, opts2.context), publicKey, {
            externalMu: false
          });
        }
      });
    }
  });
}
var ml_dsa44 = /* @__PURE__ */ (() => getDilithium({
  ...PARAMS[2],
  CRH_BYTES: 64,
  TR_BYTES: 64,
  C_TILDE_BYTES: 32,
  XOF128,
  XOF256,
  securityLevel: 128
}))();

// node_modules/@qavvi/capsules/src/capsules/typed-signers.js
var SIMD_0759 = Object.freeze({
  proposal: "SIMD-0759",
  revision: "74c50984158b8fd7271cd4af95e274aa9b0e96e7",
  layoutRevision: "1974773ff2279699b534e41934248c40a1413bfa",
  versionByte: 130,
  maxBytes: 8192,
  previewOnly: true,
  broadcastSupported: false
});
var system = new Uint8Array(32);
var seed = new TextEncoder().encode("typed-signer");
var marker = new TextEncoder().encode("ProgramDerivedAddress");
function check(ok, why) {
  if (!ok) throw Error(why);
}
function candidate(digest, bump) {
  const bytes = sha256(
    concatBytes2(
      seed,
      Uint8Array.of(1),
      digest,
      Uint8Array.of(bump),
      system,
      marker
    )
  );
  try {
    ed25519.Point.fromBytes(bytes, true);
  } catch {
    return esm_default2.encode(bytes);
  }
  return null;
}
function deriveMlDsa44Address(publicKey, bump) {
  check(
    publicKey instanceof Uint8Array && publicKey.length === 1312,
    "Expected a 1312-byte ML-DSA-44 public key."
  );
  check(
    bump === void 0 || Number.isInteger(bump) && bump >= 0 && bump <= 255,
    "Expected an unsigned byte for the signer bump."
  );
  const digest = sha256(new Uint8Array(publicKey));
  for (let i = 255; i >= 0; i--) {
    const canonical = candidate(digest, i);
    if (canonical === null) continue;
    const chosen = bump ?? i;
    const address2 = chosen === i ? canonical : candidate(digest, chosen);
    check(address2 !== null, "Typed signer address must be off curve.");
    return Object.freeze({ address: address2, bump: chosen, canonical: chosen === i });
  }
  throw Error("No off-curve signer address.");
}
function cursor(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  function take(length) {
    const start = offset;
    offset += length;
    check(offset <= bytes.length, "Truncated typed transaction.");
    return start;
  }
  return {
    position: () => offset,
    slice: (n) => bytes.subarray(take(n), offset),
    byte: () => view.getUint8(take(1)),
    u16: () => view.getUint16(take(2), true),
    u32: () => view.getUint32(take(4), true),
    u64: () => view.getBigUint64(take(8), true)
  };
}
function readConfig(reader2, mask) {
  check(
    mask <= 31 && ((mask & 3) === 0 || (mask & 3) === 3),
    "Unknown or incomplete v1 configuration mask."
  );
  const priorityFeeLamports = mask & 3 ? reader2.u64().toString() : "0";
  const computeUnitLimit = mask & 4 ? reader2.u32() : 0;
  const loadedAccountsDataSizeLimit = mask & 8 ? reader2.u32() : 0;
  const heapBytes = mask & 16 ? reader2.u32() : 32768;
  check(
    heapBytes >= 32768 && heapBytes <= 262144 && heapBytes % 1024 === 0,
    "Invalid v1 heap request."
  );
  return Object.freeze({
    mask,
    priorityFeeLamports,
    computeUnitLimit,
    loadedAccountsDataSizeLimit,
    heapBytes
  });
}
function readMessage(reader2) {
  check(
    reader2.byte() === SIMD_0759.versionByte,
    "Expected a version 2 transaction."
  );
  const required = reader2.byte(), readonlySigned = reader2.byte(), readonlyUnsigned = reader2.byte();
  check(
    required <= 12 && readonlySigned < required,
    "Invalid signer count or read-only fee payer."
  );
  const mask = reader2.u32();
  const lifetime = esm_default2.encode(reader2.slice(32));
  const instructions = reader2.byte(), addresses = reader2.byte();
  check(
    instructions <= 64 && addresses <= 64 && addresses >= required + readonlyUnsigned,
    "Invalid v1 instruction or address count."
  );
  const keys = Array.from(
    { length: addresses },
    () => esm_default2.encode(reader2.slice(32))
  );
  check(new Set(keys).size === keys.length, "Duplicate transaction address.");
  const config = readConfig(reader2, mask);
  const headers = Array.from({ length: instructions }, () => {
    const program = reader2.byte();
    check(
      program > 0 && program < addresses,
      "Invalid instruction program index."
    );
    return { program, accounts: reader2.byte(), dataBytes: reader2.u16() };
  });
  const programs = [];
  for (const header of headers) {
    const indices = reader2.slice(header.accounts);
    check(
      indices.every((index) => index < addresses),
      "Invalid instruction account index."
    );
    reader2.slice(header.dataBytes);
    programs.push(keys[header.program]);
  }
  return {
    keys,
    required,
    readonlySigned,
    config,
    lifetime,
    programs: Object.freeze(programs)
  };
}
function verifyEd25519(signature, message, key2) {
  try {
    for (const bytes of [key2, signature.subarray(0, 32)]) {
      const point = ed25519.Point.fromBytes(bytes, false);
      if (point.isSmallOrder() || !point.isTorsionFree()) return false;
    }
    return ed25519.verify(signature, message, key2, { zip215: false });
  } catch {
    return false;
  }
}
function readSigner(reader2, message, account, writable) {
  const scheme = reader2.byte();
  if (scheme === 0) {
    check(
      verifyEd25519(reader2.slice(64), message, esm_default2.decode(account)),
      "Invalid Ed25519 signature."
    );
    return Object.freeze({ scheme: "Ed25519", address: account, writable });
  }
  check(scheme === 1, "Unknown SIMD-0759 signature scheme.");
  const bump = reader2.byte(), publicKey = reader2.slice(1312), signature = reader2.slice(2420);
  const signer = deriveMlDsa44Address(publicKey, bump);
  check(
    signer.address === account,
    "ML-DSA-44 key or bump does not match the signer address."
  );
  check(
    ml_dsa44.verify(signature, message, publicKey, {
      context: esm_default2.decode(account)
    }),
    "Invalid ML-DSA-44 signature."
  );
  return Object.freeze({ scheme: "ML-DSA-44", ...signer, writable });
}
function inspectTypedTransaction(wire) {
  check(
    wire instanceof Uint8Array && wire.length > 0 && wire.length <= SIMD_0759.maxBytes,
    "Expected up to 8192 bytes of a typed transaction."
  );
  const bytes = new Uint8Array(wire);
  const reader2 = cursor(bytes);
  const { keys, required, readonlySigned, config, lifetime, programs } = readMessage(reader2);
  const message = bytes.subarray(0, reader2.position());
  const signers = keys.slice(0, required).map(
    (key2, index) => readSigner(reader2, message, key2, index < required - readonlySigned)
  );
  check(
    reader2.position() === bytes.length,
    "Trailing data after typed signatures."
  );
  return Object.freeze({
    ...SIMD_0759,
    messageBytes: message.length,
    transactionBytes: bytes.length,
    messageSha256: bytesToHex2(sha256(message)),
    lifetime,
    config,
    programs,
    accountCount: keys.length,
    feePayer: signers[0],
    signers: Object.freeze(signers),
    allMlDsa44: signers.every((s) => s.scheme === "ML-DSA-44"),
    signaturesVerified: true
  });
}

// node_modules/@qavvi/capsules/src/capsules/readiness-inspect.js
var domain = new TextEncoder().encode("solana-tx-message-v1");
var v2Header = 42;
var mlSignerBytes = 1 + 1 + 1312 + 2420;
function check2(ok, reason = "Invalid Solana transaction layout.") {
  if (!ok) throw Error(reason);
}
function reader(bytes) {
  let position = 0;
  function take(length) {
    check2(length <= bytes.length - position, "Truncated transaction.");
    const start = position;
    position += length;
    return bytes.subarray(start, position);
  }
  const byte = () => take(1)[0];
  function count2() {
    const low = byte();
    if (low < 128) return low;
    const high = byte();
    check2(high > 0 && high < 128, "Invalid compact length.");
    const length = (low & 127) + (high << 7);
    check2(length <= bytes.length - position, "Oversized compact length.");
    return length;
  }
  return {
    take,
    byte,
    count: count2,
    position: () => position,
    address: () => esm_default2.encode(take(32)),
    finish: () => check2(position === bytes.length, "Trailing transaction bytes.")
  };
}
function instruction(accountKeys, programIndex, indices, data) {
  check2(
    programIndex > 0 && programIndex < accountKeys.length,
    "Invalid program index."
  );
  return {
    programIndex,
    programId: accountKeys[programIndex],
    accountIndices: Array.from(indices),
    dataBytes: data.length,
    dataBase64: btoa(String.fromCharCode(...data))
  };
}
function verifyEd255192(signature, message, address2) {
  const publicKey = esm_default2.decode(address2);
  try {
    for (const bytes of [publicKey, signature.subarray(0, 32)]) {
      const point = ed25519.Point.fromBytes(bytes, false);
      if (point.isSmallOrder() || !point.isTorsionFree()) return false;
    }
    return ed25519.verify(signature, message, publicKey, { zip215: false });
  } catch {
    return false;
  }
}
function readLookups(r, staticCount) {
  const loaded = /* @__PURE__ */ new Set();
  const lookups = Array.from({ length: r.count() }, () => {
    const accountKey = r.address();
    const writableIndices = Array.from(r.take(r.count()));
    const readonlyIndices = Array.from(r.take(r.count()));
    check2(
      writableIndices.length + readonlyIndices.length > 0,
      "Empty address lookup."
    );
    for (const index of [...writableIndices, ...readonlyIndices]) {
      const entry = accountKey + ":" + index;
      check2(!loaded.has(entry), "Duplicate lookup entry.");
      loaded.add(entry);
    }
    return { accountKey, writableIndices, readonlyIndices };
  });
  check2(staticCount + loaded.size <= 256, "Too many transaction accounts.");
  return { lookups, unresolvedAccountCount: loaded.size };
}
function readClassic(bytes) {
  check2(bytes.length <= 1232, "Oversized legacy or v0 transaction.");
  const r = reader(bytes);
  const required = r.count();
  check2(required > 0 && required <= 12, "Invalid signature count.");
  const signatures = Array.from({ length: required }, () => r.take(64));
  const message = bytes.subarray(r.position());
  const prefix = r.byte();
  const v0 = prefix === 128;
  check2(v0 || prefix < 128, "Unsupported transaction version.");
  check2((v0 ? r.byte() : prefix) === required, "Signature count mismatch.");
  const readonlySigned = r.byte();
  const readonlyUnsigned = r.byte();
  const staticCount = r.count();
  check2(
    readonlySigned < required && required + readonlyUnsigned <= staticCount,
    "Invalid account permissions."
  );
  const accountKeys = Array.from({ length: staticCount }, r.address);
  check2(new Set(accountKeys).size === staticCount, "Duplicate account key.");
  const lifetime = r.address();
  const instructions = Array.from(
    { length: r.count() },
    () => instruction(accountKeys, r.byte(), r.take(r.count()), r.take(r.count()))
  );
  const { lookups, unresolvedAccountCount } = v0 ? readLookups(r, staticCount) : { lookups: [], unresolvedAccountCount: 0 };
  r.finish();
  for (const { accountIndices } of instructions) {
    check2(
      accountIndices.every((i) => i < staticCount + unresolvedAccountCount),
      "Invalid instruction account index."
    );
  }
  const signers = signatures.map((signature, index) => {
    const address2 = accountKeys[index];
    check2(
      verifyEd255192(signature, message, address2),
      "Invalid Ed25519 signature."
    );
    return {
      address: address2,
      scheme: "Ed25519",
      writable: index < required - readonlySigned
    };
  });
  return {
    version: v0 ? 0 : "legacy",
    format: v0 ? "v0" : "legacy",
    transactionId: esm_default2.encode(signatures[0]),
    messageBytes: message.length,
    config: null,
    lifetime,
    signers,
    accountKeys,
    readonlyUnsigned,
    instructions,
    lookups,
    unresolvedAccountCount
  };
}
function readV1(bytes, limit) {
  check2(bytes.length <= limit && bytes.length >= v2Header, "Invalid v1 size.");
  const required = bytes[1], readonlySigned = bytes[2];
  const instructionCount = bytes[40], accountCount = bytes[41];
  check2(
    required <= 12 && readonlySigned < required,
    "Invalid v1 signer count."
  );
  check2(
    instructionCount <= 64 && accountCount <= 64 && accountCount >= required + bytes[3],
    "Invalid v1 instruction or address count."
  );
  const messageBytes = bytes.length - required * 64;
  const configStart = v2Header + accountCount * 32;
  check2(messageBytes >= configStart, "Truncated v1 message.");
  const message = bytes.subarray(0, messageBytes);
  const view = new DataView(message.buffer, message.byteOffset, message.length);
  const mask = view.getUint32(4, true);
  check2(
    mask <= 31 && ((mask & 3) === 0 || (mask & 3) === 3),
    "Unknown or incomplete v1 configuration mask."
  );
  let offset = configStart;
  const word = () => {
    offset += 4;
    return view.getUint32(offset - 4, true);
  };
  const priorityFeeLamports = mask & 3 ? view.getBigUint64(offset, true).toString() : "0";
  if (mask & 3) offset += 8;
  const computeUnitLimit = mask & 4 ? word() : 0;
  const loadedAccountsDataSizeLimit = mask & 8 ? word() : 0;
  const heapBytes = mask & 16 ? word() : 32768;
  check2(
    heapBytes >= 32768 && heapBytes <= 262144 && heapBytes % 1024 === 0,
    "Invalid v1 heap request."
  );
  const signers = Array.from({ length: required }, (_, i) => {
    const start = v2Header + 32 * i;
    const address2 = esm_default2.encode(message.subarray(start, start + 32));
    const sig = messageBytes + i * 64;
    check2(
      verifyEd255192(bytes.subarray(sig, sig + 64), message, address2),
      "Invalid v1 Ed25519 signature."
    );
    return {
      address: address2,
      scheme: "Ed25519",
      writable: i < required - readonlySigned
    };
  });
  return {
    accountCount,
    signers,
    instructionCount,
    messageBytes,
    lifetime: esm_default2.encode(message.subarray(8, 40)),
    config: {
      mask,
      priorityFeeLamports,
      computeUnitLimit,
      loadedAccountsDataSizeLimit,
      heapBytes
    }
  };
}
function readTyped(bytes, v1Limit) {
  const v1 = bytes[0] === 129;
  const tx = v1 ? readV1(bytes, v1Limit) : inspectTypedTransaction(bytes);
  check2(
    tx.signers.every((s) => s.scheme !== "ML-DSA-44" || s.canonical),
    "The readiness profile requires canonical ML-DSA-44 signer addresses."
  );
  const message = bytes.subarray(0, tx.messageBytes);
  const r = reader(message);
  r.take(v2Header);
  const accountKeys = Array.from({ length: tx.accountCount }, r.address);
  check2(
    new Set(accountKeys).size === accountKeys.length,
    "Duplicate transaction address."
  );
  for (let mask = tx.config.mask; mask; mask &= mask - 1) r.take(4);
  const headers = Array.from(
    { length: v1 ? tx.instructionCount : tx.programs.length },
    () => ({
      programIndex: r.byte(),
      accounts: r.byte(),
      dataBytes: r.byte() + 256 * r.byte()
    })
  );
  const instructions = headers.map(
    ({ programIndex, accounts: accounts2, dataBytes }) => instruction(accountKeys, programIndex, r.take(accounts2), r.take(dataBytes))
  );
  check2(
    instructions.every(
      (ix) => ix.accountIndices.every((i) => i < accountKeys.length)
    ),
    "Invalid instruction account index."
  );
  r.finish();
  return {
    version: v1 ? 1 : 2,
    format: v1 ? "v1" : "v2",
    // Same message ID convention as the kit's pinned Edgenet v2 examples.
    transactionId: v1 ? esm_default2.encode(bytes.subarray(message.length, message.length + 64)) : bytesToHex2(blake3(concatBytes2(domain, message))),
    messageBytes: message.length,
    config: tx.config,
    lifetime: tx.lifetime,
    signers: tx.signers.map(({ address: address2, scheme, writable }) => ({
      address: address2,
      scheme,
      writable
    })),
    accountKeys,
    readonlyUnsigned: message[3],
    instructions,
    lookups: [],
    unresolvedAccountCount: 0
  };
}
function project(tx) {
  const unavailable = (projectionUnavailableReason) => ({
    projection: null,
    projectionUnavailableReason
  });
  if (tx.lookups.length)
    return unavailable("Address lookup tables have not been resolved.");
  if (tx.instructions.length > 64 || tx.accountKeys.length > 64 || tx.instructions.some((ix) => ix.accountIndices.length > 255)) {
    return unavailable(
      "The original layout exceeds the v2 instruction or account limits."
    );
  }
  const typed = tx.format === "v2" || tx.format === "v1";
  const messageBytes = typed ? tx.messageBytes : v2Header + 32 * tx.accountKeys.length + 8 + tx.instructions.reduce(
    (n, ix) => n + 4 + ix.accountIndices.length + ix.dataBytes,
    0
  );
  const signerBytes = mlSignerBytes * tx.signers.length;
  const wireBytes = messageBytes + signerBytes;
  const limitBytes = SIMD_0759.maxBytes;
  return {
    projection: {
      messageBytes,
      signerBytes,
      wireBytes,
      limitBytes,
      remainingBytes: limitBytes - wireBytes,
      fitsSizeLimit: wireBytes <= limitBytes,
      assumptions: [
        "Every required signer uses a 3734-byte ML-DSA-44 entry.",
        typed ? tx.format === "v1" ? "Preserve the v1 header size, resource configuration and all instruction data, including embedded authorizations." : "The v2 message length stays unchanged." : "Preserve all static key counts, instruction bytes and account indices. Model a 42-byte v2 header, two 32-bit resource limits and 4 bytes per instruction header.",
        "Size estimate only. No program, budget instruction or account migration is performed."
      ]
    },
    projectionUnavailableReason: null
  };
}
function inspectReadiness(wire) {
  return inspect(wire, 4096);
}
function inspect(wire, v1Limit) {
  check2(
    wire instanceof Uint8Array && wire.length > 0 && wire.length <= SIMD_0759.maxBytes,
    "Expected signed Solana transaction bytes."
  );
  const bytes = new Uint8Array(wire);
  const { readonlyUnsigned, ...tx } = bytes[0] === 129 || bytes[0] === SIMD_0759.versionByte ? readTyped(bytes, v1Limit) : readClassic(bytes);
  const writableAccountIndices = [];
  for (let i = 0; i < tx.accountKeys.length; i++) {
    const writable = i < tx.signers.length ? tx.signers[i].writable : i < tx.accountKeys.length - readonlyUnsigned;
    if (writable) writableAccountIndices.push(i);
  }
  const mlDsa44 = tx.signers.filter((s) => s.scheme === "ML-DSA-44").length;
  return {
    ...tx,
    wireBytes: bytes.length,
    writableAccountIndices,
    feePayer: tx.signers[0].address,
    feePayerScheme: tx.signers[0].scheme,
    signaturesVerified: true,
    mlDsa44,
    ed25519: tx.signers.length - mlDsa44,
    instructionCount: tx.instructions.length,
    lookupCount: tx.lookups.length,
    ...project(tx)
  };
}

// node_modules/@qavvi/capsules/examples/solana/benchmark-stats.mjs
var elapsed = ["acceptMs", "processedMs", "confirmedMs", "finalizedMs"];
var measurements = [
  "signMs",
  "verifyMs",
  ...elapsed,
  "wireBytes",
  "base64Bytes",
  "messageBytes",
  "signatureBytes",
  "feeLamports",
  "computeUnitsConsumed"
];

// node_modules/@qavvi/capsules/src/capsules/readiness-archive.js
function checkResult(record, transactionId) {
  if (!record || typeof record !== "object" || Array.isArray(record) || ["jsonrpc", "result", "error"].some((key2) => Object.hasOwn(record, key2)))
    throw Error("Expected one transaction result without an RPC envelope.");
  if (transactionId !== void 0) {
    for (const key2 of ["signature", "transactionId"])
      if (Object.hasOwn(record, key2) && record[key2] !== transactionId)
        throw Error("Transaction ID label mismatch.");
  }
}
var typedArray = Object.getPrototypeOf(Uint8Array.prototype);
var byteLength = Object.getOwnPropertyDescriptor(
  typedArray,
  "byteLength"
).get;
var viewType = Object.getOwnPropertyDescriptor(
  typedArray,
  Symbol.toStringTag
).get;
function exact(value) {
  if (typeof value === "string" && /^(0|[1-9][0-9]{0,15})$/.test(value))
    value = Number(value);
  if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0))
    throw Error("Expected an exact nonnegative archive integer.");
  return value;
}
function normalizeArchive(record, tx) {
  const meta = record?.meta;
  if (!meta) throw Error("Invalid transaction archive.");
  record.slot = exact(record.slot);
  meta.fee = exact(meta.fee);
  if (meta.computeUnitsConsumed != null)
    meta.computeUnitsConsumed = exact(meta.computeUnitsConsumed);
  for (const key2 of ["preBalances", "postBalances"]) {
    const values = meta[key2];
    if (!Array.isArray(values) || values.length !== tx.accountKeys.length)
      throw Error("Wrong balance count.");
    meta[key2] = Array.from(values, exact);
  }
}

// node_modules/@qavvi/capsules/src/capsules/wire.js
function requireValue(ok, message = "Unsupported Solana instruction layout.") {
  if (!ok) throw Error(message);
}
function fields(value, names2) {
  const error = "Unexpected policy fields.";
  requireValue(
    value && Object.getPrototypeOf(value) === Object.prototype && Reflect.ownKeys(value).length === names2.length,
    error
  );
  return Object.fromEntries(
    names2.map((name) => {
      const entry = Object.getOwnPropertyDescriptor(value, name);
      requireValue(entry?.enumerable && Object.hasOwn(entry, "value"), error);
      return [name, entry.value];
    })
  );
}
function address(value) {
  const error = "Invalid Solana address.";
  requireValue(
    typeof value === "string" && value.length >= 32 && value.length <= 44,
    error
  );
  const bytes = esm_default2.decodeUnsafe(value);
  requireValue(
    bytes?.length === 32 && bytes.some((x) => x !== 0) && esm_default2.encode(bytes) === value,
    error
  );
  return value;
}
function amount(value) {
  requireValue(
    typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= 0xffffffffffffffffn,
    "Expected a positive decimal u64 amount."
  );
  return BigInt(value);
}
var marker2 = new TextEncoder().encode("ProgramDerivedAddress");
function pda(seeds, program) {
  return findPda(seeds, program).address;
}
function findPda(seeds, program) {
  requireValue(
    Array.isArray(seeds) && seeds.length < 16 && seeds.every((s) => s instanceof Uint8Array && s.length <= 32)
  );
  const pubkey = esm_default2.decode(address(program));
  for (let bump = 255; bump >= 0; bump--) {
    const hasher = sha256.create();
    for (const seed2 of seeds) hasher.update(seed2);
    const digest = hasher.update(Uint8Array.of(bump)).update(pubkey).update(marker2).digest();
    try {
      ed25519.Point.fromBytes(digest, true);
    } catch {
      return { address: esm_default2.encode(digest), bump };
    }
  }
  throw Error("No valid program address.");
}

// node_modules/@qavvi/capsules/src/capsules/edgenet.js
var edgenetFee = 5e3;
var system2 = new Uint8Array(32);
var domain2 = new TextEncoder().encode("solana-tx-message-v1");

// node_modules/@qavvi/capsules/src/capsules/transfer.js
var blockhashOffset = 4 + 3 * 32;
var instructionOffset = blockhashOffset + 32;
var instruction2 = [
  1,
  // one instruction
  2,
  // System Program, static key 2
  2,
  0,
  1,
  // two accounts, payer then recipient
  12,
  2,
  0,
  0,
  0
  // 12 data bytes, Transfer discriminator (u32 LE)
];
var amountOffset = instructionOffset + instruction2.length;
var legacyLength = amountOffset + 8;
var v0Length = legacyLength + 2;

// node_modules/@qavvi/capsules/src/capsules/benchmark.js
var mlBytes = 1 + 1 + 1312 + 2420;
var edBytes = 1 + 64;
function planSignerBudget({ messageBytes, mlDsa44, ed25519: ed255192 = 0 }) {
  if (!Number.isSafeInteger(messageBytes) || messageBytes < 1 || messageBytes > 65535 || ![mlDsa44, ed255192].every((n) => Number.isSafeInteger(n) && n >= 0) || mlDsa44 + ed255192 < 1 || mlDsa44 + ed255192 > 12) {
    throw Error("Expected a v2 message length and 1 to 12 signers.");
  }
  const signerBytes = mlDsa44 * mlBytes + ed255192 * edBytes;
  const wireBytes = messageBytes + signerBytes;
  return Object.freeze({
    messageBytes,
    mlDsa44,
    ed25519: ed255192,
    signerBytes,
    wireBytes,
    limitBytes: SIMD_0759.maxBytes,
    remainingBytes: SIMD_0759.maxBytes - wireBytes,
    fitsSizeLimit: wireBytes <= SIMD_0759.maxBytes
  });
}

// node_modules/@qavvi/capsules/src/capsules/token.js
var TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
var associatedProgram = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
function associatedTokenAddress(owner, mint) {
  return pda(
    [
      esm_default2.decode(address(owner)),
      esm_default2.decode(TOKEN_PROGRAM_ID),
      esm_default2.decode(address(mint))
    ],
    associatedProgram
  );
}

// node_modules/@qavvi/capsules/src/capsules/edgenet-swap.js
var system3 = "11111111111111111111111111111111";
var domain3 = new TextEncoder().encode("solana-tx-message-v1");
var fee = 2 * edgenetFee;
var size = 310;
var signedSize = size + 2 * 3734;
var names = [
  "buyer",
  "seller",
  "mint",
  "lamports",
  "tokenAmount",
  "decimals"
];
var encode = (bytes) => btoa(String.fromCharCode(...bytes));
var key = (value) => esm_default2.decode(address(value));
function check3(ok, reason = "Edgenet swap mismatch.") {
  if (!ok) throw Error(reason);
}
function route(intent) {
  const { buyer, seller, mint, lamports, tokenAmount, decimals } = intent;
  check3(
    amount(lamports) <= 1000000000n && decimals === 6 && mint !== "So11111111111111111111111111111111111111112",
    "Expected at most 1 test SOL for a six-decimal classic SPL test mint."
  );
  amount(tokenAmount);
  const source = associatedTokenAddress(seller, mint);
  const destination = associatedTokenAddress(buyer, mint);
  const accounts2 = [
    buyer,
    seller,
    source,
    destination,
    mint,
    system3,
    TOKEN_PROGRAM_ID
  ];
  check3(new Set(accounts2).size === 7, "Swap accounts must differ.");
  return { source, destination, accounts: accounts2 };
}
function buildEdgenetSwap(input) {
  const terms = fields(input, [...names, "blockhash"]);
  const { accounts: accounts2 } = route(terms);
  const payment = new Uint8Array(12);
  payment[0] = 2;
  new DataView(payment.buffer).setBigUint64(4, amount(terms.lamports), true);
  const token = new Uint8Array(10);
  token[0] = 12;
  new DataView(token.buffer).setBigUint64(1, amount(terms.tokenAmount), true);
  token[9] = terms.decimals;
  return concatBytes2(
    Uint8Array.of(130, 2, 0, 3, 12, 0, 0, 0),
    key(terms.blockhash),
    Uint8Array.of(2, accounts2.length),
    ...accounts2.map((account) => esm_default2.decode(account)),
    Uint8Array.of(64, 13, 3, 0, 0, 0, 16, 0),
    // 200k CU, 1 MiB loaded
    Uint8Array.of(5, 2, 12, 0, 6, 4, 10, 0),
    // Both headers precede both payloads.
    Uint8Array.of(0, 1),
    payment,
    Uint8Array.of(2, 4, 3, 1),
    token
  );
}
function inspectEdgenetSwapMessage(message, expected) {
  const terms = fields(expected, [...names, "blockhash"]);
  const canonical = buildEdgenetSwap(terms);
  check3(
    message instanceof Uint8Array && message.length === size && canonical.every((byte, i) => message[i] === byte),
    "Swap message differs from the expected terms."
  );
  const { source, destination } = route(terms);
  return Object.freeze({
    ...terms,
    source,
    destination,
    feePayer: terms.buyer,
    transactionId: bytesToHex2(blake3(concatBytes2(domain3, canonical)))
  });
}
function inspectEdgenetSwap(wire, expected) {
  check3(wire instanceof Uint8Array && wire.length === signedSize);
  const bytes = new Uint8Array(wire);
  const terms = inspectEdgenetSwapMessage(bytes.subarray(0, size), expected);
  const typed = inspectTypedTransaction(bytes);
  check3(
    typed.messageBytes === size && typed.signaturesVerified && typed.allMlDsa44 && typed.signers.length === 2 && typed.signers.every((signer) => signer.canonical && signer.writable) && typed.signers[0].address === terms.buyer && typed.signers[1].address === terms.seller,
    "Expected two canonical ML-DSA-44 signers."
  );
  return Object.freeze({
    ...terms,
    version: 2,
    feePayerScheme: typed.feePayer.scheme,
    messageSha256: typed.messageSha256,
    signaturesVerified: true,
    allMlDsa44: true
  });
}
var positive = (n) => Number.isSafeInteger(n) && n > 0;
function validate(input) {
  const { terms, transactionId, wire } = fields(input, [
    "terms",
    "transactionId",
    "wire"
  ]);
  check3(wire instanceof Uint8Array && wire.length === signedSize);
  const copy = new Uint8Array(wire);
  const swap = inspectEdgenetSwap(copy, terms);
  check3(swap.transactionId === transactionId);
  return { swap, encoded: encode(copy) };
}
function tokens(rows, swap) {
  check3(Array.isArray(rows) && rows.length === 2);
  return [swap.seller, swap.buyer].map((owner, index) => {
    const row = rows.find((item) => item?.accountIndex === index + 2);
    check3(
      row?.owner === owner && row.mint === swap.mint && row.programId === TOKEN_PROGRAM_ID && row.uiTokenAmount?.decimals === swap.decimals
    );
    const value = row.uiTokenAmount.amount;
    return value === "0" ? 0n : amount(value);
  });
}
function requireRecord(record) {
  if (record === null)
    throw Object.assign(Error("No finalized Edgenet swap found."), {
      code: "QAVVI_NOT_FINALIZED"
    });
  return record;
}
function settlement(record, { swap, encoded }, finalized) {
  const { slot, version, transaction, meta } = requireRecord(record);
  check3(
    positive(slot) && version === 2 && Array.isArray(transaction) && transaction.length === 2 && transaction[0] === encoded && transaction[1] === "base64" && meta?.err === null && meta.fee === fee
  );
  if (Object.hasOwn(meta, "status"))
    check3(meta.status?.Ok === null && Object.keys(meta.status).length === 1);
  if (meta.loadedAddresses != null)
    for (const group of [
      meta.loadedAddresses.writable,
      meta.loadedAddresses.readonly
    ])
      check3(Array.isArray(group) && group.length === 0);
  for (const group of [meta.innerInstructions, meta.rewards])
    check3(group == null || Array.isArray(group) && group.length === 0);
  const { preBalances: pre, postBalances: post } = meta;
  for (const balances2 of [pre, post])
    check3(
      Array.isArray(balances2) && balances2.length === 7 && Array.from(balances2).every((n) => Number.isSafeInteger(n) && n >= 0)
    );
  check3(
    BigInt(pre[0]) - BigInt(post[0]) === BigInt(swap.lamports) + BigInt(fee) && BigInt(post[1]) - BigInt(pre[1]) === BigInt(swap.lamports) && pre.slice(2).every((n, i) => n === post[i + 2]),
    "Swap SOL balances or fee differ."
  );
  const [from, to] = tokens(meta.preTokenBalances, swap);
  const [remaining, received] = tokens(meta.postTokenBalances, swap);
  check3(
    from - remaining === BigInt(swap.tokenAmount) && received - to === BigInt(swap.tokenAmount),
    "Swap token balances differ."
  );
  return Object.freeze({
    ...swap,
    slot,
    feeLamports: fee,
    buyerDebitLamports: pre[0] - post[0],
    sellerCreditLamports: post[1] - pre[1],
    buyerTokenCredit: String(received - to),
    sellerTokenDebit: String(from - remaining),
    finalized
  });
}
function inspectEdgenetSwapSettlement(record, expected) {
  return settlement(record, validate(expected), false);
}

// node_modules/@qavvi/capsules/src/capsules/readiness-execution.js
var system4 = "11111111111111111111111111111111";
var count = (n) => Number.isSafeInteger(n) && n >= 0 && !Object.is(n, -0);
var empty = (a) => a == null || Array.isArray(a) && a.length === 0;
function check4(ok, reason = "Invalid transaction execution record.") {
  if (!ok) throw Error(reason);
}
function signedBytesFromRecord(record) {
  const tuple = record?.transaction;
  check4(
    Array.isArray(tuple) && tuple.length === 2 && tuple[1] === "base64" && typeof tuple[0] === "string" && tuple[0].length <= 4 * Math.ceil(8192 / 3),
    "Expected one base64 getTransaction result."
  );
  let text;
  try {
    text = atob(tuple[0]);
  } catch {
    throw Error("Invalid transaction encoding.");
  }
  check4(
    text.length > 0 && text.length <= 8192 && btoa(text) === tuple[0],
    "Invalid transaction encoding."
  );
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}
function prepare(input) {
  check4(
    input instanceof Uint8Array && ArrayBuffer.isView(input) && input.buffer instanceof ArrayBuffer && input.length > 0 && input.length <= 8192,
    "Expected a bounded signed Solana transaction."
  );
  const wire = new Uint8Array(input);
  const tx = inspectReadiness(wire);
  check4(
    tx.signaturesVerified === true,
    "Expected verified transaction signatures."
  );
  return { wire, tx, encoded: btoa(String.fromCharCode(...wire)) };
}
function accounts(tx, loaded) {
  const writable = new Set(tx.writableAccountIndices);
  const keys = [...tx.accountKeys];
  if (loaded != null || tx.unresolvedAccountCount) {
    const groups = fields(loaded, ["writable", "readonly"]);
    for (const group of ["writable", "readonly"]) {
      const expected = tx.lookups.reduce(
        (n, table) => n + table[group + "Indices"].length,
        0
      );
      const values = groups[group];
      check4(
        Array.isArray(values) && values.length === expected,
        "Lookup count mismatch."
      );
      for (const key2 of values) {
        check4(
          typeof key2 === "string" && key2.length <= 44 && esm_default2.decodeUnsafe(key2)?.length === 32,
          "Invalid lookup address."
        );
        if (group === "writable") writable.add(keys.length);
        keys.push(key2);
      }
    }
  }
  check4(new Set(keys).size === keys.length, "Duplicate account address.");
  return { keys, writable };
}
function executionStatus(meta) {
  const { err, status } = meta;
  if (err !== null) {
    const tag = typeof err === "string" ? err : err && !Array.isArray(err) && typeof err === "object" && Object.keys(err).length === 1 ? Object.keys(err)[0] : null;
    check4(
      typeof tag === "string" && /^[A-Za-z][A-Za-z0-9]{0,79}$/.test(tag),
      "Invalid execution error."
    );
  }
  if (Object.hasOwn(meta, "status")) {
    const key2 = err === null ? "Ok" : "Err";
    const value = fields(status, [key2])[key2];
    check4(
      JSON.stringify(value) === JSON.stringify(err),
      "Conflicting execution status."
    );
  }
  return err === null ? "success" : "failed";
}
function balances(values, length) {
  check4(
    Array.isArray(values) && values.length === length,
    "Wrong balance count."
  );
  return Array.from(values, (n) => {
    check4(count(n), "Expected exact nonnegative safe integer balances.");
    return BigInt(n);
  });
}
function ledger(tx, meta, execution) {
  const { keys, writable } = accounts(tx, meta.loadedAddresses);
  const pre = balances(meta.preBalances, keys.length);
  const post = balances(meta.postBalances, keys.length);
  const fee2 = BigInt(meta.fee);
  check4(pre[0] >= fee2, "Fee exceeds payer balance.");
  let net = 0n;
  const deltas = keys.map((address2, accountIndex) => {
    const before = pre[accountIndex];
    const after = post[accountIndex];
    const delta = after - before;
    check4(
      writable.has(accountIndex) || delta === 0n,
      "Read-only balance changed."
    );
    if (execution === "failed") {
      check4(
        delta === (accountIndex === 0 ? -fee2 : 0n),
        "Failed transaction reports changes beyond its fee."
      );
    }
    net += delta;
    return Object.freeze({
      accountIndex,
      address: address2,
      preLamports: String(before),
      postLamports: String(after),
      deltaLamports: String(delta)
    });
  });
  check4(net === -fee2, "Lamport deltas do not reconcile with the reported fee.");
  return { pre, post, fee: fee2, writable, deltas: Object.freeze(deltas) };
}
function systemAmount(instruction3) {
  if (instruction3.programId !== system4 || instruction3.accountIndices.length !== 2)
    return null;
  const data = Uint8Array.from(
    atob(instruction3.dataBase64),
    (c) => c.charCodeAt(0)
  );
  const view = new DataView(data.buffer);
  if (data.length !== 12 || view.getUint32(0, true) !== 2) return null;
  return view.getBigUint64(4, true);
}
function replayTransfers(tx, amounts, state, meta) {
  check4(
    empty(meta.innerInstructions) && empty(meta.preTokenBalances) && empty(meta.postTokenBalances) && meta.returnData == null,
    "Unexpected metadata for System transfers."
  );
  const { pre, post, writable, fee: fee2 } = state;
  const base2 = BigInt(edgenetFee * tx.signers.length);
  check4(
    fee2 === base2 + BigInt(tx.config?.priorityFeeLamports ?? 0),
    "Unexpected transfer fee for the Edgenet profile."
  );
  const expected = pre.slice();
  expected[0] -= fee2;
  const transfers = tx.instructions.map((ix, i) => {
    const [from, to] = ix.accountIndices;
    const lamports = amounts[i];
    check4(
      from < tx.signers.length && writable.has(from) && writable.has(to) && ix.programIndex !== from && ix.programIndex !== to,
      "Invalid System transfer authority or permissions."
    );
    check4(
      expected[from] >= lamports,
      "Insufficient balance at transfer instruction."
    );
    expected[from] -= lamports;
    expected[to] += lamports;
    check4(
      expected[to] <= 0xffffffffffffffffn,
      "Transfer credit exceeds u64."
    );
    return Object.freeze({
      sender: tx.accountKeys[from],
      recipient: tx.accountKeys[to],
      lamports: String(lamports)
    });
  });
  check4(
    expected.every((value, i) => value === post[i]),
    "System transfer balance mismatch."
  );
  return { verification: "system-transfers", transfers, tokenTransfer: null };
}
function swapTerms(wire, tx) {
  if (tx.version !== 2 || wire.length !== 7778 || tx.accountKeys.length !== 7 || tx.signers.length !== 2 || tx.instructions.length !== 2)
    return null;
  const view = new DataView(wire.buffer);
  const terms = {
    buyer: tx.accountKeys[0],
    seller: tx.accountKeys[1],
    mint: tx.accountKeys[4],
    blockhash: esm_default2.encode(wire.subarray(8, 40)),
    lamports: String(view.getBigUint64(288, true)),
    tokenAmount: String(view.getBigUint64(301, true)),
    decimals: wire[309]
  };
  try {
    inspectEdgenetSwapMessage(wire.subarray(0, 310), terms);
    return terms;
  } catch {
    return null;
  }
}
function replay({ tx, wire }, record, state, execution) {
  const reported = {
    verification: "reported-only",
    transfers: [],
    tokenTransfer: null
  };
  if (execution === "failed" || tx.unresolvedAccountCount) return reported;
  const amounts = tx.instructions.map(systemAmount);
  if (amounts.length && amounts.every((value) => value !== null))
    return replayTransfers(tx, amounts, state, record.meta);
  const terms = swapTerms(wire, tx);
  if (!terms) return reported;
  const swap = inspectEdgenetSwapSettlement(record, {
    wire,
    terms,
    transactionId: tx.transactionId
  });
  check4(record.meta.returnData == null, "Unexpected swap return data.");
  return {
    verification: "edgenet-swap",
    transfers: [
      Object.freeze({
        sender: swap.buyer,
        recipient: swap.seller,
        lamports: swap.lamports
      })
    ],
    tokenTransfer: Object.freeze({
      source: swap.source,
      destination: swap.destination,
      mint: swap.mint,
      amount: swap.tokenAmount,
      decimals: swap.decimals
    })
  };
}
function inspect2(signed, record, source) {
  const { tx, encoded } = signed;
  checkResult(record, tx.transactionId);
  check4(
    record?.version === tx.version && count(record.slot) && record.slot > 0 && Array.isArray(record.transaction) && record.transaction.length === 2 && record.transaction[1] === "base64" && record.transaction[0] === encoded,
    "Slot, version or signed bytes mismatch."
  );
  const { meta } = record;
  check4(
    count(meta?.fee) && (meta.computeUnitsConsumed == null || count(meta.computeUnitsConsumed)) && empty(meta.rewards),
    "Unexpected fee, compute units or rewards."
  );
  const execution = executionStatus(meta);
  const state = ledger(tx, meta, execution);
  const checked = replay(signed, record, state, execution);
  const balanceReplayVerified = checked.verification !== "reported-only";
  const limits = [
    source === "snapshot" ? "The supplied snapshot cannot establish the cluster, execution or finality." : "Finality and execution rely on the pinned Edgenet RPC.",
    balanceReplayVerified ? "Only balance changes are recomputed from signed instructions and reported starting balances. No validator replay." : "The execution outcome is reported. Program behavior was not replayed."
  ];
  if (tx.unresolvedAccountCount)
    limits.push(
      "Lookup addresses come from the record. Historical table contents were not authenticated."
    );
  return Object.freeze({
    transactionId: tx.transactionId,
    slot: record.slot,
    feeLamports: meta.fee,
    computeUnitsConsumed: meta.computeUnitsConsumed ?? null,
    execution,
    source,
    rpcFinalized: source === "edgenet",
    verification: checked.verification,
    balanceReplayVerified,
    accountDeltas: state.deltas,
    transfers: Object.freeze(checked.transfers),
    tokenTransfer: checked.tokenTransfer,
    limits: Object.freeze(limits)
  });
}
function verifyReadinessExecution(wire, record) {
  const signed = prepare(wire);
  const snapshot = structuredClone(record);
  if (signed.tx.version === 1) normalizeArchive(snapshot, signed.tx);
  return inspect2(signed, snapshot, "snapshot");
}

// node_modules/@qavvi/capsules/src/capsules/readiness.js
function projectSigners(tx, plan) {
  if (!Array.isArray(plan) || plan.length !== tx.signers.length || Reflect.ownKeys(plan).length !== plan.length + 1)
    throw Error("Expected one signer plan entry per signed position.");
  const schemes = tx.signers.map(({ scheme }, i) => {
    const entry = Object.getOwnPropertyDescriptor(plan, i);
    const value = entry?.value;
    if (value !== "ML-DSA-44" && !(value === "Ed25519" && scheme === value))
      throw Error("Invalid signer plan or signature scheme downgrade.");
    return value;
  });
  const mlDsa44 = schemes.filter((s) => s === "ML-DSA-44").length;
  const ed255192 = schemes.length - mlDsa44;
  const projection = tx.projection && planSignerBudget({
    messageBytes: tx.projection.messageBytes,
    mlDsa44,
    ed25519: ed255192
  });
  return { schemes, feePayerScheme: schemes[0], mlDsa44, ed25519: ed255192, projection };
}
function assessReadiness(wire, policy = {}) {
  if (!policy || typeof policy !== "object" || Array.isArray(policy) || Object.keys(policy).some(
    (key2) => ![
      "minFreeBytes",
      "requireMlDsa44",
      "requireMlDsa44Payer",
      "signerPlan"
    ].includes(key2)
  ))
    throw Error("Unknown readiness policy.");
  const {
    minFreeBytes = 0,
    requireMlDsa44 = false,
    requireMlDsa44Payer,
    signerPlan
  } = policy;
  if (!Number.isSafeInteger(minFreeBytes) || minFreeBytes < 0 || minFreeBytes > 8192 || typeof requireMlDsa44 !== "boolean" || requireMlDsa44Payer !== void 0 && typeof requireMlDsa44Payer !== "boolean")
    throw Error("Invalid readiness policy.");
  const inspection = inspectReadiness(wire);
  const issues = [];
  if (!inspection.projection) issues.push("projection-unavailable");
  else if (!inspection.projection.fitsSizeLimit) issues.push("over-limit");
  else if (inspection.projection.remainingBytes < minFreeBytes)
    issues.push("insufficient-room");
  if (requireMlDsa44 && inspection.ed25519 !== 0)
    issues.push("ed25519-present");
  else if (requireMlDsa44Payer && inspection.feePayerScheme !== "ML-DSA-44")
    issues.push("payer-not-ml");
  const result = {
    inspection,
    policy: { minFreeBytes, requireMlDsa44 },
    issues,
    passesPolicy: issues.length === 0
  };
  if (requireMlDsa44Payer !== void 0)
    result.policy.requireMlDsa44Payer = requireMlDsa44Payer;
  if (signerPlan !== void 0) {
    const { schemes, ...estimate } = projectSigners(inspection, signerPlan);
    result.policy.signerPlan = schemes;
    result.signerPlan = estimate;
  }
  return result;
}

// src/read.mjs
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync
} from "node:fs";
import { isAbsolute, join } from "node:path";

// src/record.mjs
var integerFields = /* @__PURE__ */ new Set([
  "version",
  "slot",
  "transactionIndex",
  "fee",
  "computeUnitsConsumed",
  "loadedAccountsDataSize",
  "accountIndex",
  "decimals",
  "index",
  "programIdIndex",
  "stackHeight"
]);
var integerArrays = /* @__PURE__ */ new Set(["preBalances", "postBalances", "accounts"]);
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
function parseRecord(raw) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  let members = countMembers(text);
  const inexactArrays = /* @__PURE__ */ new WeakSet();
  const record = JSON.parse(text, function(key2, value, context) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      members -= Object.keys(value).length;
    }
    if (typeof value === "number" && (!Number.isSafeInteger(value) || value < 0 || context.source !== String(value))) {
      if (!Number.isFinite(value) || integerFields.has(key2)) throw Error();
      if (Array.isArray(this)) inexactArrays.add(this);
    }
    if (integerArrays.has(key2) && inexactArrays.has(value)) throw Error();
    return value;
  });
  if (members !== 0 || !record || typeof record !== "object" || Array.isArray(record) || ["jsonrpc", "result", "error"].some((key2) => Object.hasOwn(record, key2))) throw Error();
  return record;
}

// src/read.mjs
var ChecksumMismatch = class extends Error {
  constructor(role) {
    super();
    this.role = role;
  }
};
function checkDigest(bytes, pin, role) {
  if (pin && createHash("sha256").update(bytes).digest("hex") !== pin)
    throw new ChecksumMismatch(role);
}
function readFile(root, name, limit, sha2562, role) {
  if (!name || name.length > 4096 || /[\x00-\x1f:\\]/.test(name) || isAbsolute(name)) throw Error();
  let path = root;
  for (const segment of name.split("/")) {
    if (!segment || segment === "..") throw Error();
    path = join(path, segment);
    if (lstatSync(path).isSymbolicLink()) throw Error();
  }
  const original = lstatSync(path, { bigint: true });
  if (!original.isFile() || original.nlink !== 1n || original.size < 1n || original.size > BigInt(limit) || realpathSync.native(path) !== path) throw Error();
  const file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    let checkFile = function() {
      const stat = fstatSync(file, { bigint: true });
      if (!stat.isFile() || stat.nlink !== 1n || stat.dev !== original.dev || stat.ino !== original.ino || stat.size !== original.size || stat.ctimeNs !== original.ctimeNs || realpathSync.native(path) !== path) throw Error();
    };
    checkFile();
    const bytes = new Uint8Array(Number(original.size));
    let pos = 0;
    while (pos < bytes.length) {
      const count2 = readSync(file, bytes, pos, bytes.length - pos);
      if (!count2) throw Error();
      pos += count2;
    }
    checkFile();
    checkDigest(bytes, sha2562, role);
    return { bytes, id: original.dev + ":" + original.ino };
  } finally {
    closeSync(file);
  }
}
var jsonLimit = 512 * 1024;
function readInputs(workspace, transaction, record, { transactionPin, recordPin, wirePin } = {}) {
  if (!isAbsolute(workspace)) throw Error();
  const root = realpathSync.native(workspace);
  const json = transaction.toLowerCase().endsWith(".json");
  if (json && record) throw Error();
  const file = readFile(root, transaction, json ? jsonLimit : 8192, transactionPin, "transaction");
  const extra = record ? readFile(root, record, jsonLimit, recordPin, "record") : void 0;
  const snapshot = json ? parseRecord(file.bytes) : extra ? parseRecord(extra.bytes) : void 0;
  if (json && !Object.hasOwn(snapshot, "transaction")) throw Error();
  const wire = json ? signedBytesFromRecord(snapshot) : file.bytes;
  checkDigest(wire, wirePin, "wire");
  return {
    wire,
    snapshot,
    files: extra ? [file.id, extra.id] : [file.id]
  };
}

// src/compute.mjs
function exceedsSignedComputeLimit({ config }, { execution, computeUnitsConsumed }) {
  return execution === "success" && computeUnitsConsumed != null && (config?.mask & 4) !== 0 && computeUnitsConsumed > config.computeUnitLimit;
}
function checkedLoadedAccountsDataSize(meta, config) {
  const bytes = Object.hasOwn(meta, "loadedAccountsDataSize") ? meta.loadedAccountsDataSize : null;
  if (bytes === null) return null;
  if (!Number.isInteger(bytes) || bytes < 0 || Object.is(bytes, -0) || bytes > 4294967295) throw Error();
  if ((config?.mask & 8) !== 0 && bytes > config.loadedAccountsDataSizeLimit)
    throw Error();
  return bytes;
}

// src/transfer.mjs
function matchesSolTransfer(tx, { sender, recipient, lamports }) {
  const n = tx.signers.length;
  if (n !== 1 && n !== 2 || tx.lookupCount || tx.unresolvedAccountCount || tx.accountKeys.length !== n + 2 || tx.instructions.length !== 1) return false;
  const [ix] = tx.instructions;
  const writable = tx.writableAccountIndices;
  if (ix.programIndex !== n + 1 || ix.programId !== "11111111111111111111111111111111" || ix.accountIndices.length !== 2 || ix.accountIndices[0] !== n - 1 || ix.accountIndices[1] !== n || !writable.includes(0) || !writable.includes(n - 1) || !writable.includes(n) || writable.includes(n + 1) || tx.accountKeys[n - 1] !== sender || tx.accountKeys[n] !== recipient) return false;
  const expected = Buffer.alloc(12);
  expected.writeUInt32LE(2, 0);
  expected.writeBigUInt64LE(BigInt(lamports), 4);
  return ix.dataBase64 === expected.toString("base64");
}
function matchedSolSenderScheme(tx, terms) {
  if (!matchesSolTransfer(tx, terms)) return;
  const [source] = tx.instructions[0].accountIndices;
  return tx.signers[source].scheme;
}

// src/index.mjs
var descriptions = {
  "invalid-policy": "Check true or false flags and byte limits from 0 to 8192. Supply baseline and max-growth together. Use 64 lowercase hex digits for baseline-sha256. Preserving ML positions requires a pinned baseline.",
  "invalid-evidence-pins": "Supply 64 lowercase hex digits for transaction-sha256 and, only with a separate record, record-sha256.",
  "missing-wire-pin": "Supply wire-sha256 from the reviewed signed binary when require-wire-pin is true.",
  "invalid-wire-pin": "Use 64 lowercase hex digits for wire-sha256.",
  "wire-checksum-mismatch": "The signed transaction bytes differ from the reviewed binary.",
  "transaction-checksum-mismatch": "The transaction file differs from the reviewed file.",
  "record-checksum-mismatch": "The separate record differs from the reviewed file.",
  "invalid-input": "Check the workspace path, size and file format. Use a separate record only with signed binary input.",
  "missing-transaction-id": "Set expected-transaction-id from a trusted source when require-transaction-id is true.",
  "transaction-id-mismatch": "The verified candidate does not match the expected transaction ID.",
  "missing-fee-payer": "Set expected-fee-payer from a trusted source when require-fee-payer is true.",
  "invalid-fee-payer": "Supply a nonzero 32-byte Solana address in base58 for expected-fee-payer.",
  "fee-payer-mismatch": "The first signer of the verified candidate differs from the expected fee payer.",
  "missing-sol-transfer": "Set expected-sender, expected-recipient and expected-lamports together from the approved order.",
  "invalid-sol-transfer": "Use distinct nonzero Solana addresses and a positive decimal u64 amount in lamports without leading zeros.",
  "sol-transfer-mismatch": "The signed candidate must contain only the expected direct SOL transfer. Check the accounts, amount and instructions.",
  "missing-sol-reference": "Supply sol-reference and sol-reference-sha256 together for the second SOL observation.",
  "invalid-sol-reference-pin": "Use 64 lowercase hex digits for sol-reference-sha256.",
  "sol-reference-checksum-mismatch": "The SOL reference differs from its reviewed file.",
  "invalid-sol-reference": "Use a separate pinned getTransaction JSON file with a successful direct SOL balance replay.",
  "sol-reference-mismatch": "The signed transaction or reported SOL execution details differ between observations.",
  "missing-fee-limit": "Set max-fee-lamports when require-fee-limit is true.",
  "invalid-fee-limit": "Supply a positive decimal u64 fee limit in lamports without leading zeros.",
  "fee-limit-exceeded": "The reported fee for the reviewed SOL transfer exceeds the approved limit.",
  "missing-compute-limit": "Set max-compute-units when require-compute-limit is true.",
  "invalid-compute-limit": "Use a nonnegative safe decimal integer without leading zeros for max-compute-units.",
  "compute-unavailable": "The replayed candidate must report meta.computeUnitsConsumed.",
  "compute-limit-exceeded": "The candidate reports more compute units than the approved limit.",
  "missing-slot-window": "Set both first-slot and last-slot from the approved order.",
  "invalid-slot-window": "Use positive safe decimal integers without leading zeros. The first slot cannot exceed the last.",
  "slot-outside-window": "The candidate reports the SOL transfer outside the approved slot window.",
  "invalid-transaction": "Check the signed bytes, transaction version and all required signatures.",
  "invalid-signer-plan": "List one ML-DSA-44 or Ed25519 per signer in signed order, payer first, separated by commas without spaces. Keep existing ML-DSA-44 signers.",
  "invalid-record": "The snapshot is invalid or does not match the signed transaction.",
  "invalid-baseline": "Check the separate baseline file, its checksum, signed bytes and any included snapshot.",
  "missing-baseline-pin": "Set baseline-sha256 from a reviewed source when require-baseline-pin is true.",
  "baseline-execution-failed": "The baseline snapshot reports failed execution.",
  "baseline-projection-unavailable": "The baseline needs resolved lookup tables and a supported v2 layout.",
  "ml-position-regression": "A required ML-DSA-44 signer position is missing or uses another scheme. Check signed order, starting with the payer.",
  "growth-exceeded": "The projected transaction grew by more bytes than max-growth allows.",
  "execution-failed": "The supplied snapshot reports failed execution.",
  "replay-unavailable": "Provide a matching snapshot for a supported transfer with verifiable balance changes.",
  "projection-unavailable": "Resolve lookup tables and check the v2 account and instruction limits.",
  "over-limit": "The projected transaction exceeds the v2 size limit.",
  "insufficient-room": "The projected size leaves less space than min-free requires.",
  "ed25519-present": "At least one signer still uses Ed25519.",
  "payer-not-ml": "The fee payer must use ML-DSA-44.",
  "sender-not-ml": "The SOL sender must use ML-DSA-44."
};
function flag(name) {
  const value = process.env["INPUT_" + name] ?? "false";
  if (value !== "true" && value !== "false") throw Error();
  return value === "true";
}
function byteLimit(value) {
  if (!/^(0|[1-9][0-9]{0,3})$/.test(value) || Number(value) > 8192) throw Error();
  return Number(value);
}
function validAddress(value) {
  if (value.length < 32 || value.length > 44) return false;
  const bytes = esm_default2.decodeUnsafe(value);
  return bytes?.length === 32 && bytes.some((b) => b !== 0) && esm_default2.encode(bytes) === value;
}
function positiveU64(value) {
  return /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= 0xffffffffffffffffn;
}
function transferPolicy(needsOrder) {
  const required = flag("REQUIRE-SOL-TRANSFER") || needsOrder;
  const sender = process.env["INPUT_EXPECTED-SENDER"];
  const recipient = process.env["INPUT_EXPECTED-RECIPIENT"];
  const lamports = process.env["INPUT_EXPECTED-LAMPORTS"];
  if (!required && !sender && !recipient && !lamports) return {};
  if (!sender || !recipient || !lamports) return { issue: "missing-sol-transfer" };
  if (!validAddress(sender) || !validAddress(recipient) || sender === recipient || !positiveU64(lamports))
    return { issue: "invalid-sol-transfer" };
  return { terms: { sender, recipient, lamports } };
}
function slotPolicy() {
  const required = flag("REQUIRE-SLOT-WINDOW");
  const first = process.env["INPUT_FIRST-SLOT"];
  const last = process.env["INPUT_LAST-SLOT"];
  if (!required && !first && !last) return {};
  if (!first || !last) return { issue: "missing-slot-window" };
  const slot = (value) => /^[1-9][0-9]{0,15}$/.test(value) && Number.isSafeInteger(Number(value));
  if (!slot(first) || !slot(last) || Number(first) > Number(last))
    return { issue: "invalid-slot-window" };
  return { bounds: { first: Number(first), last: Number(last) } };
}
function evidencePins(record, needsPins) {
  const required = flag("REQUIRE-EVIDENCE-PINS") || needsPins;
  const transactionPin = process.env["INPUT_TRANSACTION-SHA256"];
  const recordPin = process.env["INPUT_RECORD-SHA256"];
  const wirePin = process.env["INPUT_WIRE-SHA256"];
  const digest = /^[a-f0-9]{64}$/;
  if (flag("REQUIRE-WIRE-PIN") && !wirePin) return { issue: "missing-wire-pin" };
  if (wirePin && !digest.test(wirePin)) return { issue: "invalid-wire-pin" };
  if (!required && !wirePin && !transactionPin && !recordPin) return {};
  if (!digest.test(transactionPin ?? "") || (record ? !digest.test(recordPin ?? "") : recordPin))
    return { issue: "invalid-evidence-pins" };
  return { transactionPin, recordPin, wirePin };
}
function comparisonPolicy(sha2562) {
  const baseline = process.env.INPUT_BASELINE;
  const growth = process.env["INPUT_MAX-GROWTH"];
  const preserve = flag("PRESERVE-ML-POSITIONS");
  if (preserve && !sha2562) throw Error();
  if (!baseline && !growth && !sha2562) return null;
  if (!baseline || sha2562 && !/^[a-f0-9]{64}$/.test(sha2562)) throw Error();
  return { baseline, maxGrowth: byteLimit(growth), sha256: sha2562, preserve };
}
function projectPlan(input, tx) {
  if (input.length >= tx.signers.length * "ML-DSA-44,".length) throw Error();
  const schemes = input.split(",");
  if (schemes.length !== tx.signers.length) throw Error();
  let mlDsa44 = 0;
  for (const [index, scheme] of schemes.entries()) {
    if (scheme === "ML-DSA-44") mlDsa44++;
    else if (scheme !== "Ed25519" || tx.signers[index].scheme !== "Ed25519") throw Error();
  }
  const ed255192 = schemes.length - mlDsa44;
  const budget = tx.projection && planSignerBudget({
    messageBytes: tx.projection.messageBytes,
    mlDsa44,
    ed25519: ed255192
  });
  return {
    "plan-fee-payer-scheme": schemes[0],
    "plan-ml-dsa-44": mlDsa44,
    "plan-ed25519": ed255192,
    "plan-projected-bytes": budget?.wireBytes ?? "",
    "plan-remaining-bytes": budget?.remainingBytes ?? "",
    "plan-fits": budget?.fitsSizeLimit ?? ""
  };
}
function requireFields(value, names2) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !names2.every((name) => Object.hasOwn(value, name))) throw Error();
}
function checkSnapshot({ wire, snapshot }, tx) {
  requireFields(snapshot, ["transaction", "version", "slot", "meta"]);
  const { meta } = snapshot;
  requireFields(meta, ["err", "fee", "preBalances", "postBalances"]);
  if (Object.hasOwn(meta, "error")) throw Error();
  if ("loadedAddresses" in meta && !Object.hasOwn(meta, "loadedAddresses")) throw Error();
  const record = Object.hasOwn(meta, "computeUnitsConsumed") ? snapshot : { ...snapshot, meta: { ...meta, computeUnitsConsumed: null } };
  const replay2 = verifyReadinessExecution(wire, record);
  if (exceedsSignedComputeLimit(tx, replay2)) throw Error();
  const loadedBytes = checkedLoadedAccountsDataSize(meta, replay2.execution === "success" ? tx.config : null);
  let index = Object.hasOwn(snapshot, "transactionIndex") ? snapshot.transactionIndex : null;
  if (tx.version === 1 && replay2.verification === "reported-only" && typeof index === "string" && /^(0|[1-9][0-9]{0,15})$/.test(index)) index = Number(index);
  if (index !== null && (!Number.isSafeInteger(index) || index < 0)) throw Error();
  if (replay2.verification === "edgenet-swap") {
    requireFields(meta, ["preTokenBalances", "postTokenBalances"]);
    for (const rows of [meta.preTokenBalances, meta.postTokenBalances]) {
      for (const row of rows) {
        requireFields(row, ["accountIndex", "owner", "mint", "programId", "uiTokenAmount"]);
        requireFields(row.uiTokenAmount, ["amount", "decimals"]);
      }
    }
  }
  return { replay: replay2, index, loadedBytes };
}
function matchesReference(path, pin, candidate2, tx, { replay: replay2, index, loadedBytes }) {
  const other = readInputs(process.env.GITHUB_WORKSPACE, path, void 0, { transactionPin: pin });
  if (!other.snapshot || candidate2.files.includes(other.files[0])) throw Error();
  const sameWire = Buffer.from(candidate2.wire).equals(other.wire);
  const { replay: observed, index: position, loadedBytes: otherBytes } = checkSnapshot(other, sameWire ? tx : inspectReadiness(other.wire));
  if (observed.execution !== "success" || !observed.balanceReplayVerified || observed.verification !== "system-transfers" || observed.transfers.length !== 1) throw Error();
  return sameWire && replay2.slot === observed.slot && index === position && replay2.feeLamports === observed.feeLamports && replay2.computeUnitsConsumed === observed.computeUnitsConsumed && loadedBytes === otherBytes && replay2.accountDeltas.length === observed.accountDeltas.length && replay2.accountDeltas.every((account, i) => {
    const otherAccount = observed.accountDeltas[i];
    return account.address === otherAccount.address && account.preLamports === otherAccount.preLamports && account.postLamports === otherAccount.postLamports;
  });
}
function compare({ baseline, maxGrowth, sha256: sha2562, preserve }, files, tx, issues) {
  const prior = readInputs(process.env.GITHUB_WORKSPACE, baseline, void 0, { transactionPin: sha2562 });
  if (files.includes(prior.files[0])) throw Error();
  const before = inspectReadiness(prior.wire);
  if (prior.snapshot !== void 0) {
    const { replay: replay2 } = checkSnapshot(prior, before);
    if (replay2.execution === "failed") issues.push("baseline-execution-failed");
  }
  if (!before.projection) issues.push("baseline-projection-unavailable");
  const metrics = {
    "baseline-pinned": Boolean(sha2562),
    "baseline-format": before.format,
    "baseline-signatures-verified": before.signaturesVerified,
    "baseline-wire-bytes": before.wireBytes,
    "baseline-projected-bytes": before.projection?.wireBytes ?? "",
    "baseline-remaining-bytes": before.projection?.remainingBytes ?? "",
    "projected-growth-bytes": "",
    "growth-remaining-bytes": ""
  };
  if (preserve) {
    let required = 0;
    let lost = 0;
    for (const [index, signer] of before.signers.entries()) {
      if (signer.scheme !== "ML-DSA-44") continue;
      required++;
      if (tx.signers[index]?.scheme !== "ML-DSA-44") lost++;
    }
    metrics["baseline-ml-positions"] = required;
    metrics["lost-ml-positions"] = lost;
    if (lost) issues.push("ml-position-regression");
  }
  if (before.projection && tx.projection) {
    const growth = tx.projection.wireBytes - before.projection.wireBytes;
    metrics["projected-growth-bytes"] = growth;
    metrics["growth-remaining-bytes"] = maxGrowth - growth;
    if (growth > maxGrowth) issues.push("growth-exceeded");
  }
  return metrics;
}
function evaluate() {
  let stage = "invalid-policy";
  try {
    const free = byteLimit(process.env["INPUT_MIN-FREE"] ?? "0");
    const baselinePin = process.env["INPUT_BASELINE-SHA256"];
    if (flag("REQUIRE-BASELINE-PIN") && !baselinePin)
      return { issues: ["missing-baseline-pin"] };
    const policy = comparisonPolicy(baselinePin);
    const requireMlDsa44 = flag("REQUIRE-ML");
    const requirePayer = flag("REQUIRE-ML-PAYER");
    const requireSender = flag("REQUIRE-ML-SENDER");
    const feeLimit = process.env["INPUT_MAX-FEE-LAMPORTS"];
    if (flag("REQUIRE-FEE-LIMIT") && !feeLimit) return { issues: ["missing-fee-limit"] };
    if (feeLimit && !positiveU64(feeLimit)) return { issues: ["invalid-fee-limit"] };
    const computeInput = process.env["INPUT_MAX-COMPUTE-UNITS"];
    if (flag("REQUIRE-COMPUTE-LIMIT") && !computeInput) return { issues: ["missing-compute-limit"] };
    if (computeInput && (!/^(0|[1-9][0-9]{0,15})$/.test(computeInput) || !Number.isSafeInteger(Number(computeInput))))
      return { issues: ["invalid-compute-limit"] };
    const computeLimit = computeInput ? Number(computeInput) : void 0;
    const slots = slotPolicy();
    if (slots.issue) return { issues: [slots.issue] };
    const { bounds } = slots;
    const reference = process.env["INPUT_SOL-REFERENCE"];
    const referencePin = process.env["INPUT_SOL-REFERENCE-SHA256"];
    if ((flag("REQUIRE-SOL-REFERENCE") || reference || referencePin) && (!reference || !referencePin))
      return { issues: ["missing-sol-reference"] };
    if (referencePin && !/^[a-f0-9]{64}$/.test(referencePin))
      return { issues: ["invalid-sol-reference-pin"] };
    const needsPinnedReplay = Boolean(bounds || reference) || computeLimit !== void 0;
    const requireReplay = flag("REQUIRE-REPLAY") || Boolean(feeLimit) || needsPinnedReplay;
    const requireId = flag("REQUIRE-TRANSACTION-ID");
    const expectedId = process.env["INPUT_EXPECTED-TRANSACTION-ID"];
    if (requireId && !expectedId) return { issues: ["missing-transaction-id"] };
    const expectedPayer = process.env["INPUT_EXPECTED-FEE-PAYER"];
    if ((flag("REQUIRE-FEE-PAYER") || feeLimit) && !expectedPayer) return { issues: ["missing-fee-payer"] };
    if (expectedPayer && !validAddress(expectedPayer)) return { issues: ["invalid-fee-payer"] };
    const { terms, issue } = transferPolicy(requireSender || Boolean(feeLimit || bounds || reference));
    if (issue) return { issues: [issue] };
    const record = process.env.INPUT_RECORD;
    const pins = evidencePins(record, needsPinnedReplay);
    if (pins.issue) return { issues: [pins.issue] };
    stage = "invalid-input";
    const candidate2 = readInputs(
      process.env.GITHUB_WORKSPACE,
      process.env.INPUT_TRANSACTION,
      record,
      pins
    );
    const { wire, snapshot, files } = candidate2;
    stage = "invalid-transaction";
    const { inspection: tx, issues } = assessReadiness(wire, {
      minFreeBytes: free,
      requireMlDsa44
    });
    if (expectedId && tx.transactionId !== expectedId)
      return { issues: ["transaction-id-mismatch"] };
    if (expectedPayer && tx.feePayer !== expectedPayer)
      return { issues: ["fee-payer-mismatch"] };
    const senderScheme = terms && matchedSolSenderScheme(tx, terms);
    if (terms && !senderScheme)
      return { issues: ["sol-transfer-mismatch"] };
    if (!requireMlDsa44) {
      if (requirePayer && tx.feePayerScheme !== "ML-DSA-44") issues.push("payer-not-ml");
      if (requireSender && senderScheme !== "ML-DSA-44") issues.push("sender-not-ml");
    }
    stage = "invalid-record";
    const observation = snapshot === void 0 ? null : checkSnapshot(candidate2, tx);
    const replay2 = observation?.replay;
    let feeWithinLimit, slotInWindow, referenceMatched;
    if (replay2?.execution === "failed") issues.push("execution-failed");
    else if (requireReplay && !replay2?.balanceReplayVerified) issues.push("replay-unavailable");
    else if (feeLimit || bounds || reference) {
      if (replay2.execution !== "success" || replay2.verification !== "system-transfers" || replay2.transfers.length !== 1) return { issues: ["invalid-record"] };
      if (feeLimit) {
        feeWithinLimit = BigInt(replay2.feeLamports) <= BigInt(feeLimit);
        if (!feeWithinLimit) issues.push("fee-limit-exceeded");
      }
      if (bounds) {
        slotInWindow = replay2.slot >= bounds.first && replay2.slot <= bounds.last;
        if (!slotInWindow) issues.push("slot-outside-window");
      }
      if (reference) {
        stage = "invalid-sol-reference";
        if (!matchesReference(reference, referencePin, candidate2, tx, observation))
          return { issues: ["sol-reference-mismatch"] };
        referenceMatched = true;
      }
    }
    const metrics = {
      format: tx.format,
      "signatures-verified": tx.signaturesVerified,
      "fee-payer-scheme": tx.feePayerScheme,
      "ml-dsa-44": tx.mlDsa44,
      ed25519: tx.ed25519,
      "wire-bytes": tx.wireBytes,
      "projected-bytes": tx.projection?.wireBytes ?? "",
      "remaining-bytes": tx.projection?.remainingBytes ?? "",
      "balance-replay-verified": replay2?.balanceReplayVerified ?? false
    };
    if (pins.transactionPin) metrics["transaction-pinned"] = true;
    if (pins.recordPin) metrics["record-pinned"] = true;
    if (pins.wirePin) metrics["wire-pinned"] = true;
    if (referenceMatched) metrics["sol-reference-matched"] = true;
    if (expectedId) metrics["transaction-id-matched"] = true;
    if (expectedPayer) metrics["fee-payer-matched"] = true;
    if (senderScheme) {
      metrics["sol-transfer-matched"] = true;
      metrics["sol-sender-scheme"] = senderScheme;
    }
    if (computeLimit !== void 0 && replay2?.execution === "success" && replay2.balanceReplayVerified) {
      const units = replay2.computeUnitsConsumed;
      if (units == null) issues.push("compute-unavailable");
      else {
        metrics["reported-compute-within-limit"] = units <= computeLimit;
        if (units > computeLimit) issues.push("compute-limit-exceeded");
      }
    }
    if (feeWithinLimit !== void 0) metrics["fee-within-limit"] = feeWithinLimit;
    if (slotInWindow !== void 0) metrics["reported-slot-in-window"] = slotInWindow;
    const plan = process.env["INPUT_SIGNER-PLAN"];
    if (plan) {
      stage = "invalid-signer-plan";
      Object.assign(metrics, projectPlan(plan, tx));
    }
    if (policy) {
      stage = "invalid-baseline";
      Object.assign(metrics, compare(policy, files, tx, issues));
    }
    return {
      metrics,
      issues,
      free,
      hasRecord: Boolean(replay2),
      maxGrowth: policy?.maxGrowth,
      requireMlDsa44,
      requirePayer,
      requireSender,
      requireReplay
    };
  } catch (error) {
    if (stage === "invalid-sol-reference" && error instanceof ChecksumMismatch)
      return { issues: ["sol-reference-checksum-mismatch"] };
    if (stage === "invalid-input" && error instanceof ChecksumMismatch) {
      if (error.role === "wire") return { issues: ["wire-checksum-mismatch"] };
      return { issues: [error.role === "record" ? "record-checksum-mismatch" : "transaction-checksum-mismatch"] };
    }
    return { issues: [stage] };
  }
}
function displayBytes(bytes) {
  return bytes === "" ? "Unavailable" : bytes;
}
function signerRequirement(all, payer, sender) {
  if (all) return "All signers";
  if (payer && sender) return "Fee payer and SOL sender";
  if (sender) return "SOL sender only";
  return payer ? "Fee payer only" : "No";
}
function report({ issues, metrics, free, hasRecord, maxGrowth, requireMlDsa44, requirePayer, requireSender, requireReplay }) {
  const passed = issues.length === 0;
  const outputs = { passed, issues: issues.join(","), ...metrics };
  const rows = ["## Solana readiness " + (passed ? "passed" : "failed"), ""];
  if (metrics) {
    const m = metrics;
    const mlRequired = signerRequirement(requireMlDsa44, requirePayer, requireSender);
    const replay2 = m["balance-replay-verified"] ? "Verified" : hasRecord ? "Unavailable" : "No snapshot";
    rows.push(
      "| Check | Result |",
      "| --- | --- |",
      "| Signed transaction | " + m.format + ", " + m["wire-bytes"] + " bytes |",
      ...m["transaction-pinned"] ? ["| Transaction file SHA-256 | Matched |"] : [],
      ...m["record-pinned"] ? ["| Record file SHA-256 | Matched |"] : [],
      ...m["wire-pinned"] ? ["| Signed binary SHA-256 | Matched |"] : [],
      ...m["transaction-id-matched"] ? ["| Expected transaction ID | Matched |"] : [],
      "| Fee payer | " + m["fee-payer-scheme"] + " |",
      ...m["fee-payer-matched"] ? ["| Expected fee payer | Matched |"] : [],
      ...m["sol-transfer-matched"] ? [
        "| Expected SOL transfer | Matched |",
        "| SOL sender | " + m["sol-sender-scheme"] + " |"
      ] : [],
      ...m["sol-reference-matched"] ? ["| SOL reference | Matched |"] : [],
      "| Verified signatures | " + m["ml-dsa-44"] + " ML-DSA-44, " + m.ed25519 + " Ed25519 |",
      "| ML-DSA-44 required | " + mlRequired + " |",
      "| Projected v2 bytes | " + displayBytes(m["projected-bytes"]) + " |",
      "| Remaining bytes | " + displayBytes(m["remaining-bytes"]) + " |",
      "| Required free bytes | " + free + " |",
      "| Balance replay | " + replay2 + " |",
      "| Balance replay required | " + (requireReplay ? "Yes" : "No") + " |",
      ...Object.hasOwn(m, "fee-within-limit") ? ["| Reported SOL fee | " + (m["fee-within-limit"] ? "Within limit" : "Over limit") + " |"] : [],
      ...Object.hasOwn(m, "reported-compute-within-limit") ? ["| Reported compute units | " + (m["reported-compute-within-limit"] ? "Within limit" : "Over limit") + " |"] : [],
      ...Object.hasOwn(m, "reported-slot-in-window") ? ["| Reported transfer slot | " + (m["reported-slot-in-window"] ? "In range" : "Out of range") + " |"] : [],
      ""
    );
    if (m.format === "v1" || m["baseline-format"] === "v1") rows.push(
      "The v1 check covers envelope signatures only. The v2 estimate keeps embedded program authorizations in the message without verifying them.",
      ""
    );
    if (m["plan-fee-payer-scheme"]) rows.push(
      "### Signer migration plan",
      "",
      "| Estimate | Result |",
      "| --- | --- |",
      "| Planned fee payer | " + m["plan-fee-payer-scheme"] + " |",
      "| Planned signers | " + m["plan-ml-dsa-44"] + " ML-DSA-44, " + m["plan-ed25519"] + " Ed25519 |",
      "| Planned v2 bytes | " + displayBytes(m["plan-projected-bytes"]) + " |",
      "| Planned remaining bytes | " + displayBytes(m["plan-remaining-bytes"]) + " |",
      "",
      "The plan estimates size only. Signer requirements still check actual signatures.",
      ""
    );
    if (maxGrowth !== void 0) rows.push(
      "### Projected size comparison",
      "",
      "| Bytes | Baseline | Candidate |",
      "| --- | ---: | ---: |",
      "| Signed | " + m["baseline-wire-bytes"] + " | " + m["wire-bytes"] + " |",
      "| Projected v2 | " + displayBytes(m["baseline-projected-bytes"]) + " | " + displayBytes(m["projected-bytes"]) + " |",
      "| Remaining | " + displayBytes(m["baseline-remaining-bytes"]) + " | " + displayBytes(m["remaining-bytes"]) + " |",
      "",
      "| Projected growth (bytes) | Allowed | Remaining |",
      "| ---: | ---: | ---: |",
      "| " + displayBytes(m["projected-growth-bytes"]) + " | " + maxGrowth + " | " + displayBytes(m["growth-remaining-bytes"]) + " |",
      "",
      "Baseline signatures verified. " + (m["baseline-pinned"] ? "File checksum matched." : "No file checksum supplied."),
      ""
    );
    if (Object.hasOwn(m, "baseline-ml-positions")) rows.push(
      "### Preserve signed ML-DSA-44 positions",
      "",
      "| Required by baseline | Lost in candidate |",
      "| ---: | ---: |",
      "| " + m["baseline-ml-positions"] + " | " + m["lost-ml-positions"] + " |",
      "",
      "This compares schemes in signed order, starting with the payer. Signer identity and roles are outside this check.",
      ""
    );
    const scope = m["plan-fee-payer-scheme"] ? "The release policy for size and growth" : "The projection";
    rows.push(scope + " assumes ML-DSA-44 for all signers and an 8192-byte limit. This offline check cannot establish finality.");
  }
  for (const issue of issues) {
    rows.push("", "- " + descriptions[issue]);
    console.error("::error::" + descriptions[issue]);
  }
  const summary = rows.join("\n") + "\n";
  if (process.env.GITHUB_OUTPUT) {
    const lines = Object.entries(outputs).map(([key2, value]) => key2 + "=" + value + "\n").join("");
    appendFileSync(process.env.GITHUB_OUTPUT, lines);
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
  if (!passed) process.exitCode = 1;
}
try {
  report(evaluate());
} catch {
  console.error("::error::Could not write the readiness report.");
  process.exitCode = 1;
}
/*! Bundled license information:

@noble/hashes/esm/utils.js:
  (*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/utils.js:
@noble/curves/esm/abstract/modular.js:
@noble/curves/esm/abstract/curve.js:
@noble/curves/esm/abstract/edwards.js:
@noble/curves/esm/ed25519.js:
@noble/curves/utils.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/post-quantum/utils.js:
@noble/post-quantum/_crystals.js:
@noble/post-quantum/ml-dsa.js:
  (*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) *)
*/
