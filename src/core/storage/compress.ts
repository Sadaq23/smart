export async function compressText(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  const cs = new CompressionStream('gzip');
  const outPromise = new Response(cs.readable).arrayBuffer();
  const writer = cs.writable.getWriter();
  await writer.write(new Uint8Array(bytes));
  await writer.close();
  return new Uint8Array(await outPromise);
}

export async function decompressText(data: Uint8Array): Promise<string> {
  const ds = new DecompressionStream('gzip');
  const outPromise = new Response(ds.readable).arrayBuffer();
  const writer = ds.writable.getWriter();
  await writer.write(new Uint8Array(data));
  await writer.close();
  return new TextDecoder().decode(await outPromise);
}
