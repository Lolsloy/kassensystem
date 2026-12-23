/** Verkleinert ein Foto auf ein quadratisches Bild, damit es schnell lädt und wenig Platz braucht. */
export async function shrink(file: File, size = 360, whole = false): Promise<string> {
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
    const clear = whole ? /png|svg|webp/.test(file.type) && hasAlpha(img) : /png|svg|webp/.test(file.type)
    const k = clear ? Math.min(size / w, size / h) : Math.max(size / w, size / h)
    g.drawImage(bmp, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k)
    const webp = c.toDataURL('image/webp', 0.82)
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL(clear ? 'image/png' : 'image/jpeg', 0.82)
  } catch {
    throw new Error('Dieses Bild kann ich nicht öffnen. Nimm bitte ein JPG oder PNG.')
  } finally { URL.revokeObjectURL(url) }
}
/** Hat das Bild durchsichtige Ecken? */
function hasAlpha(img: HTMLImageElement) {
  const c = document.createElement('canvas'); c.width = c.height = 16
  const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 16, 16)
  const d = g.getImageData(0, 0, 16, 16).data
  return [0, 15, 240, 255].some(i => d[i * 4 + 3] < 40)
}
/** Für die Zeichen-KI: JPEG unter 512 Pixel auf weißem Grund. */
export async function toJpeg(src: string, size = 480): Promise<string> {
  const img = new Image(); img.src = src; await img.decode()
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, size, size)
  const w = img.naturalWidth || size, h = img.naturalHeight || size, k = Math.min(size / w, size / h)
  g.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k)
  return c.toDataURL('image/jpeg', 0.9)
}
