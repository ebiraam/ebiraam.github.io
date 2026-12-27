// Shared by every public page: theme switch, safe element helpers, blog text and covers.

const root = document.documentElement;
const systemDark = matchMedia("(prefers-color-scheme: dark)");
export const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : systemDark.matches);

function announceTheme() {
  document.dispatchEvent(new Event("themechange"));
}
systemDark.addEventListener("change", announceTheme);

const toggle = document.getElementById("theme");
toggle?.addEventListener("click", () => {
  const swap = () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* private browsing */ }
    announceTheme();
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || calm) return swap();
  const r = toggle.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add("switching");
  const change = document.startViewTransition(swap);
  change.ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
    { duration: 650, easing: "cubic-bezier(0.3, 0, 0.1, 1)", pseudoElement: "::view-transition-new(root)" },
  )).catch(() => {});
  change.finished.finally(() => root.classList.remove("switching"));
});

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child) => child !== undefined && child !== ""));
  return node;
}

export function webLink(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

export async function getJSON(path) {
  const response = await fetch(new URL(path, import.meta.url), { cache: "no-cache" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

export const postAddress = (post) => new URL(`blog/post.html?p=${encodeURIComponent(post.slug)}`, import.meta.url).href;

export function niceDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export const readingTime = (post) => `${Math.max(1, Math.round(post.body.split(/\s+/).length / 200))} min read`;

// **bold**, *italic* and [links](https://…) inside a line of text.
function inline(text) {
  const parts = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(last, match.index));
    if (match[1]) parts.push(el("strong", "", match[1]));
    else if (match[2]) parts.push(el("em", "", match[2]));
    else {
      const href = webLink(match[4]);
      const link = el(href ? "a" : "span", "", match[3]);
      if (href) link.href = href;
      parts.push(link);
    }
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

export function article(text) {
  return text.replace(/\r/g, "").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block) => {
    if (block.startsWith("## ")) return el("h2", "", ...inline(block.slice(3)));
    const lines = block.split("\n");
    if (lines.every((line) => line.startsWith("- "))) return el("ul", "", ...lines.map((line) => el("li", "", ...inline(line.slice(2)))));
    if (lines.every((line) => /^\d+\. /.test(line))) return el("ol", "", ...lines.map((line) => el("li", "", ...inline(line.replace(/^\d+\. /, "")))));
    if (block.startsWith("> ")) return el("blockquote", "", ...inline(lines.map((line) => line.replace(/^> ?/, "")).join(" ")));
    return el("p", "", ...inline(lines.join(" ")));
  });
}

// Every article gets its own cover: a field of dots shaped by waves, seeded by the article's name.
export function cover(slug) {
  const canvas = el("canvas", "cover");
  canvas.setAttribute("aria-hidden", "true");
  let seed = 7;
  for (const letter of slug) seed = (seed * 31 + letter.charCodeAt(0)) >>> 0;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const sources = Array.from({ length: 3 }, () => ({ x: random() * 1.6, y: random(), f: 9 + random() * 13, p: random() * 6 }));
  const [back, main, spot] = [
    ["#1f5bff", "#ffffff", "#ffb08f"],
    ["#f2643a", "#fff3ec", "#17212e"],
    ["#b9dcff", "#1446d8", "#f2643a"],
    ["#24406e", "#a9ccff", "#ff8a5c"],
  ][Math.floor(seed / 4) % 4];
  const paint = () => {
    canvas.width = 960;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, 960, 600);
    for (let y = 15; y < 600; y += 30) {
      for (let x = 15; x < 960; x += 30) {
        const height = sources.reduce((sum, s) => sum + Math.sin(Math.hypot(x / 600 - s.x, y / 600 - s.y) * s.f + s.p), 0) / 3;
        const r = 1.5 + 13 * Math.max(0, height * 0.5 + 0.5) ** 1.8;
        ctx.fillStyle = height > 0.72 ? spot : main;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.fill();
      }
    }
  };
  paint();
  return canvas;
}

export function postCard(post, heading = "h2") {
  const link = el("a", "", post.title);
  link.href = postAddress(post);
  return el("article", "post-card",
    cover(post.slug),
    el("div", "",
      el(heading, "", link),
      el("p", "", post.summary),
      el("p", "quiet", [niceDate(post.date), readingTime(post)].filter(Boolean).join(", "))));
}
