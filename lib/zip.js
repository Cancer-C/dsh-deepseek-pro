/**
 * Minimal ZIP writer (no dependencies): deflate-deflated entries for text,
 * stored entries for already-compressed images. Enough for exporting a
 * conversation bundle that Windows Explorer, 7-Zip and macOS can open.
 */
import { crc32, deflateRawSync } from 'node:zlib'

/**
 * Build a ZIP archive from entries.
 * @param entries - `{ path: string, data: Uint8Array | string, store?: boolean }[]`.
 * @returns the archive bytes.
 */
export function buildZip(entries) {
  const chunks = []
  const central = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.path.replace(/\\/g, '/'), 'utf8')
    const data = typeof entry.data === 'string' ? Buffer.from(entry.data, 'utf8') : Buffer.from(entry.data)
    const store = entry.store === true
    const compressed = store ? data : deflateRawSync(data)
    const method = store ? 0 : 8
    const crc = crc32(data) >>> 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(0, 10) // time
    local.writeUInt16LE(0x21, 12) // date (1980-01-01)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    chunks.push(local, name, compressed)
    central.push({ name, crc, compressed: compressed.length, size: data.length, method, offset })
    offset += local.length + name.length + compressed.length
  }
  const centralStart = offset
  for (const c of central) {
    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(20, 6)
    header.writeUInt16LE(0x0800, 8)
    header.writeUInt16LE(c.method, 10)
    header.writeUInt16LE(0, 12)
    header.writeUInt16LE(0x21, 14)
    header.writeUInt32LE(c.crc, 16)
    header.writeUInt32LE(c.compressed, 20)
    header.writeUInt32LE(c.size, 24)
    header.writeUInt16LE(c.name.length, 28)
    header.writeUInt16LE(0, 30) // extra
    header.writeUInt16LE(0, 32) // comment
    header.writeUInt16LE(0, 34) // disk
    header.writeUInt16LE(0, 36) // internal attr
    header.writeUInt32LE(0, 38) // external attr
    header.writeUInt32LE(c.offset, 42)
    chunks.push(header, c.name)
    offset += header.length + c.name.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(central.length, 8)
  end.writeUInt16LE(central.length, 10)
  end.writeUInt32LE(offset - centralStart, 12)
  end.writeUInt32LE(centralStart, 16)
  end.writeUInt16LE(0, 20)
  chunks.push(end)
  return Buffer.concat(chunks)
}