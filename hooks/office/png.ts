// Bounded PNG decoder for the hook sandbox (no DOM, Node or native modules).
// PNG filters, palette/tRNS, 1/2/4/8/16-bit samples, Adam7 and zlib/DEFLATE.
export type Png = { width: number; height: number; rgba: Uint8Array }

const invalid = (): never => { throw new Error('Invalid or unsupported character PNG') }
const u32 = (b: Uint8Array, p: number): number => ((b[p] ?? 0) * 0x1000000 + ((b[p + 1] ?? 0) << 16) + ((b[p + 2] ?? 0) << 8) + (b[p + 3] ?? 0)) >>> 0
const u16 = (b: Uint8Array, p: number): number => ((b[p] ?? 0) << 8) | (b[p + 1] ?? 0)
const CRC = new Uint32Array(256)
for (let i = 0; i < 256; i += 1) {
  let n = i
  for (let j = 0; j < 8; j += 1) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0)
  CRC[i] = n >>> 0
}
const crc32 = (bytes: Uint8Array, from: number, to: number): number => {
  let n = 0xffffffff
  for (let i = from; i < to; i += 1) n = (n >>> 8) ^ (CRC[(n ^ (bytes[i] ?? 0)) & 255] ?? 0)
  return (n ^ 0xffffffff) >>> 0
}

type Tree = { codes: Map<number, number>[]; max: number }
const tree = (lengths: readonly number[]): Tree => {
  const counts = new Array<number>(16).fill(0)
  const next = new Array<number>(16).fill(0)
  const codes = Array.from({ length: 16 }, () => new Map<number, number>())
  let max = 0, code = 0, left = 1
  for (const size of lengths) {
    if (size < 0 || size > 15) invalid()
    if (size > 0) { counts[size] = (counts[size] ?? 0) + 1; max = Math.max(max, size) }
  }
  for (let size = 1; size <= 15; size += 1) {
    left = left * 2 - (counts[size] ?? 0)
    if (left < 0) invalid()
    code = (code + (counts[size - 1] ?? 0)) * 2
    next[size] = code
  }
  lengths.forEach((size, symbol) => {
    if (size === 0) return
    let forward = next[size] ?? 0, reversed = 0
    next[size] = forward + 1
    for (let j = 0; j < size; j += 1) { reversed = (reversed << 1) | (forward & 1); forward >>>= 1 }
    codes[size]?.set(reversed, symbol)
  })
  return { codes, max }
}
const FIXED = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))
const FIXED_DISTANCE = tree(new Array<number>(32).fill(5))
const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
const DISTANCES = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
const DISTANCE_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]

