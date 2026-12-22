const SVG_NS = 'http://www.w3.org/2000/svg';

// Keep this capability probe local to shapes: importing this module in a
// non-browser environment must not break the existing rectangular modes.
export function shapeSupported() {
  if (typeof document === 'undefined' || typeof Path2D !== 'function' ||
      typeof document.createElementNS !== 'function') return false;
  try {
    const context = document.createElement('canvas').getContext('2d');
    if (!context || typeof context.clip !== 'function' || typeof context.setTransform !== 'function') return false;
    const path = new Path2D('M0 0L1 0L0 1Z');
    if (typeof path.addPath !== 'function') return false;
    context.clip(path);
    return !!document.createElementNS(SVG_NS, 'svg').createSVGPoint;
  } catch {
    return false;
  }
}

function prepare(canvas, width, height, format) {
  // Assigning dimensions also clears old pixels, transforms and clipping state.
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('SHAPE_CANVAS');
  if (format === 'jpg' || format === 'jpeg' || format === 'image/jpeg') {
    // The entire rectangular file needs white, including pixels outside the
    // path and transparent source pixels inside it. Fill before applying clip.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return context;
}

export function paintShapeTile(canvas, source, tile, {format = 'png', maxSide = Infinity, sourceOrigin = {x:0,y:0}} = {}) {
  const scale = Math.min(1, maxSide / Math.max(tile.width, tile.height));
  const context = prepare(canvas, tile.width * scale, tile.height * scale, format);
  context.save();
  // Planner paths remain in original image coordinates. One transform moves
  // both the mask and image into this tile's integer export rectangle.
  context.setTransform(scale, 0, 0, scale, -tile.x * scale, -tile.y * scale);
  context.clip(new Path2D(tile.path));
  context.drawImage(source, -sourceOrigin.x, -sourceOrigin.y);
  context.restore();
  // The caller may still be awaiting toBlob(). It owns releasing this canvas
  // only after encoding has settled; never resize it as renderer cleanup.
  return canvas;
}

export function paintShapePreview(canvas, source, plan, format, size) {
  const {crop} = plan;
  // Complete mode is an original-layout reference even for JPG. Opaque tile
  // rectangles must never cover neighboring pieces in the main preview.
  const context = prepare(canvas, size.width, size.height, plan.group === 'crop' ? format : 'png');
  context.save();
  context.setTransform(canvas.width / crop.width, 0, 0, canvas.height / crop.height,
    -crop.x * canvas.width / crop.width, -crop.y * canvas.height / crop.height);
  if (plan.group === 'crop') {
    // A union clip draws original alpha once, even if two antialiased edges
    // happen to touch. The exact planner paths also drive tile exports and hits.
    const mask = new Path2D();
    for (const tile of plan.tiles) mask.addPath(new Path2D(tile.path));
    context.clip(mask);
  }
  const origin=plan.sourceOrigin || {x:0,y:0};
  context.drawImage(source, -origin.x, -origin.y);
  context.restore();
  return canvas;
}

function svgElement(name, attributes) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

export function createShapeOverlay(plan, {labelFor, onDownload}) {
  const {crop} = plan;
  const svg = svgElement('svg', {
    class: 'shape-overlay', viewBox: `${crop.x} ${crop.y} ${crop.width} ${crop.height}`,
    preserveAspectRatio: 'none', width: '100%', height: '100%',
    'pointer-events': 'none'
  });
  // SVG uses paint order for hit priority. Smaller indices appear last, so an
  // exact shared-boundary click resolves deterministically to the smaller one.
  for (const tile of [...plan.tiles].sort((a, b) => b.index - a.index)) {
    const label = labelFor(tile);
    const hit = svgElement('path', {
      class: 'shape-hit', d: tile.path, fill: 'transparent', stroke: 'none',
      'pointer-events': 'fill', tabindex: '0', role: 'button',
      'aria-label': label, 'data-index': tile.index
    });
    const title = svgElement('title', {});
    title.textContent = label;
    hit.append(title);
    hit.addEventListener('click', () => onDownload(tile));
    hit.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) onDownload(tile);
    });
    svg.append(hit);
  }

  const seen = new Set();
  for (const guide of plan.guides) {
    if (seen.has(guide.id)) continue;
    seen.add(guide.id);
    for (const [className, stroke, width] of [
      ['shape-guide-contrast', 'var(--cut-contrast, #fff)', 3],
      ['shape-guide-color', 'var(--cut-color, #1d2939)', 1]
    ]) {
      svg.append(svgElement('path', {
        class: className, d: guide.path, fill: 'none', stroke,
        'stroke-width': width, 'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'none', 'aria-hidden': 'true'
      }));
    }
  }
  const numbers = [];
  for (const tile of plan.tiles) {
    const number = svgElement('text', {
      class: 'shape-label', x: tile.label.x, y: tile.label.y,
      'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-size': crop.width / 50,
      'pointer-events': 'none', 'aria-hidden': 'true'
    });
    number.textContent = String(tile.index).padStart(2, '0');
    numbers.push(number);
    svg.append(number);
  }
  // SVG font sizes are source-space units too. Keep labels near 12 screen px
  // after the fit/all view or responsive container changes, without moving the
  // planner's guaranteed-interior label positions or altering hit geometry.
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => {
      if (!svg.isConnected) { disconnect(); return; }
      const width = svg.getBoundingClientRect().width;
      if (width <= 0) return;
      const fontSize = 12 * crop.width / width;
      for (const number of numbers) number.setAttribute('font-size', String(fontSize));
    });
    // ResizeObserver may report zero while an ancestor is hidden, then never
    // report again when the already-zero-size SVG is removed. Observe DOM
    // removals independently, including removal of an ancestor. Child-list
    // observation ignores our label attributes and disconnects with the resize
    // observer, so the document cannot retain detached overlays or callbacks.
    const removals = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      if (!svg.isConnected) disconnect();
    }) : null;
    function disconnect() {
      observer.disconnect();
      removals?.disconnect();
    }
    observer.observe(svg);
    removals?.observe(svg.ownerDocument, {childList: true, subtree: true});
  }
  return svg;
}
