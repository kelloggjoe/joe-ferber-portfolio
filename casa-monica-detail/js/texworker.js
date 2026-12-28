// Web Worker: draws one procedural texture per message on an OffscreenCanvas
// and sends it back as an ImageBitmap (see prefetchHeavy in textures.js).
import { generators, setAnisotropy, setTextureFactory } from './textures.js?v=96cba8dc51';

setTextureFactory((c, p) => ({ __tex: true, canvas: c, p }));

self.onmessage = (e) => {
  const { id, name, args, aniso } = e.data;
  try {
    setAnisotropy(aniso);
    const r = generators[name](...args);
    const transfer = [];
    // Flip vertically: WebGL ignores flipY for ImageBitmaps, and a canvas
    // texture is normally uploaded flipped, so this keeps the same orientation.
    const pack = (d) => {
      const c = d.canvas, f = new OffscreenCanvas(c.width, c.height), g = f.getContext('2d');
      g.translate(0, c.height); g.scale(1, -1); g.drawImage(c, 0, 0);
      const bitmap = f.transferToImageBitmap(); transfer.push(bitmap); return { __tex: true, bitmap, p: d.p };
    };
    let result;
    if (r && r.__tex) result = pack(r);
    else { result = {}; for (const [k, v] of Object.entries(r)) result[k] = v && v.__tex ? pack(v) : v; }
    self.postMessage({ id, result }, transfer);
  } catch (err) {
    self.postMessage({ id, result: null, error: String(err) });
  }
};