const inflate = (data: Uint8Array, expected: number): Uint8Array => {
  if (data.length < 6 || ((data[0] ?? 0) & 15) !== 8 || (data[0] ?? 0) > 120 || u16(data, 0) % 31 !== 0 || ((data[1] ?? 0) & 32)) invalid()
  const out = new Uint8Array(expected)
  let bit = 16, pos = 0
  const bits = (count: number): number => {
    if (bit + count > (data.length - 4) * 8) invalid()
    let value = 0
    for (let i = 0; i < count; i += 1, bit += 1) value |= (((data[bit >>> 3] ?? 0) >>> (bit & 7)) & 1) << i
    return value
  }
  const symbol = (t: Tree): number => {
    let code = 0
    for (let size = 1; size <= t.max; size += 1) {
      code |= bits(1) << (size - 1)
      const value = t.codes[size]?.get(code)
      if (value !== undefined) return value
    }
    return invalid()
  }
  const put = (value: number): void => { if (pos >= expected) invalid(); out[pos++] = value }
  let last = 0
  do {
    last = bits(1)
    const kind = bits(2)
    if (kind === 0) {
      bit = (bit + 7) & ~7
      const length = bits(16)
      if ((length ^ bits(16)) !== 65535) invalid()
      for (let i = 0; i < length; i += 1) put(bits(8))
      continue
    }
    if (kind === 3) invalid()
    let lit = FIXED, dist = FIXED_DISTANCE
    if (kind === 2) {
      const nlit = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4
      if (nlit > 286) invalid()
      const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
      const sizes = new Array<number>(19).fill(0)
      for (let i = 0; i < ncode; i += 1) sizes[order[i] ?? 0] = bits(3)
      const codeTree = tree(sizes), lengths: number[] = []
      while (lengths.length < nlit + ndist) {
        const value = symbol(codeTree)
        if (value < 16) lengths.push(value)
        else {
          if (value > 18 || (value === 16 && lengths.length === 0)) invalid()
          const repeat = bits(value === 16 ? 2 : value === 17 ? 3 : 7) + (value === 18 ? 11 : 3)
          const previous = value === 16 ? lengths[lengths.length - 1] ?? 0 : 0
          if (lengths.length + repeat > nlit + ndist) invalid()
          for (let j = 0; j < repeat; j += 1) lengths.push(previous)
        }
      }
      if (!lengths[256]) invalid()
      lit = tree(lengths.slice(0, nlit)); dist = tree(lengths.slice(nlit))
    }
    for (;;) {
      const value = symbol(lit)
      if (value < 256) { put(value); continue }
      if (value === 256) break
      const index = value - 257
      if (index >= LENGTHS.length) invalid()
      const length = (LENGTHS[index] ?? 0) + bits(LENGTH_BITS[index] ?? 0)
      const distanceCode = symbol(dist)
      if (distanceCode >= DISTANCES.length) invalid()
      const distance = (DISTANCES[distanceCode] ?? 0) + bits(DISTANCE_BITS[distanceCode] ?? 0)
      if (distance > pos) invalid()
      for (let i = 0; i < length; i += 1) put(out[pos - distance] ?? 0)
    }
  } while (!last)
  if (pos !== expected || Math.ceil(bit / 8) !== data.length - 4) invalid()
  let a = 1, b = 0
  for (const byte of out) { a = (a + byte) % 65521; b = (b + a) % 65521 }
  if (((b * 65536 + a) >>> 0) !== u32(data, data.length - 4)) invalid()
  return out
}

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c)
  return x <= y && x <= z ? a : y <= z ? b : c
}

