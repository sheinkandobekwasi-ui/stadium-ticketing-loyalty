import type { TicketRecord } from '../types/ticketing';

/**
 * Pure TypeScript ISO/IEC 18004 QR Code Model 2 encoder (Byte mode, EC Level M, Versions 1–14).
 * Produces a 2D boolean matrix (`true` = dark module) with zero external dependencies.
 */

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  alignmentCenters: number[];
  blocks: Array<{ count: number; dataCount: number; ecCount: number }>;
}

const VERSION_SPECS_M: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, alignmentCenters: [], blocks: [{ count: 1, dataCount: 16, ecCount: 10 }] },
  { version: 2, size: 25, dataCodewords: 28, alignmentCenters: [6, 18], blocks: [{ count: 1, dataCount: 28, ecCount: 16 }] },
  { version: 3, size: 29, dataCodewords: 44, alignmentCenters: [6, 22], blocks: [{ count: 1, dataCount: 44, ecCount: 26 }] },
  { version: 4, size: 33, dataCodewords: 64, alignmentCenters: [6, 26], blocks: [{ count: 2, dataCount: 32, ecCount: 18 }] },
  { version: 5, size: 37, dataCodewords: 86, alignmentCenters: [6, 30], blocks: [{ count: 2, dataCount: 43, ecCount: 24 }] },
  { version: 6, size: 41, dataCodewords: 108, alignmentCenters: [6, 34], blocks: [{ count: 4, dataCount: 27, ecCount: 16 }] },
  { version: 7, size: 45, dataCodewords: 124, alignmentCenters: [6, 22, 38], blocks: [{ count: 4, dataCount: 31, ecCount: 18 }] },
  {
    version: 8,
    size: 49,
    dataCodewords: 154,
    alignmentCenters: [6, 24, 42],
    blocks: [
      { count: 2, dataCount: 38, ecCount: 22 },
      { count: 2, dataCount: 39, ecCount: 22 },
    ],
  },
  {
    version: 9,
    size: 53,
    dataCodewords: 182,
    alignmentCenters: [6, 26, 46],
    blocks: [
      { count: 3, dataCount: 36, ecCount: 22 },
      { count: 2, dataCount: 37, ecCount: 22 },
    ],
  },
  {
    version: 10,
    size: 57,
    dataCodewords: 216,
    alignmentCenters: [6, 28, 50],
    blocks: [
      { count: 4, dataCount: 43, ecCount: 26 },
      { count: 1, dataCount: 44, ecCount: 26 },
    ],
  },
  {
    version: 11,
    size: 61,
    dataCodewords: 254,
    alignmentCenters: [6, 30, 54],
    blocks: [
      { count: 1, dataCount: 50, ecCount: 30 },
      { count: 4, dataCount: 51, ecCount: 30 },
    ],
  },
  {
    version: 12,
    size: 65,
    dataCodewords: 290,
    alignmentCenters: [6, 32, 58],
    blocks: [
      { count: 6, dataCount: 36, ecCount: 22 },
      { count: 2, dataCount: 37, ecCount: 22 },
    ],
  },
  {
    version: 13,
    size: 69,
    dataCodewords: 334,
    alignmentCenters: [6, 34, 62],
    blocks: [
      { count: 8, dataCount: 37, ecCount: 22 },
      { count: 1, dataCount: 38, ecCount: 22 },
    ],
  },
  {
    version: 14,
    size: 73,
    dataCodewords: 365,
    alignmentCenters: [6, 26, 46, 66],
    blocks: [
      { count: 4, dataCount: 40, ecCount: 24 },
      { count: 5, dataCount: 41, ecCount: 24 },
    ],
  },
];

// GF(256) exp & log tables for primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildRsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return res.slice(data.length);
}

function encodeBytesToCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator: 0100
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for V1-V9, 16 bits for V10-V26)
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);

  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.dataCodewords);
  let cwIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i + b];
    }
    codewords[cwIdx++] = val;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (cwIdx < spec.dataCodewords) {
    codewords[cwIdx++] = padBytes[padIdx % 2];
    padIdx++;
  }

  return codewords;
}

function interleaveBlocks(dataCodewords: Uint8Array, spec: VersionSpec): number[] {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const group of spec.blocks) {
    for (let i = 0; i < group.count; i++) {
      const slice = dataCodewords.slice(offset, offset + group.dataCount);
      offset += group.dataCount;
      dataBlocks.push(slice);
      ecBlocks.push(computeRsRemainder(slice, group.ecCount));
    }
  }

  const resultBits: number[] = [];
  const pushByte = (byte: number) => {
    for (let i = 7; i >= 0; i--) {
      resultBits.push((byte >>> i) & 1);
    }
  };

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let col = 0; col < maxDataLen; col++) {
    for (const block of dataBlocks) {
      if (col < block.length) pushByte(block[col]);
    }
  }

  const maxEcLen = Math.max(...ecBlocks.map((b) => b.length));
  for (let col = 0; col < maxEcLen; col++) {
    for (const block of ecBlocks) {
      if (col < block.length) pushByte(block[col]);
    }
  }

  return resultBits;
}

