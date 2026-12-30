/* Local video-frame sampling. No screenshots, uploads, or network requests. */
(() => {
  if (window.CGLVideoPalette?.version === "1.0.0") return;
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
  const css = (rgb) => `rgb(${rgb.join(",")})`;
  const variables = [
    "--cgl-menu-bg",
    "--cgl-menu-raised",
    "--cgl-menu-hover",
    "--cgl-menu-border",
    "--cgl-menu-text",
    "--cgl-menu-muted",
    "--cgl-menu-accent",
  ];
  window.CGLVideoPalette = class {
    static version = "1.0.0";
    constructor(video, key) {
      this.video = video;
      this.key = key;
      this.root = document.documentElement;
      this.current = null;
      this.savedAt = 0;
      this.disposed = false;
      this.old = new Map(variables.map((k) => [k, this.root.style.getPropertyValue(k)]));
      this.canvas = document.createElement("canvas");
      this.canvas.width = 48;
      this.canvas.height = 27;
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      this.apply([32, 62, 80]);
      try {
        const cached = JSON.parse(localStorage.getItem(key) || "null");
        if (
          Array.isArray(cached) &&
          cached.length === 3 &&
          cached.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)
        ) {
          this.current = cached;
          this.apply(cached);
        }
      } catch {}
      this.frameReady = () => this.sample(true);
      this.visible = () => {
        if (!document.hidden) this.sample();
      };
      for (const type of ["loadeddata", "seeked", "playing"])
        video.addEventListener(type, this.frameReady);
      document.addEventListener("visibilitychange", this.visible);
      this.timer = setInterval(() => {
        if (!document.hidden && !video.paused) this.sample();
      }, 6000);
    }
    sample(immediate = false) {
      if (this.disposed || !this.ctx || this.video.readyState < 2 || !this.video.videoWidth)
        return false;
      const v = this.video;
      // Use the same centred cover crop as the visible wallpaper.
      const viewRatio = innerWidth / Math.max(1, innerHeight);
      let sw = v.videoWidth,
        sh = v.videoHeight;
      if (sw / sh > viewRatio) sw = sh * viewRatio;
      else sh = sw / viewRatio;
      try {
        this.ctx.drawImage(
          v,
          (v.videoWidth - sw) / 2,
          (v.videoHeight - sh) / 2,
          sw,
          sh,
          0,
          0,
          this.canvas.width,
          this.canvas.height,
        );
        const data = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
        const bins = new Map();
        for (let i = 0; i < data.length; i += 4) {
          const rgb = [data[i], data[i + 1], data[i + 2]],
            hsl = rgbToHsl(rgb);
          if (hsl[2] < 0.045 || hsl[2] > 0.94) continue;
          const weight = 0.15 + hsl[1] * 0.85,
            bin = hsl[1] < 0.08 ? "neutral" : Math.floor(hsl[0] / 30);
          const entry = bins.get(bin) || { weight: 0, sum: [0, 0, 0] };
          entry.weight += weight;
          rgb.forEach((n, k) => (entry.sum[k] += n * weight));
          bins.set(bin, entry);
        }
        const winner = [...bins.values()].sort((a, b) => b.weight - a.weight)[0];
        if (!winner) return false; // Black frames retain the last valid palette.
        const next = winner.sum.map((n) => n / winner.weight);
        this.current =
          !this.current || immediate ? next : this.current.map((n, k) => n * 0.84 + next[k] * 0.16);
        this.apply(this.current);
        if (immediate || Date.now() - this.savedAt > 30000) {
          try {
            localStorage.setItem(this.key, JSON.stringify(this.current.map(Math.round)));
            this.savedAt = Date.now();
          } catch {}
        }
        return true;
      } catch {
        return false;
      }
    }
    apply(rgb) {
      const [h, s] = rgbToHsl(rgb),
        sat = clamp(s * 0.55, 0.1, 0.34);
      const palette = {
        "--cgl-menu-bg": css(hslToRgb([h, sat, 0.155])),
        "--cgl-menu-raised": css(hslToRgb([h, sat, 0.2])),
        "--cgl-menu-hover": css(hslToRgb([h, sat, 0.255])),
        "--cgl-menu-border": css(hslToRgb([h, sat * 0.8, 0.36])),
        "--cgl-menu-text": "rgb(245,249,252)",
        "--cgl-menu-muted": css(hslToRgb([h, 0.16, 0.78])),
        "--cgl-menu-accent": css(hslToRgb([h, clamp(s, 0.3, 0.65), 0.79])),
      };
      for (const [name, value] of Object.entries(palette)) this.root.style.setProperty(name, value);
      this.palette = palette;
    }
    reset() {
      this.current = null;
      this.apply([32, 62, 80]);
      try {
        localStorage.removeItem(this.key);
      } catch {}
    }
    dispose() {
      this.disposed = true;
      clearInterval(this.timer);
      for (const type of ["loadeddata", "seeked", "playing"])
        this.video.removeEventListener(type, this.frameReady);
      document.removeEventListener("visibilitychange", this.visible);
      for (const [key, value] of this.old) {
        if (value) this.root.style.setProperty(key, value);
        else this.root.style.removeProperty(key);
      }
    }
  };
})();
