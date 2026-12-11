// The homepage card: paints a storm over the sunset picture, the way the weather page changes scenes.
import * as R from "./lib/radar.js";
import { Scene } from "./lib/scene.js";
import { Painter } from "./lib/painter.js";
import { PaintCanvas } from "./lib/canvas.js";

const SWEEP = 6, W = 1600, H = 773;

// `img` is the finished sunset. Returns { play, stop }.
export async function preview(vis, img) {
  await img.decode();
  const el = document.createElement("canvas");
  el.className = "wx-paint";
  const canvas = new PaintCanvas(el), scene = new Scene(W / H);
  canvas.resize(W, H, 1);
  scene.set({ el: 24, az: 255, cloud: 0.62, fog: 0, tempF: 74, wind: 18, windDir: 260, month: 4, drift: 3, radar: R.polar(R.squall(36)) });
  img.after(el);
  let frame = 0;

  function start() {
    const gl = canvas.gl, painter = new Painter(scene, (Math.random() * 1e9) | 0), spots = painter.sweep();
    canvas.clear();
    gl.clearBufferfv(gl.COLOR, 1, [0.45, 0, 0, 1]); // the picture already has its canvas weave, so don't add it twice
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, canvas.tex[0]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
    canvas.easing = false;
    canvas.ease(1); canvas.show();
    el.classList.add("on");
    let i = 0, t = 0, last = 0, settle = 2.5;
    const tick = (now) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016, q = [];
      last = now; t += dt;
      const p = Math.min(1, t / SWEEP), goal = Math.min(i + 420, Math.floor(spots.length * (p * 0.55 + p * p * (3 - 2 * p) * 0.45)));
      if (i < spots.length) {
        while (i < goal) painter.place(q, spots[i++]);
        if (i >= spots.length) q.push(...painter.accents(), ...painter.weather(1));
      } else settle -= dt;
      canvas.strokes(q);
      canvas.ease(1 - Math.exp(-dt / 0.4));
      canvas.show();
      frame = settle > 0 ? requestAnimationFrame(tick) : 0;
    };
    frame = requestAnimationFrame(tick);
  }
  return {
    play() { cancelAnimationFrame(frame); start(); },
    stop() { cancelAnimationFrame(frame); el.classList.remove("on"); },
  };
}
