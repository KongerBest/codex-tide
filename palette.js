/* Local wallpaper sampling. No screenshots, uploads, or network requests. */
(() => {
  if (window.CGLVideoPalette?.version === "2.0.0") return;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rgbToHsl = (rgb) => {
    const [r, g, b] = rgb.map((x) => x / 255),
      hi = Math.max(r, g, b),
      lo = Math.min(r, g, b),
      d = hi - lo,
      l = (hi + lo) / 2;
    if (!d) return [210, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h =
      ((hi === r ? (g - b) / d + (g < b ? 6 : 0) : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) %
      360;
    return [h, s, l];
  };
  const hslToRgb = ([h, s, l]) => {
    const c = (1 - Math.abs(2 * l - 1)) * s,
      x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
      m = l - c / 2;
    const channels =
      h < 60
        ? [c, x, 0]
        : h < 120
          ? [x, c, 0]
          : h < 180
            ? [0, c, x]
            : h < 240
              ? [0, x, c]
              : h < 300
                ? [x, 0, c]
                : [c, 0, x];
    return channels.map((v) => Math.round((v + m) * 255));
  };
  const hex = (rgb) =>
    "#" +
    rgb
      .map((x) => Math.round(x).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  const vars = [
    "--tide-ink",
    "--tide-panel",
    "--tide-bubble",
    "--tide-bright",
    "--tide-button",
    "--tide-seed",
    "--tide-accent",
    "--tide-alt",
  ];
  window.CGLVideoPalette = class {
    static version = "2.0.0";
    constructor(video, fallback, onChange, onLight) {
      this.onLight = onLight;
      this.video = video;
      this.fallback = new Image();
      this.root = document.documentElement;
      this.onChange = onChange;
      this.canvas = document.createElement("canvas");
      this.canvas.width = 48;
      this.canvas.height = 27;
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      this.refresh = () => this.sample(true);
      this.fallback.onload = this.refresh;
      this.fallback.src = fallback;
      video.addEventListener("loadeddata", this.refresh);
      document.addEventListener("visibilitychange", this.refresh);
      this.timer = setInterval(() => this.sample(false), 2200);
    }
    configure(mode, color, adaptive) {
      this.adaptive = adaptive;
      this.mode = mode === "manual" ? "manual" : "auto";
      if (this.mode === "manual") {
        this.paint(
          color
            .slice(1)
            .match(/../g)
            .map((x) => parseInt(x, 16)),
        );
        if (this.adaptive) this.sample(true);
      } else if (!this.sample(true)) this.paint(this.average || [89, 164, 202]);
    }
    sample(force) {
      if (
        (this.mode !== "auto" && !this.adaptive) ||
        !this.ctx ||
        (!force && (document.hidden || this.video.parentElement?.hidden))
      )
        return false;
      const wall = this.video.parentElement?.querySelector("img:not([hidden])");
      const src = wall?.naturalWidth
        ? wall
        : this.video.readyState >= 2 && this.video.style.display !== "none"
          ? this.video
          : this.fallback;
      const width = src.naturalWidth || src.videoWidth,
        height = src.naturalHeight || src.videoHeight;
      if (!width || !height) return false;
      const ratio = innerWidth / Math.max(1, innerHeight);
      const sw = Math.min(width, height * ratio),
        sh = Math.min(height, width / ratio);
      try {
        this.ctx.drawImage(src, (width - sw) / 2, (height - sh) / 2, sw, sh, 0, 0, 48, 27);
        const data = this.ctx.getImageData(0, 0, 48, 27).data,
          bins = new Map();
        if (this.adaptive) {
          const grid = new Float32Array(48 * 27);
          for (let i = 0; i < data.length; i += 4)
            grid[i / 4] = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255;
          this.onLight?.(grid);
        }
        if (this.mode !== "auto") return true;
        for (let i = 0; i < data.length; i += 4) {
          const rgb = [data[i], data[i + 1], data[i + 2]],
            [h, s, l] = rgbToHsl(rgb);
          if (data[i + 3] < 128 || l < 0.035 || l > 0.97) continue;
          const weight = (0.09 + s) * (0.4 + Math.min(l, 1 - l));
          const key = s < 0.09 ? -1 : Math.floor(((h + 15) % 360) / 30);
          const bin = bins.get(key) || { score: 0, sum: [0, 0, 0] };
          bin.score += weight;
          rgb.forEach((x, k) => (bin.sum[k] += x * weight));
          bins.set(key, bin);
        }
        const best = [...bins.values()].sort((a, b) => b.score - a.score)[0];
        if (!best) return false;
        const rgb = best.sum.map((x) => x / best.score);
        if (force || !this.average || src !== this.lastSource) this.average = rgb;
        else this.average = this.average.map((x, k) => 0.72 * x + 0.28 * rgb[k]);
        this.lastSource = src;
        this.paint(this.average);
        return true;
      } catch {
        return false;
      }
    }
    paint(rgb) {
      const [h, s, l] = rgbToHsl(rgb);
      const sat = s < 0.08 ? 0 : clamp(s, 0.2, 0.8);
      const tone = (f, level) => hslToRgb([h, sat * f, level]).join(",");
      const values = [
        tone(0.7, 0.113),
        tone(0.76, 0.14),
        tone(0.93, 0.25),
        tone(0.86, 0.79),
        tone(0.93, 0.27),
        rgb.map(Math.round).join(","),
        hex(rgb),
        tone(0.7, 0.22),
      ];
      if (this.last === values[6]) return;
      this.last = values[6];
      vars.forEach((name, i) => this.root.style.setProperty(name, values[i]));
      this.onChange(this.last);
    }
    reset() {
      this.average = null;
      this.sample(true);
    }
    dispose() {
      clearInterval(this.timer);
      document.removeEventListener("visibilitychange", this.refresh);
      this.video.removeEventListener("loadeddata", this.refresh);
      this.fallback.onload = null;
      vars.forEach((k) => this.root.style.removeProperty(k));
    }
  };
})();
