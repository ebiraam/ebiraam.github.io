// Shared by every public page: theme switch, safe element helpers, blog text and covers.

const root = document.documentElement;

// The site is in English, with a Finnish copy under fi/.
export const finnish = root.lang === "fi";
export const say = (english, suomi) => (finnish ? suomi : english);
export const localized = (item) => (finnish && item.fi ? { ...item, ...item.fi, lang: "fi" } : { ...item, lang: "en" });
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

export const postAddress = (post) => new URL(`${finnish ? "fi/" : ""}blog/post.html?p=${encodeURIComponent(post.slug)}`, import.meta.url).href;

export function niceDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(say("en-GB", "fi-FI"), { day: "numeric", month: "long", year: "numeric" });
}

export const readingTime = (post) => `${Math.max(1, Math.round(post.body.split(/\s+/).length / 200))} ${say("min read", "min lukuaika")}`;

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

// The article's picture. Articles without one are shown as text only.
export function cover(post) {
  if (!post.image) return undefined;
  const image = el("img", "cover");
  image.src = new URL(post.image, import.meta.url).href;
  image.alt = "";
  image.width = 960;
  image.height = 600;
  return image;
}

export function postCard(original, heading = "h2") {
  const post = localized(original);
  const link = el("a", "", post.title);
  link.href = postAddress(post);
  const card = el("article", "post-card",
    cover(post),
    el("div", "",
      el(heading, "", link),
      el("p", "", post.summary),
      el("p", "quiet", [niceDate(post.date), readingTime(post)].filter(Boolean).join(", "))));
  card.querySelectorAll(`${heading}, p:not(.quiet)`).forEach((text) => (text.lang = post.lang));
  return card;
}
