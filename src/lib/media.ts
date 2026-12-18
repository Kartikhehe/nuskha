export function matchesContainer(bytes: Uint8Array, mime: string) {
  const ascii = (start: number, n: number) =>
    String.fromCharCode(...bytes.subarray(start, start + n));
  if (bytes.length < 8) return false;
  if (mime === "video/webm")
    return (
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  if (mime === "audio/ogg" || mime === "audio/opus")
    return ascii(0, 4) === "OggS";
  if (mime === "audio/mpeg")
    return (
      ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2)
    );
  if (
    ["video/mp4", "video/quicktime", "audio/mp4", "audio/x-m4a"].includes(mime)
  )
    return bytes.length >= 12 && ascii(4, 4) === "ftyp";
  return false;
}
