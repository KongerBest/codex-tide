import fs from "node:fs/promises";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile),
  opts = { windowsHide: true, timeout: 6000, maxBuffer: 2000000 };
const we = process.env.TIDE_WE_DIR || "",
  root = we && path.resolve(we, "../../workshop/content/431960"),
  exe = path.join(we, "wallpaper64.exe"),
  ff = process.env.TIDE_FFMPEG || "";
const windowName = "TideWE-9336";
const json = async (p) => JSON.parse((await fs.readFile(p, "utf8")).replace(/^\uFEFF/, ""));
let items = [],
  stamp = "",
  latest = "",
  lastCheck = 0,
  session,
  proc,
  owned = false,
  muteRequested = false,
  playing = "",
  frameLimit = 60,
  until = 0,
  start = 0,
  reason = "",
  lastFrame = 0;
const delay = (n) => new Promise((r) => setTimeout(r, n));
async function scan() {
  const ids = (await fs.readdir(root).catch(() => [])).filter((id) => /^\d+$/.test(id)).sort();
  const found = [];
  for (const id of ids)
    try {
      const dir = path.join(root, id),
        p = await json(path.join(dir, "project.json")),
        type = p.type?.toLowerCase();
      const file =
        type === "scene"
          ? "scene.pkg"
          : type === "video" && /\.(mp4|webm)$/i.test(p.file)
            ? path.basename(p.file)
            : /^\d+$/.test(p.dependency)
              ? "project.json"
              : null;
      if (!file) continue;
      const src = path.join(dir, file);
      await fs.access(src);
      const preview = path.join(dir, path.basename(p.preview || "preview.jpg"));
      if (!/\.(png|jpe?g|gif|webp)$/i.test(preview)) continue;
      const v = (await fs.stat(src)).mtimeMs + ":" + (await fs.stat(preview)).mtimeMs;
      let thumb = items.find((i) => i.id === id && i.v === v)?.preview;
      if (!thumb)
        try {
          const { stdout } = await run(
            ff,
            [
              "-v",
              "error",
              "-protocol_whitelist",
              "file,pipe",
              "-i",
              preview,
              "-frames:v",
              "1",
              "-vf",
              "scale=360:-2",
              "-f",
              "image2pipe",
              "-c:v",
              "mjpeg",
              "-q:v",
              "5",
              "pipe:1",
            ],
            { ...opts, encoding: "buffer" },
          );
          thumb = "data:image/jpeg;base64," + stdout.toString("base64");
        } catch {
          thumb = "";
        }
      found.push({
        id,
        title: (p.dependency ? "预设 · " : "") + String(p.title || id).slice(0, 100),
        type,
        src,
        preview: thumb,
        v,
      });
    } catch {}
  items = found;
  stamp = found.map((i) => i.id + i.v).join(",");
}
async function current() {
  try {
    const config = await json(we + "/config.json"),
      user =
        config[process.env.USERNAME] || Object.values(config).find((c) => c?.general?.wallpaperconfig);
    const file = user.general.wallpaperconfig.selectedwallpapers.Monitor0.file;
    latest = file.replaceAll("\\", "/").match(/\/431960\/(\d+)\//)?.[1] || "";
  } catch {}
  return latest;
}
async function control(args) {
  await run(exe, ["-control", ...args], opts);
}
export async function stopWall() {
  const p = proc;
  proc = null;
  playing = "";
  if (p) p.kill();
  if (owned) {
    owned = false;
    await control(["closeWallpaper", "-location", windowName]).catch(() => {});
  }
}
async function launch(item, rate, muteAll) {
  frameLimit = rate;
  let input;
  if (item.type === "video")
    input = [
      "-re",
      "-stream_loop",
      "-1",
      "-protocol_whitelist",
      "file,pipe",
      "-i",
      item.src,
      "-vf",
      `select='isnan(prev_selected_t)+gte(t-prev_selected_t,${1 / rate - 0.001})',scale=1280:-2:flags=fast_bilinear`,
    ];
  else {
    const { stdout } = await run("tasklist.exe", ["/FI", "IMAGENAME eq wallpaper64.exe", "/NH"], opts);
    if (!/wallpaper64\.exe/i.test(stdout)) throw Error("请启动 Wallpaper Engine");
    // Wallpaper Engine scenes render audio outside the FFmpeg capture.
    // Its mute command is global. Only send it with explicit opt-in.
    if (muteAll) await control(["mute"]);
    owned = true;
    const reposition = run(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-File", path.join(import.meta.dirname, "TideWindow.ps1")],
      opts,
    ).then(
      () => true,
      () => false,
    );
    await delay(480);
    await control([
      "openWallpaper",
      "-file",
      item.src,
      "-playInWindow",
      windowName,
      "-width",
      "1280",
      "-height",
      "720",
      "-x",
      "-3900",
      "-y",
      "50",
      "-activate",
      "0",
      "-borderless",
      "1",
    ]);
    if (muteAll) await control(["mute"]);
    if (!(await reposition)) throw Error("Window unavailable");
    await delay(500);
    input = [
      "-filter_complex",
      "gfxcapture=window_title=^" +
        windowName +
        "$:window_exe=wallpaper64:capture_cursor=0:max_framerate=" +
        rate +
        ",hwdownload,format=bgra,setpts=N/(" +
        rate +
        "*TB)",
    ];
  }
  const p = spawn(
    ff,
    [
      "-nostdin",
      "-v",
      "error",
      ...input,
      "-an",
      "-c:v",
      "mjpeg",
      "-q:v",
      "5",
      "-threads",
      "4",
      "-fps_mode",
      "passthrough",
      "-enc_time_base",
      "1:1000",
      "-f",
      "image2pipe",
      "pipe:1",
    ],
    { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  proc = p;
  playing = item.id;
  start = Date.now();
  lastFrame = 0;
  let buf = Buffer.alloc(0),
    busy = 0;
  p.stderr.on("data", (b) => console.error("Wallpaper:", String(b).slice(0, 240)));
  p.on("error", () => {
    if (proc === p) reason = "无法启动本地解码器";
  });
  p.stdout.on("data", (b) => {
    if (proc !== p) return;
    buf = Buffer.concat([buf, b]);
    if (buf.length > 6000000) buf = Buffer.alloc(0);
    let end;
    while ((end = buf.indexOf(Buffer.from([255, 217]))) !== -1) {
      const frame = buf.subarray(0, end + 2);
      buf = buf.subarray(end + 2);
      if (busy >= 2 || !session?.object || frame[0] !== 255 || frame[1] !== 216) continue;
      busy++;
      session.cdp
        .call("Runtime.callFunctionOn", {
          objectId: session.object,
          functionDeclaration: "function(id,data){this.frame(id,data)}",
          arguments: [{ value: item.id }, { value: frame.toString("base64") }],
          returnByValue: true,
        })
        .then((r) => {
          if (proc === p && !r.exceptionDetails) lastFrame = Date.now();
        })
        .catch(() => {})
        .finally(() => {
          busy--;
        });
    }
  });
}
async function send(s, key, ...args) {
  const r = await s.cdp.call("Runtime.callFunctionOn", {
    objectId: s.object,
    functionDeclaration: "function(...args){this." + key + "(...args)}",
    arguments: args.map((value) => ({ value })),
    returnByValue: true,
  });
  if (r.exceptionDetails) throw Error("Wallpaper panel unavailable");
}
export async function wallpaper(s, q) {
  session = s;
  if (!s.object || !q.library) {
    if (s.object) await s.cdp.call("Runtime.releaseObject", { objectId: s.object }).catch(() => {});
    const obj = await s.cdp.call("Runtime.evaluate", { expression: "window.__cglLiquidGlass.wall" });
    s.object = obj.result.objectId;
    s.catalog = null;
  }
  if (!we || !ff) {
    await send(
      s,
      "select",
      q.id,
      "未启用动态壁纸",
      "",
      "请先运行 Wallpaper Engine 并安装 FFmpeg，再重启主题",
    );
    return;
  }
  const now = Date.now();
  if (now - lastCheck > 20000) {
    lastCheck = now;
    await scan();
  }
  if (s.catalog !== stamp) {
    await send(
      s,
      "library",
      items.map(({ id, title, preview }) => ({ id, title, preview })),
    );
    s.catalog = stamp;
  }
  const id = q.mode === "follow" ? await current() : q.id;
  const item = items.find((i) => i.id === id);
  const muteAll = q.muteAll === true && item?.type !== "video";
  if (owned && muteAll && !muteRequested) {
    try {
      await control(["mute"]);
    } catch {
      await stopWall();
    }
  }
  muteRequested = muteAll;
  const rate = q.fps === 30 ? 30 : 60;
  if (q.mode === "off" || q.paused || !q.visible || !item || playing !== id || rate !== frameLimit) {
    if (proc || owned) await stopWall();
    if (q.mode === "off" || q.paused) return;
    if (!item) {
      await send(s, "select", id || "missing", "未匹配主屏壁纸", "", "请在手动选择中挑选");
      return;
    }
    if (!q.visible) {
      if (q.active !== id) await send(s, "select", id, item.title, item.preview, "窗口可见后播放");
      return;
    }
  }
  if (proc && (proc.exitCode !== null || proc.signalCode || Date.now() - (lastFrame || start) > 10500)) {
    await stopWall();
    s.failed = id;
    until = Date.now() + 25000;
    reason = "暂用预览，稍后重试";
    await send(s, "select", id, item.title, item.preview, reason);
    return;
  }
  if (!proc) {
    if (Date.now() < until && s.failed === id) {
      if (q.active !== id) await send(s, "select", id, item.title, item.preview, reason);
      return;
    }
    await send(s, "select", id, item.title, item.preview, "正在载入");
    try {
      reason = "";
      await launch(item, rate, muteAll);
      s.failed = null;
    } catch (e) {
      await stopWall();
      reason = e.message === "请启动 Wallpaper Engine" ? e.message : "暂用预览，稍后重试";
      until = Date.now() + 25000;
      console.error("Wallpaper:", e.message.slice(0, 180));
    }
    if (!proc) {
      s.failed = id;
      await send(s, "select", id, item.title, item.preview, reason);
    }
  } else if (q.active !== id) await send(s, "select", id, item.title, item.preview, "正在载入");
}
