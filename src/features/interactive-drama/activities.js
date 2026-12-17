import { interactionPlugins } from "./interaction-plugins.js";
export function activities() {
  return {
    fishing: ["蓄力钓鱼", "按住鱼钩，进度环转满一圈自动完成，提前松开重新蓄力"],
    rhythm: ["节奏烹饪", "指针经过绿色区域时点击，连续命中"],
    anywhere: ["任意点击", "点击画面任意位置继续"],
    trace: ["轨迹修正", "从起点沿虚线拖至终点，偏离后重试"],
    points: ["顺序点亮", "按数字顺序点击所有光点"],
    dodge: ["连续躲闪", "根据提示连续选择安全方向"],
    quiz: ["选择题", "选择正确答案"],
    auto: ["自动触发", "倒计时结束后自动继续"],
    photo: ["定格拍照", "截取当前画面，确认或重拍"],
    puzzle: ["拼图修复", "依次点击两块交换位置，复原画面"],
    inspect: ["3D 道具查看", "拖动方块，查看四个侧面"],
    scene: ["立体寻物", "旋转场景，找到带星标的物品"],
    chase: ["追逐弹窗", "抓住不断移动的弹窗"],

    map: ["手绘路线", "按顺序画线连接地图上的地标"],
    ...Object.fromEntries([...interactionPlugins].map(([id,p])=>[id,[p.name,p.help]])),
  };
}

