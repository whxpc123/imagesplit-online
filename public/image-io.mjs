import { LIMITS } from './core.mjs';
export async function decodeImage(file) {
  if (file.size > LIMITS.bytes) throw new Error('Choose an image up to 20 MB.');
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPG or WebP image.');
  let image;
  try { image=await createImageBitmap(file); } catch { throw new Error('This image could not be opened. Choose another file.'); }
  if (image.width*image.height>LIMITS.pixels || image.width>LIMITS.edge || image.height>LIMITS.edge) {image.close();throw new Error('Use an image up to 40 megapixels and 32,767 pixels per side.');}
  return image;
}
export function saveBlob(blob,name) {
  const url=URL.createObjectURL(blob), a=document.createElement('a'); a.href=url; a.download=name; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function canvasBlob(canvas,format='png',quality=.92) {
  const mime=format==='jpg'?'image/jpeg':`image/${format}`;
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type===mime?resolve(blob):reject(new Error('Export failed. Choose PNG or a smaller image.')),mime,quality));
}
