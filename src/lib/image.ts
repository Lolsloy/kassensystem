/** Verkleinert ein Foto auf ein quadratisches Bild, damit es schnell lädt und wenig Platz braucht. */
export async function shrink(file: File, size = 360): Promise<string> {
  let bmp: ImageBitmap | HTMLImageElement
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    bmp = img
    const w = img.naturalWidth || size, h = img.naturalHeight || size
    const c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d')!
    // Logos mit durchsichtigem Rand ganz zeigen, Fotos randlos füllen
    const clear = /png|svg|webp/.test(file.type)
    const k = clear ? Math.min(size / w, size / h) : Math.max(size / w, size / h)
    g.drawImage(bmp, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k)
    const webp = c.toDataURL('image/webp', 0.82)
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL(clear ? 'image/png' : 'image/jpeg', 0.82)
  } catch {
    throw new Error('Dieses Bild kann ich nicht öffnen. Nimm bitte ein JPG oder PNG.')
  } finally { URL.revokeObjectURL(url) }
}