export function bindActivity(button, c, video, fail) {
  const kind = c.gesture;
  const [name, help] = activities()[kind];
  const count = c.clickCount || 3;
  const period = c.periodMs || 2000;
  const caption = button.querySelector(".gesture-caption");
  let panel,
    timer,
    passed = false,
    closed = false;
  function element(parent, tag, text, css = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    if (tag === "button") el.type = "button";
    parent.append(el);
    return el;
  }
  function close() {
    clearInterval(timer);
    panel?.remove();
    panel = null;
    closed = true;
  }
  function success() {
    if (closed || !button.isConnected || button.disabled) return;
    close();
    passed = true;
    button.click();
    passed = false;
  }
  function retry(message) {
    close();
    if (c.failTarget && fail) fail(c.failTarget);
    else caption.textContent = message + " · 重试";
  }
  function start() {
    if (panel || button.disabled || !button.parentElement) return;
    closed = false;
    const parent = button.parentElement;
    panel = element(
      parent,
      "div",
      "",
      "position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:6px;background:#071324de;color:white;pointer-events:auto;font:13px/1.3 system-ui;overflow:auto;box-sizing:border-box",
    );
    panel.className = "drama-activity";
    const header = element(panel, "strong", c.label || name);
    const status = element(panel, "div", help);
    status.setAttribute("aria-live", "polite");
    const area = element(
      panel,
      "div",
      "",
      "position:relative;width:min(94%,440px);height:62%;min-height:68px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:center;touch-action:none;user-select:none",
    );
    function action(text, fn, host = area) {
      const el = element(
        host,
        "button",
        text,
        "padding:6px 10px;border:1px solid #ffffff63;background:#2259b8;color:white;border-radius:9px;cursor:pointer;font:inherit;max-width:100%;overflow-wrap:anywhere",
      );
      el.onclick = fn;
      return el;
    }
    const cancel = action("×", close, panel);
    cancel.style.cssText +=
      ";position:absolute;right:4px;top:4px;padding:2px 7px";
    cancel.setAttribute("aria-label", "关闭互动");
    const began = performance.now();
    let tick = () => {},
      hits = 0;
    function hit() {
      hits++;
      if (hits >= count) success();
      else status.textContent = help + " · " + hits + "/" + count;
    }
    function frame() {
      if (!button.isConnected || !panel?.isConnected) return close();
      const elapsed = performance.now() - began;
      if (c.timeLimit && kind !== "auto") {
        const left = Math.ceil(c.timeLimit - elapsed / 1000);
        if (left <= 0) return retry("超时");
        header.textContent = (c.label || name) + " · " + left + " 秒";
      }
      tick(elapsed);
    }
    const plugin = interactionPlugins.get(kind);
    if (plugin) {
      plugin.mount({kind, c, name, help, status, area, element, action, success, retry});
    } else if (kind === "auto") {
      panel.style.background = "transparent";
      area.remove();
      cancel.remove();
      panel.style.pointerEvents = "none";
      header.style.background = status.style.background = "#081328cc";
      tick = (ms) => {
        status.textContent = Math.ceil((period - ms) / 1000) + " 秒后继续";
        if (ms >= period) success();
      };
    } else if (kind === "anywhere") {
      panel.style.background = "transparent";
      cancel.remove();
      area.remove();
      header.remove();
      status.style.background = "#081328cc";
      panel.onclick = success;
    } else if (kind === "quiz") {
      status.textContent = c.prompt || "哪种颜色由红色和黄色混合而成？";
      (c.answers || "橙色|蓝色|紫色").split("|").forEach((answer, i) => {
        action(answer, () =>
          i === (c.correctIndex || 0) ? success() : retry("回答错误"),
        );
      });
    } else if (kind === "rhythm") {
      const track = element(
        area,
        "div",
        "",
        "position:relative;width:90%;height:16px;border-radius:8px;background:linear-gradient(90deg,#41516a 60%,#16bd79 60% 85%,#41516a 85%)",
      );
      const needle = element(
        track,
        "div",
        "",
        "position:absolute;top:-4px;height:24px;width:4px;background:white",
      );
      let last = -1;
      function phase() {
        return (performance.now() - began) / period;
      }
      tick = () => {
        needle.style.left = (phase() % 1) * 100 + "%";
      };
      function judge() {
        const value = phase(),
          cycle = Math.floor(value);
        if (value % 1 < 0.6 || value % 1 > 0.85 || cycle === last)
          return retry("错过时机");
        if (cycle !== last + 1) hits = 0;
        last = cycle;
        hit();
      }
      action("翻面", judge);
    } else if (kind === "chase" || kind === "points") {
      const chase = kind === "chase";
      const move = (el, x, y) =>
        Object.assign(el.style, {
          position: "absolute",
          left: x + "%",
          top: y + "%",
          transform: "translate(-50%,-50%)",
        });
      if (chase) {
        const btn = action("抓住我", () => {
          hit();
          relocate();
        });
        function relocate() {
          move(btn, 18 + Math.random() * 64, 20 + Math.random() * 60);
        }
        let step = -1;
        tick = (ms) => {
          if (Math.floor(ms / period) !== step) {
            step = Math.floor(ms / period);
            relocate();
          }
        };
      } else {
        const places = Array.from({ length: 10 }, (_, i) => i);
        for (let i = 0; i < count; i++) {
          const slot = places.splice(
            Math.floor(Math.random() * places.length),
            1,
          )[0];
          const btn = action(String(i + 1), () => {
            if (hits !== i) return retry("顺序错误");
            btn.remove();
            hit();
          });
          move(btn, 10 + (slot % 5) * 20, slot < 5 ? 25 : 75);
        }
      }
    } else if (kind === "dodge") {
      let side, deadline;
      function next() {
        side = Math.random() < 0.5 ? "左" : "右";
        status.textContent = "向" + side + "躲闪 · " + hits + "/" + count;
        deadline = performance.now() + period;
      }
      for (const dir of ["左", "右"])
        action(dir, () => {
          if (dir !== side || performance.now() > deadline)
            return retry("躲闪失败");
          hit();
          if (!closed) next();
        });
      next();
      tick = () => {
        if (performance.now() > deadline) retry("躲闪超时");
      };
    } else if (kind === "map" || kind === "trace") {
      const map = kind === "map";
      const path = map
        ? [
            [8, 72],
            [25, 22],
            [52, 76],
            [71, 27],
            [92, 60],
          ]
        : [
            [8, 65],
            [35, 25],
            [65, 75],
            [92, 35],
          ];
      const canvas = element(
        area,
        "canvas",
        "",
        "width:100%;height:100%;border-radius:9px;background:#193348;touch-action:none",
      );
      canvas.width = 600;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      ctx.scale(6, 2.4);
      ctx.strokeStyle = "#91cfff";
      ctx.lineWidth = 1;
      if (!map) {
        ctx.setLineDash([2, 2]);
        for (const point of path) ctx.lineTo(...point);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = "white";
      ctx.font = "6px sans-serif";
      path.forEach(([x, y], i) => ctx.fillText(String(i + 1), x - 2, y - 8));
      ctx.fillStyle = "#21ca97";
      for (const [x, y] of path) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, 7);
        ctx.fill();
      }
      let index = 0;
      function draw(e) {
        const box = canvas.getBoundingClientRect();
        const x = ((e.clientX - box.left) * 100) / box.width,
          y = ((e.clientY - box.top) * 100) / box.height;
        const [u, v] = path[index];
        if (Math.hypot(x - u, y - v) < 10) index++;
        else if (!index) return;
        else if (!map) {
          const [a, b] = path[index - 1];
          const t = Math.max(
            0,
            Math.min(
              1,
              ((x - a) * (u - a) + (y - b) * (v - b)) /
                ((u - a) ** 2 + (v - b) ** 2),
            ),
          );
          if (Math.hypot(x - a - t * (u - a), y - b - t * (v - b)) > 12)
            return retry("偏离轨迹");
        }
        ctx.lineTo(x, y);
        ctx.stroke();
        if (index === path.length) success();
      }
      canvas.onpointerdown = (e) => {
        canvas.setPointerCapture(e.pointerId);
        ctx.beginPath();
        draw(e);
      };
      canvas.onpointermove = (e) => {
        if (canvas.hasPointerCapture(e.pointerId)) draw(e);
      };
      canvas.onpointerup = () => {
        if (index && !closed) retry("路线未完成");
      };
    } else if (kind === "photo" || kind === "puzzle") {
      const source =
        video?.videoWidth &&
        !video.classList.contains("hidden") &&
        video.style.display !== "none"
          ? video
          : video?.parentElement?.querySelector("img:not(.hidden)");
      function paint(canvas, i, n) {
        canvas.width = 480 / n;
        canvas.height = 270 / n;
        const ctx = canvas.getContext("2d");
        if (source?.videoWidth || source?.naturalWidth) {
          ctx.drawImage(
            source,
            -(i % n) * canvas.width,
            -Math.floor(i / n) * canvas.height,
            480,
            270,
          );
        } else {
          ctx.fillStyle = "#267393";
          ctx.fillRect(0, 0, 240, 135);
          ctx.font = "54px system-ui";
          ctx.fillStyle = "white";
          ctx.fillText(String(i + 1), 100, 85);
        }
      }
      if (kind === "photo") {
        if (!source?.videoWidth && !source?.naturalWidth) {
          status.textContent = "请绑定视频或图片后拍照";
        } else {
          const canvas = element(
            area,
            "canvas",
            "",
            "max-width:60%;max-height:95%",
          );
          paint(canvas, 0, 1);
          action("重拍", () => {
            close();
            if (c.videoMode === "pause" && video && !video.ended)
              void video.play().catch(() => {});
          });
          action("确认", success);
          try {
            const link = element(area, "a", "保存照片", "color:white");
            link.href = canvas.toDataURL("image/jpeg");
            link.download = "photo.jpg";
          } catch {
            area.querySelector("a")?.remove();
          }
        }
      } else {
        const grid = element(
          area,
          "div",
          "",
          "display:grid;grid-template-columns:repeat(2,1fr);height:96%;aspect-ratio:16/9;max-width:100%;gap:2px",
        );
        const order = [2, 0, 3, 1];
        let selected;
        const tiles = order.map((i, j) => {
          const tile = action(
            "",
            () => {
              if (selected == null) {
                selected = j;
                tile.style.outline = "3px solid gold";
                return;
              }
              tiles[selected].style.outline = "";
              [order[selected], order[j]] = [order[j], order[selected]];
              order.forEach((k, l) => tiles[l].replaceChildren(pieces[k]));
              selected = null;
              if (order.every((k, l) => k === l)) success();
            },
            grid,
          );
          tile.style.cssText =
            "padding:0;min-height:0;overflow:hidden;cursor:pointer";
          tile.setAttribute("aria-label", "拼块 " + (i + 1));
          return tile;
        });
        const pieces = Array.from({ length: 4 }, (_, i) => {
          const canvas = element(
            tiles[order.indexOf(i)],
            "canvas",
            "",
            "display:block;width:100%;height:100%;pointer-events:none",
          );
          paint(canvas, i, 2);
          return canvas;
        });
      }
    } else if (kind === "inspect" || kind === "scene") {
      const scene = kind === "scene";
      area.style.perspective = "450px";
      const cube = element(
        area,
        "div",
        "",
        "position:relative;width:62px;height:62px;transform-style:preserve-3d",
      );
      const visited = new Set();
      let angle = 0,
        start;
      const target = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < 6; i++) {
        const face = action(
          scene ? (i === target ? "★" : "◆") : String(i + 1),
          () => {
            if (scene && i === target && front() === i) success();
          },
          cube,
        );
        Object.assign(face.style, {
          position: "absolute",
          inset: "0",
          backfaceVisibility: "hidden",
          fontSize: "22px",
          backgroundColor: "hsl(" + i * 55 + " 55% 40%)",
          transform:
            (i < 4
              ? "rotateY(" + 90 * i + "deg)"
              : "rotateX(" + (i === 4 ? 90 : -90) + "deg)") +
            " translateZ(31px)",
        });
        if (
          c.buttonImage &&
          /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/i.test(c.buttonImage)
        ) {
          face.style.backgroundImage = "url(" + c.buttonImage + ")";
          face.style.backgroundSize = "cover";
        }
      }
      function front() {
        return ((Math.round(-angle / 90) % 4) + 4) % 4;
      }
      function turn(value) {
        angle = value;
        cube.style.transform = "rotateX(-14deg) rotateY(" + angle + "deg)";
        if (!scene) {
          visited.add(front());
          status.textContent = help + " · " + visited.size + "/4";
          if (visited.size === 4) success();
        }
      }
      area.onpointerdown = (e) => {
        start = [angle, e.clientX];
        e.target.setPointerCapture(e.pointerId);
      };
      area.onpointermove = (e) => {
        if (start) turn(start[0] + e.clientX - start[1]);
      };
      area.onpointerup = area.onpointercancel = () => {
        start = null;
      };
      area.prepend(action("↶", () => turn(angle - 90)));
      action("↷", () => turn(angle + 90));
      turn(0);
    }
    timer = setInterval(frame, 50);
    frame();
  }
  button.addEventListener(
    "click",
    (e) => {
      if (passed) return;
      e.stopImmediatePropagation();
      start();
    },
    true,
  );
  if (kind === "anywhere" || kind === "auto")
    queueMicrotask(() => {
      if (button.isConnected) start();
    });
}