function computeFormatBitsM(maskPattern: number): number {
  // EC Level M indicator is 00 (0)
  const data = (0b00 << 3) | (maskPattern & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x1f25 << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function createFunctionGrid(spec: VersionSpec): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const n = spec.size;
  const modules = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const isFunction = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      modules[r][c] = dark;
      isFunction[r][c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = top + dy;
        const c = left + dx;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const dist = Math.max(Math.abs(dy - 3), Math.abs(dx - 3));
        setFunc(r, c, dist !== 2 && dist !== 4);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      // Skip corners overlapping the 3 finder patterns
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0)
      ) {
        continue;
      }
      const cy = centers[i];
      const cx = centers[j];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setFunc(cy + dy, cx + dx, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, n - 1 - i, false);
    if (i < 7) setFunc(n - 1 - i, 8, false);
  }
  setFunc(n - 8, 8, true); // Dark module

  // Version info for version >= 7
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = (i % 3) + n - 11;
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  return { modules, isFunction };
}

function drawFormatBits(modules: boolean[][], maskPattern: number): void {
  const n = modules.length;
  const bits = computeFormatBitsM(maskPattern);

  for (let i = 0; i < 6; i++) modules[8][i] = Boolean((bits >>> i) & 1);
  modules[8][7] = Boolean((bits >>> 6) & 1);
  modules[8][8] = Boolean((bits >>> 7) & 1);
  modules[7][8] = Boolean((bits >>> 8) & 1);
  for (let i = 9; i < 15; i++) modules[14 - i][8] = Boolean((bits >>> i) & 1);

  for (let i = 0; i < 8; i++) modules[8][n - 1 - i] = Boolean((bits >>> i) & 1);
  for (let i = 8; i < 15; i++) modules[n - 15 + i][8] = Boolean((bits >>> i) & 1);
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function evaluatePenalty(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row/col
  for (let r = 0; r < n; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const color = modules[r][c];
      if (
        color === modules[r][c + 1] &&
        color === modules[r + 1][c] &&
        color === modules[r + 1][c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns
  const matchPattern = (arr: boolean[], start: number): boolean => {
    const p1 = [true, false, true, true, true, false, true, false, false, false, false];
    const p2 = [false, false, false, false, true, false, true, true, true, false, true];
    return (
      p1.every((v, idx) => arr[start + idx] === v) ||
      p2.every((v, idx) => arr[start + idx] === v)
    );
  };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= n - 11; c++) {
      if (matchPattern(modules[r], c)) penalty += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    const col = modules.map((row) => row[c]);
    for (let r = 0; r <= n - 11; r++) {
      if (matchPattern(col, r)) penalty += 40;
    }
  }

  // Rule 4: Dark/light balance
  let darkCount = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const pct = (darkCount * 100) / (n * n);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Encode any UTF-8 string into a scannable QR Code boolean matrix.
 */
export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);

  const spec = VERSION_SPECS_M.find((v) => {
    const overheadBits = 4 + (v.version <= 9 ? 8 : 16);
    const maxDataBytes = Math.floor((v.dataCodewords * 8 - overheadBits) / 8);
    return bytes.length <= maxDataBytes;
  });

  if (!spec) {
    throw new Error('QR payload exceeds supported Version 14 capacity.');
  }

  const dataCodewords = encodeBytesToCodewords(bytes, spec);
  const streamBits = interleaveBlocks(dataCodewords, spec);

  const { modules: baseModules, isFunction } = createFunctionGrid(spec);
  const n = spec.size;

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? n - 1 - vert : vert;
        if (!isFunction[r][c] && bitIdx < streamBits.length) {
          baseModules[r][c] = Boolean(streamBits[bitIdx]);
          bitIdx++;
        }
      }
    }
  }

  let bestMatrix: boolean[][] | null = null;
  let lowestPenalty = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) =>
        isFunction[r][c] ? val : maskCondition(mask, r, c) ? !val : val
      )
    );
    drawFormatBits(candidate, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < lowestPenalty) {
      lowestPenalty = penalty;
      bestMatrix = candidate;
    }
  }

  return bestMatrix || baseModules;
}

/**
 * Build the structured JSON QR payload encoding the required ticket verification fields.
 */
export function buildTicketQrPayload(ticket: Pick<
  TicketRecord,
  'ticketId' | 'matchId' | 'seatId' | 'occupantGhanaCard' | 'supportedClubId'
>): string {
  return JSON.stringify({
    ticketId: ticket.ticketId,
    matchId: ticket.matchId,
    seatId: ticket.seatId,
    occupantGhanaCard: ticket.occupantGhanaCard,
    supportedClubId: ticket.supportedClubId,
  });
}
