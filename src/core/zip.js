// core/zip.js: read the file list of a .zip (central directory); decompression is done by the caller (DecompressionStream 'deflate-raw' in the browser, zlib in tests). Exports: MM.zip.entries(bytes) → [{name, method, size, data}].
(function () {
  'use strict';
  var MM = globalThis.MM = globalThis.MM || {};

  /**
   * @param {Uint8Array} bytes  the whole .zip file
   * @returns {{name:string, method:number, size:number, data:Uint8Array}[]}
   *   method 0 = stored (data is the file), 8 = deflate (data is raw deflate). Throws if not a zip.
   */
  function entries(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length;
    var u16 = function (o) { return dv.getUint16(o, true); }, u32 = function (o) { return dv.getUint32(o, true); };
    // End of central directory: signature 0x06054b50, within the last 64 KB + 22 bytes.
    var eocd = -1;
    for (var i = n - 22; i >= Math.max(0, n - 65557); i--) if (u32(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not a zip file');
    var count = u16(eocd + 10), p = u32(eocd + 16), out = [];
    for (var k = 0; k < count; k++) {
      if (u32(p) !== 0x02014b50) throw new Error('zip: damaged directory');
      var method = u16(p + 10), csize = u32(p + 20), size = u32(p + 24), nlen = u16(p + 28), xlen = u16(p + 30), clen = u16(p + 32), local = u32(p + 42);
      var name = utf8(bytes.subarray(p + 46, p + 46 + nlen));
      if (u32(local) !== 0x04034b50) throw new Error('zip: damaged entry ' + name);
      var start = local + 30 + u16(local + 26) + u16(local + 28);
      out.push({ name: name, method: method, size: size, data: bytes.subarray(start, start + csize) });
      p += 46 + nlen + xlen + clen;
    }
    return out;
  }

  function utf8(b) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(b);
    var s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s;
  }

  MM.zip = { entries: entries };
})();
