// One picture (PNG or JPG) as a one-page document that looks like pdf.js's, so the PDF editor (js/pdf-markup.js)
// draws it and marks it with no PDF in between. Shared with the OCR tool (Phase O).
// Page units per image pixel: 0.75 (a point at 96 dpi), so text sizes in pt read as on a page. A larger picture (a
// phone photo is 4032 × 3024) is capped at 842 units on its longer side, the height of an A4 page: otherwise an 11 pt
// text box, a 120 pt signature and a 2 pt line would be specks on it. The marks are drawn onto the picture's own
// pixels on download (exportImage in js/pdf-markup.js), whatever the unit.

export const IMG_UNIT = 0.75;
export const MAX_SIDE = 842;
export const unitFor = (w, h) => Math.min(IMG_UNIT, MAX_SIDE / Math.max(w, h));
// iPad Safari cannot draw a canvas over about 16.7 million pixels: a larger picture is made smaller to fit.
export const MAX_IMAGE_PX = 16e6;

// The picture, decoded the right way up (phone photos carry their turn in EXIF).
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { // older Safari: through an <img>, which also follows EXIF
    const url = URL.createObjectURL(file);
    try { const img = new Image(); img.src = url; await img.decode(); return await createImageBitmap(img); }
    finally { URL.revokeObjectURL(url); }
  }
}

/**
 * file (a Blob or File) → a document with numPages 1, getPage(), getMetadata(), getFieldObjects() and `image`:
 * { bitmap, width, height, unit (page units per pixel), type, from: { width, height } (before it was made smaller),
 * note (says so, or '') }.
 */
export async function imageDoc(file) {
  let bmp; try { bmp = await decode(file); } catch { throw new Error(`${file.name || 'This picture'} could not be read: it may be damaged, or a type this browser cannot open (PNG and JPG work).`); }
  const from = { width: bmp.width, height: bmp.height }; let note = '';
  if (bmp.width * bmp.height > MAX_IMAGE_PX) {
    const k = Math.sqrt(MAX_IMAGE_PX / (bmp.width * bmp.height)); const w = Math.floor(bmp.width * k); const h = Math.floor(bmp.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
    bmp = await createImageBitmap(c); c.width = c.height = 0;
    note = `This photo was made smaller to fit the editor: ${from.width.toLocaleString()} × ${from.height.toLocaleString()} → ${w.toLocaleString()} × ${h.toLocaleString()} pixels.`;
  }
  const unit = unitFor(bmp.width, bmp.height); const W = bmp.width * unit; const H = bmp.height * unit;
  const empty = { items: [], styles: {} };
  const page = {
    pageNumber: 1, rotate: 0, view: [0, 0, W, H],
    // as pdf.js: PDF points have y up from the bottom; the viewport has y down from the top
    getViewport: ({ scale = 1 } = {}) => ({
      width: W * scale, height: H * scale, scale, rotation: 0, transform: [scale, 0, 0, -scale, 0, H * scale],
      convertToViewportPoint: (x, y) => [x * scale, (H - y) * scale],
      convertToPdfPoint: (x, y) => [x / scale, H - y / scale],
      convertToViewportRectangle: ([a, b, c, d]) => [a * scale, (H - b) * scale, c * scale, (H - d) * scale],
    }),
    // The picture drawn into the canvas, as pdf.js's render() does: a task with .promise and .cancel().
    render({ canvasContext: ctx, viewport, transform = null }) {
      let stop = false;
      const promise = Promise.resolve().then(() => {
        if (stop) throw new Error('cancelled');
        ctx.save(); if (transform) ctx.setTransform(...transform);
        ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, viewport.width, viewport.height); ctx.restore();
      });
      return { promise, cancel: () => { stop = true; } };
    },
    getTextContent: async () => empty,
    streamTextContent: () => new ReadableStream({ start: (c) => c.close() }),
    getOperatorList: async () => ({ fnArray: [], argsArray: [] }),
    getAnnotations: async () => [],
  };
  return {
    numPages: 1,
    getPage: async () => page,
    getMetadata: async () => ({ info: {}, metadata: null }),
    getFieldObjects: async () => null,
    destroy: () => bmp.close(),
    image: { bitmap: bmp, width: bmp.width, height: bmp.height, unit, type: file.type || '', from, note },
  };
}
