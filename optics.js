/* Optical approximation, independently implemented for this skin.
 * Reading: kube.io/blog/liquid-glass-css-svg/ and rukkiecodes/liquid-glass.
 * SDF bevel -> surface slope -> Snell ray -> RGB displacement map.
 * This is a single-interface lens approximation, not Apple's native renderer.
 */
(() => {
  if (window.CGLGlassOptics?.version === "2.5.0") return;
  const NS = "http://www.w3.org/2000/svg";
  let serial = 0;
  const svgNode = (tag, attrs = {}) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  window.CGLGlassOptics = class {
    static version = "2.5.0";
    constructor() {
      this.svg = svgNode("svg", { width: 0, height: 0, "aria-hidden": "true" });
      this.svg.style.cssText = "position:fixed;left:-9999px;pointer-events:none";
      this.defs = svgNode("defs");
      this.svg.append(this.defs);
      document.body.append(this.svg);
      this.items = new Map();
      this.shadowRoots = new Map();
      this.strength = 26;
      this.frost = 0;
      this.active = true;
      this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.resize = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const s = this.items.get(entry.target);
          if (s) this.schedule(s);
        }
      });
    }
    attach(el) {
      if (this.items.has(el)) return;
      const s = { el, id: "cgl-lens-" + ++serial, frame: 0, stamp: "", filter: null, ruleStyle: null };
      el.dataset.cglLens = s.id;
      el.classList.add("cgl-lens");
      this.items.set(el, s);
      this.resize.observe(el);
      s.move = (e) => {
        if (!this.active || this.reduced) return;
        s.x = e.clientX;
        s.y = e.clientY;
        if (s.glint) return;
        s.glint = requestAnimationFrame(() => {
          s.glint = 0;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return;
          el.style.setProperty("--lens-x", (((s.x - r.left) / r.width) * 100).toFixed(1) + "%");
          el.style.setProperty("--lens-y", (((s.y - r.top) / r.height) * 100).toFixed(1) + "%");
          el.style.setProperty(
            "--lens-angle",
            (110 + ((s.x - r.left) / r.width) * 110).toFixed(1) + "deg",
          );
        });
      };
      s.leave = () => {
        cancelAnimationFrame(s.glint);
        s.glint = 0;
        el.style.removeProperty("--lens-x");
        el.style.removeProperty("--lens-y");
        el.style.removeProperty("--lens-angle");
      };
      el.addEventListener("pointermove", s.move, { passive: true });
      el.addEventListener("pointerleave", s.leave);
      this.schedule(s);
    }
    schedule(s) {
      cancelAnimationFrame(s.frame);
      // Background-window rAF may be suspended. Still build a usable filter
      // when a native route replaces its composer while the window is hidden.
      if (document.hidden) this.render(s);
      else s.frame = requestAnimationFrame(() => this.render(s));
    }
    set({ strength = this.strength, frost = this.frost, active = this.active } = {}) {
      if (strength === this.strength && frost === this.frost && active === this.active) return;
      this.strength = strength;
      this.frost = frost;
      this.active = active;
      for (const s of this.items.values()) {
        s.stamp = "";
        this.schedule(s);
      }
    }
    prune() {
      for (const el of this.items.keys()) if (!el.isConnected) this.detach(el);
    }
    render(s) {
      if (!s.el.isConnected) {
        this.detach(s.el);
        return;
      }
      if (!this.active) {
        if (s.ruleStyle) s.ruleStyle.textContent = "";
        return;
      }
      const rect = s.el.getBoundingClientRect();
      const w = Math.round(rect.width),
        h = Math.round(rect.height);
      if (w < 4 || h < 4) return;
      const radius = Math.min(
        parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 28,
        w / 2,
        h / 2,
      );
      const frost = this.frost;
      const stamp = [w, h, radius, this.strength, frost].join(":");
      if (stamp === s.stamp) return;
      s.stamp = stamp;
      // Cap raster work. Maps are regenerated on resize, never per video frame.
      const density = Math.min(1, 1200 / Math.max(w, h));
      const mw = Math.max(4, Math.round(w * density)),
        mh = Math.max(4, Math.round(h * density));
      const canvas = document.createElement("canvas");
      canvas.width = mw;
      canvas.height = mh;
      const ctx = canvas.getContext("2d");
      const image = ctx.createImageData(mw, mh);
      // Stay outside the rounded rectangle's medial-axis singularities.
      const bezel = Math.max(1, Math.min(radius * 0.94, w * 0.24, h * 0.38));
      const thickness = this.strength,
        eta = 1 / 1.48;
      const steps = 512,
        profile = new Float64Array(steps + 1);
      let steepest = 0,
        peak = 0;
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          u = 0.12 + 0.88 * t;
        const curve = Math.sqrt(1 - (1 - u) ** 2);
        const slope = (((1 - u) / curve) * thickness) / bezel;
        const nz = 1 / Math.hypot(slope, 1),
          nx = slope * nz;
        const bend = eta * nz - Math.sqrt(1 - eta * eta * (1 - nz * nz));
        const travel = (thickness * 0.75 + thickness * curve) / Math.max(0.01, eta - bend * nz);
        // Quintic taper has zero first AND second derivatives at the flat core.
        const z = Math.max(0, Math.min(1, (t - 0.2) / 0.8));
        const fade = 1 - z * z * z * (10 - 15 * z + 6 * z * z);
        profile[j] = -bend * nx * travel * fade;
        if (j) steepest = Math.max(steepest, (Math.abs(profile[j] - profile[j - 1]) * steps) / bezel);
      }
      // A positive sampling Jacobian prevents the fold-over that looked like
      // an inner rectangular cut. The control still increases displacement.
      const slopeLimit = 0.28 + 0.42 * Math.min(1, thickness / 45);
      const gain = Math.min(1, slopeLimit / Math.max(0.001, steepest));
      for (let j = 0; j <= steps; j++) {
        profile[j] *= gain;
        peak = Math.max(peak, profile[j]);
      }
      const maxOffset = Math.max(1, peak + 1);
      const distance = (x, y) => {
        const qx = Math.abs(x - w / 2) - (w / 2 - radius),
          qy = Math.abs(y - h / 2) - (h / 2 - radius);
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
      };
      for (let y = 0; y < mh; y++)
        for (let x = 0; x < mw; x++) {
          const px = ((x + 0.5) / mw) * w,
            py = ((y + 0.5) / mh) * h,
            d = -distance(px, py),
            i = (y * mw + x) * 4;
          let dx = 0,
            dy = 0;
          if (d >= 0 && d < bezel) {
            const index = (d / bezel) * steps,
              lo = Math.min(steps - 1, Math.floor(index));
            const offset = profile[lo] + (profile[lo + 1] - profile[lo]) * (index - lo);
            const qx = Math.abs(px - w / 2) - (w / 2 - radius),
              qy = Math.abs(py - h / 2) - (h / 2 - radius);
            let nx = 0,
              ny = 0;
            if (qx > 0 && qy > 0) {
              const length = Math.hypot(qx, qy);
              nx = (qx / length) * Math.sign(px - w / 2);
              ny = (qy / length) * Math.sign(py - h / 2);
            } else if (qx > qy) nx = Math.sign(px - w / 2);
            else ny = Math.sign(py - h / 2);
            dx = -nx * offset;
            dy = -ny * offset;
          }
          image.data[i] = Math.round(128 + (dx / maxOffset) * 127);
          image.data[i + 1] = Math.round(128 + (dy / maxOffset) * 127);
          image.data[i + 2] = 128;
          image.data[i + 3] = 255;
        }
      ctx.putImageData(image, 0, 0);
      if (!s.filter) {
        s.filter = svgNode("filter", {
          id: s.id,
          x: 0,
          y: 0,
          width: "100%",
          height: "100%",
          "color-interpolation-filters": "sRGB",
        });
        const root = s.el.getRootNode();
        let defs = this.defs;
        if (root !== document) {
          if (!this.shadowRoots.has(root)) {
            const svg = svgNode("svg", { width: 0, height: 0, "aria-hidden": "true" });
            svg.style.cssText = "position:fixed;left:-9999px";
            const d = svgNode("defs");
            svg.append(d);
            root.append(svg);
            this.shadowRoots.set(root, { svg, defs: d });
          }
          defs = this.shadowRoots.get(root).defs;
        }
        defs.append(s.filter);
      }
      const center = svgNode("feComponentTransfer", { in: "smooth-lens", result: "lens" });
      center.append(
        svgNode("feFuncR", { type: "linear", slope: 1, intercept: 0.5 - 128 / 255 }),
        svgNode("feFuncG", { type: "linear", slope: 1, intercept: 0.5 - 128 / 255 }),
      );
      s.filter.replaceChildren(
        svgNode("feImage", {
          href: canvas.toDataURL(),
          x: 0,
          y: 0,
          width: w,
          height: h,
          preserveAspectRatio: "none",
          result: "raw-lens",
        }),
        svgNode("feGaussianBlur", {
          in: "raw-lens",
          stdDeviation: 0.7,
          edgeMode: "duplicate",
          result: "smooth-lens",
        }),
        center,
        svgNode("feGaussianBlur", { in: "SourceGraphic", stdDeviation: frost, result: "soft" }),
        svgNode("feDisplacementMap", {
          in: "soft",
          in2: "lens",
          scale: (maxOffset * 255) / 127,
          xChannelSelector: "R",
          yChannelSelector: "G",
          result: "bent",
        }),
        svgNode("feColorMatrix", { in: "bent", type: "saturate", values: 1 }),
      );
      // Native React owns the element's style/class props and rewrites them
      // during streaming. A separate rule + unowned data attribute survives.
      if (!s.ruleStyle) {
        s.ruleStyle = document.createElement("style");
        const root = s.el.getRootNode();
        (root === document ? document.head : root).append(s.ruleStyle);
      }
      s.ruleStyle.textContent = `[data-cgl-lens="${s.id}"]{backdrop-filter:url(#${s.id})!important}`;
      s.el.dataset.cglOptics = "refraction";
      s.metrics = { bezel, peakOffset: peak, maxProfileSlope: steepest * gain, neutralCore: true };
    }
    detach(el) {
      const s = this.items.get(el);
      if (!s) return;
      this.resize.unobserve(el);
      cancelAnimationFrame(s.frame);
      s.filter?.remove();
      s.ruleStyle?.remove();
      delete el.dataset.cglLens;
      el.classList.remove("cgl-lens");
      delete el.dataset.cglOptics;
      el.removeEventListener("pointermove", s.move);
      el.removeEventListener("pointerleave", s.leave);
      s.leave();
      this.items.delete(el);
    }
    dispose() {
      this.resize.disconnect();
      for (const el of this.items.keys()) this.detach(el);
      this.svg.remove();
      for (const { svg } of this.shadowRoots.values()) svg.remove();
    }
  };
})();