/** Decode only the expected sheet dimensions, checking CRC, Adler and output bounds. */
export const decodePng = (data: Uint8Array, width: number, height: number): Png => {
  if (data.length > 24 * 1024 * 1024 || width <= 0 || height <= 0 || width * height > 2880 * 5760 || u32(data, 0) !== 0x89504e47 || u32(data, 4) !== 0x0d0a1a0a) invalid()
  let depth = 0, color = -1, interlace = 0, ended = false, total = 0
  let palette = new Uint8Array(0), alpha = new Uint8Array(0)
  const parts: Uint8Array[] = []
  for (let pos = 8; pos < data.length;) {
    if (pos + 12 > data.length) invalid()
    const size = u32(data, pos), end = pos + 8 + size
    if (end + 4 > data.length || crc32(data, pos + 4, end) !== u32(data, end)) invalid()
    const kind = String.fromCharCode(...data.subarray(pos + 4, pos + 8)), body = data.subarray(pos + 8, end)
    if (pos === 8 && kind !== 'IHDR') invalid()
    if (kind === 'IHDR') {
      if (pos !== 8 || size !== 13 || u32(body, 0) !== width || u32(body, 4) !== height || body[10] !== 0 || body[11] !== 0) invalid()
      depth = body[8] ?? 0; color = body[9] ?? -1; interlace = body[12] ?? 0
      const allowed: Record<number, readonly number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] }
      if (!allowed[color]?.includes(depth) || interlace > 1) invalid()
    } else if (kind === 'PLTE') {
      if (size === 0 || size > 768 || size % 3) invalid()
      palette = body.slice()
    } else if (kind === 'tRNS') alpha = body.slice()
    else if (kind === 'IDAT') { parts.push(body); total += size }
    else if (kind === 'IEND') { if (size !== 0 || end + 4 !== data.length) invalid(); ended = true }
    else if (((data[pos + 4] ?? 0) & 32) === 0 || kind === 'acTL') invalid()
    pos = end + 4
  }
  if (!ended || !total || (color === 3 && !palette.length)) invalid()
  if ((color === 0 && alpha.length !== 0 && alpha.length !== 2) || (color === 2 && alpha.length !== 0 && alpha.length !== 6) || (color === 3 && alpha.length > palette.length / 3) || ((color === 4 || color === 6) && alpha.length)) invalid()
  const channels = color === 2 ? 3 : color === 4 ? 2 : color === 6 ? 4 : 1
  const bpp = Math.max(1, Math.ceil(channels * depth / 8))
  const passes = interlace === 0 ? [[0, 0, 1, 1]] : [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]
  let expected = 0
  for (const [sx = 0, sy = 0, dx = 1, dy = 1] of passes) {
    const w = Math.max(0, Math.ceil((width - sx) / dx)), h = Math.max(0, Math.ceil((height - sy) / dy))
    if (w && h) expected += (Math.ceil(w * channels * depth / 8) + 1) * h
  }
  const compressed = new Uint8Array(total)
  let offset = 0
  for (const part of parts) { compressed.set(part, offset); offset += part.length }
  const raw = inflate(compressed, expected), rgba = new Uint8Array(width * height * 4)
  let cursor = 0
  for (const [sx = 0, sy = 0, dx = 1, dy = 1] of passes) {
    const w = Math.max(0, Math.ceil((width - sx) / dx)), h = Math.max(0, Math.ceil((height - sy) / dy))
    if (!w || !h) continue
    const rowBytes = Math.ceil(w * channels * depth / 8)
    let previous = new Uint8Array(rowBytes)
    for (let y = 0; y < h; y += 1) {
      const filter = raw[cursor++] ?? 5, row = raw.slice(cursor, cursor + rowBytes)
      cursor += rowBytes
      if (filter > 4) invalid()
      for (let i = 0; i < rowBytes; i += 1) {
        const a = i < bpp ? 0 : row[i - bpp] ?? 0, b = previous[i] ?? 0, c = i < bpp ? 0 : previous[i - bpp] ?? 0
        row[i] = ((row[i] ?? 0) + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? Math.floor((a + b) / 2) : paeth(a, b, c))) & 255
      }
      const sample = (i: number): number => depth === 16 ? u16(row, i * 2) : depth === 8 ? row[i] ?? 0 : ((row[Math.floor(i * depth / 8)] ?? 0) >>> (8 - depth - (i * depth % 8))) & ((1 << depth) - 1)
      const byte = (v: number): number => Math.round(v * 255 / (depth === 16 ? 65535 : (1 << depth) - 1))
      for (let x = 0; x < w; x += 1) {
        const target = ((sy + y * dy) * width + sx + x * dx) * 4, start = x * channels
        const r = sample(start), g = sample(start + 1), b = sample(start + 2)
        if (color === 3) {
          if (r * 3 >= palette.length) invalid()
          rgba[target] = palette[r * 3] ?? 0; rgba[target + 1] = palette[r * 3 + 1] ?? 0; rgba[target + 2] = palette[r * 3 + 2] ?? 0; rgba[target + 3] = alpha[r] ?? 255
        } else {
          rgba[target] = byte(r); rgba[target + 1] = byte(color === 2 || color === 6 ? g : r); rgba[target + 2] = byte(color === 2 || color === 6 ? b : r)
          rgba[target + 3] = color === 4 ? byte(g) : color === 6 ? byte(sample(start + 3)) : alpha.length && (color === 0 ? r === u16(alpha, 0) : r === u16(alpha, 0) && g === u16(alpha, 2) && b === u16(alpha, 4)) ? 0 : 255
        }
        // Invisible RGB is immaterial; normalizing it keeps editor re-saves stable.
        if (rgba[target + 3] === 0) rgba.fill(0, target, target + 3)
      }
      previous = row
    }
  }
  return { width, height, rgba }
}
