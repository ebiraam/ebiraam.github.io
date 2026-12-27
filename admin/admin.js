// Edits projects and blog posts, and uploads screenshots, through the GitHub API.
const API = "https://api.github.com/repos/ebiraam/ebiraam.github.io/contents/";
const BRANCH = "main";
const KINDS = {
  projects: { file: "projects.json", title: "My projects", add: "Add project", help: "The first project is shown largest. Changes appear on the website about a minute after you save." },
  posts: { file: "blog/posts.json", title: "My blog", add: "Write article", help: "The first three articles are also shown on the home page. Changes appear on the website about a minute after you save." },
};
const KEY = "portfolio-admin-token";

const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || "";
const store = { projects: { items: [], sha: "" }, posts: { items: [], sha: "" } };
let kind = "projects";
let editing = -1; // position of the item being edited, or -1 for a new one
let newImage = null;
const freshImages = {}; // screenshots uploaded in this visit, before the website has updated

function say(message, isError = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", isError);
}

function show(name) {
  for (const id of ["sign-in", "manage", "editor", "post-editor"]) $(id).hidden = id !== name;
  $("sign-out").hidden = name === "sign-in";
}

function toBase64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

function fromBase64(text) {
  return new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
}

async function github(path, options = {}) {
  let response;
  try {
    response = await fetch(API + path, {
      ...options,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch {
    throw new Error("Couldn’t reach GitHub. Check your internet connection and try again.");
  }
  if (response.ok) return response.json();
  const reasons = {
    401: "GitHub didn’t accept the token. It may be mistyped or expired.",
    403: "This token can’t change the website. Give it “Read and write” access to Contents.",
    404: "This token can’t see the website’s repository. Give it access to ebiraam.github.io.",
    409: "This was changed somewhere else. Reload this page and try again.",
    422: "GitHub couldn’t save this. Reload the page and try again.",
  };
  const error = new Error(reasons[response.status] || `GitHub had a problem (${response.status}). Try again in a moment.`);
  error.status = response.status;
  throw error;
}

function put(path, content, message, sha) {
  return github(path, { method: "PUT", body: JSON.stringify({ message, content, branch: BRANCH, ...(sha && { sha }) }) });
}

async function load() {
  await Promise.all(Object.entries(KINDS).map(async ([name, { file }]) => {
    const found = await github(`${file}?ref=${BRANCH}`);
    store[name] = { items: JSON.parse(fromBase64(found.content)), sha: found.sha };
  }));
}

async function saveList(next, message) {
  const text = JSON.stringify(next, null, 2) + "\n";
  const result = await put(KINDS[kind].file, toBase64(new TextEncoder().encode(text)), message, store[kind].sha);
  store[kind] = { items: next, sha: result.content.sha };
}

// Run one task at a time, with the buttons off, and report any problem.
async function run(message, task) {
  const buttons = [...document.querySelectorAll("button")];
  const before = buttons.map((button) => button.disabled);
  buttons.forEach((button) => (button.disabled = true));
  say(message);
  try {
    await task();
    return true;
  } catch (error) {
    if (error.status === 401) signOut();
    say(error.message, true);
    return false;
  } finally {
    buttons.forEach((button, i) => (button.disabled = before[i]));
  }
}

function signOut() {
  token = "";
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
  $("token").value = "";
  show("sign-in");
}

function button(label, name, action, disabled = false) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "plain";
  node.textContent = label;
  node.setAttribute("aria-label", `${label}: ${name}`);
  node.disabled = disabled;
  node.addEventListener("click", action);
  return node;
}

function draw() {
  const { items } = store[kind];
  $("list-title").textContent = KINDS[kind].title;
  $("list-help").textContent = KINDS[kind].help;
  $("add").textContent = KINDS[kind].add;
  document.querySelectorAll("[data-kind]").forEach((tab) => tab.setAttribute("aria-pressed", tab.dataset.kind === kind));
  $("items").replaceChildren(...items.map((project, i) => {
    const row = document.createElement("li");
    const picture = document.createElement(project.image ? "img" : "div");
    if (project.image) {
      picture.src = freshImages[project.image] || `../${project.image}`;
      picture.alt = "";
    } else {
      picture.className = "none";
    }
    const text = document.createElement("div");
    const name = document.createElement("h2");
    name.textContent = project.title;
    const tools = document.createElement("div");
    tools.className = "tools";
    tools.append(
      button("Edit", project.title, () => edit(i)),
      button("Move up", project.title, () => move(i, i - 1), i === 0),
      button("Move down", project.title, () => move(i, i + 1), i === items.length - 1),
      button("Remove", project.title, () => remove(i)),
    );
    text.append(name, tools);
    row.append(picture, text);
    return row;
  }));
  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = "Nothing here yet. Add your first one.";
    $("items").append(empty);
  }
}

async function move(from, to) {
  const next = [...store[kind].items];
  next.splice(to, 0, ...next.splice(from, 1));
  if (await run("Saving…", () => saveList(next, `Reorder ${kind}`))) say("New order saved.");
  draw();
}

async function remove(i) {
  const { title } = store[kind].items[i];
  if (!confirm(`Remove “${title}” from your website?`)) return;
  const next = store[kind].items.filter((_, n) => n !== i);
  if (await run("Removing…", () => saveList(next, `Remove: ${title}`))) say(`Removed “${title}”.`);
  draw();
}

function edit(i) {
  editing = i;
  newImage = null;
  if (kind === "posts") return editPost(i);
  const project = store.projects.items[i] || {};
  $("editor-title").textContent = i < 0 ? "Add project" : "Edit project";
  for (const field of ["title", "description", "tech", "year", "link"]) $(field).value = project[field] || "";
  $("description-fi").value = project.fi?.description || "";
  if (i < 0) $("year").value = new Date().getFullYear();
  $("image").value = "";
  $("preview").hidden = !project.image;
  if (project.image) $("preview").src = freshImages[project.image] || `../${project.image}`;
  say("");
  show("editor");
  $("title").focus();
}

function editPost(i) {
  const post = store.posts.items[i] || {};
  $("post-editor-title").textContent = i < 0 ? "Write article" : "Edit article";
  $("post-title").value = post.title || "";
  $("post-summary").value = post.summary || "";
  $("post-body").value = post.body || "";
  $("post-date").value = post.date || new Date().toLocaleDateString("sv-SE");
  for (const field of ["title", "summary", "body"]) $(`post-fi-${field}`).value = post.fi?.[field] || "";
  $("post-image").value = "";
  $("post-preview").hidden = !post.image;
  if (post.image) $("post-preview").src = freshImages[post.image] || `../${post.image}`;
  say("");
  show("post-editor");
  $("post-title").focus();
}

const slugify = (text, fallback) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || fallback;

// Shrink large pictures so the website stays fast.
async function shrink(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / picture.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const paint = canvas.getContext("2d");
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
}

for (const [input, preview] of [["image", "preview"], ["post-image", "post-preview"]]) $(input).addEventListener("change", async () => {
  const file = $(input).files[0];
  if (!file) return;
  try {
    newImage = await shrink(file);
    $(preview).src = URL.createObjectURL(newImage);
    $(preview).hidden = false;
    say("");
  } catch {
    newImage = null;
    $(input).value = "";
    say("That file couldn’t be opened as an image. Choose a PNG, JPEG or WebP.", true);
  }
});

$("project-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const link = $("link").value.trim();
  if (link && !/^https?:\/\//i.test(link)) return say("The link must start with https://", true);
  const project = { ...(store.projects.items[editing] || {}) };
  for (const field of ["title", "description", "tech", "year"]) project[field] = $(field).value.trim();
  project.link = link;
  const finnish = $("description-fi").value.trim();
  if (finnish) project.fi = { ...project.fi, description: finnish };
  else delete project.fi;
  if (!project.title || !project.description) return say("Add a project name and a description.", true);

  const saved = await run("Saving…", async () => {
    if (newImage) {
      const name = slugify(project.title, "project");
      const path = `images/projects/${name}-${Date.now()}.jpg`;
      await put(path, toBase64(new Uint8Array(await newImage.arrayBuffer())), `Add screenshot: ${project.title}`);
      freshImages[path] = $("preview").src;
      project.image = path;
      newImage = null;
      if (editing >= 0) store.projects.items[editing].image = path;
    }
    const next = [...store.projects.items];
    if (editing < 0) next.push(project);
    else next[editing] = project;
    await saveList(next, `${editing < 0 ? "Add" : "Update"} project: ${project.title}`);
  });
  if (!saved) return;
  draw();
  show("manage");
  say(`Saved “${project.title}”. It will be on your website in about a minute.`);
});

$("post-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const items = store.posts.items;
  const post = { slug: "", ...(items[editing] || {}) };
  for (const field of ["title", "summary", "date", "body"]) post[field] = $(`post-${field}`).value.trim();
  if (!post.title || !post.summary || !post.body) return say("Add a title, a summary and the article text.", true);
  const finnish = Object.fromEntries(["title", "summary", "body"].map((field) => [field, $(`post-fi-${field}`).value.trim()]));
  const filled = Object.values(finnish).filter(Boolean).length;
  if (filled && filled < 3) {
    $("post-fi-title").closest("details").open = true;
    return say("The Finnish version needs a title, a summary and the article text. Fill in all three or leave them all empty.", true);
  }
  if (filled) post.fi = finnish;
  else delete post.fi;
  if (!post.slug) {
    const base = slugify(post.title, "article");
    post.slug = base;
    for (let n = 2; items.some((other) => other.slug === post.slug); n++) post.slug = `${base}-${n}`;
  }
  const saved = await run("Saving…", async () => {
    if (newImage) {
      const path = `images/blog/${post.slug}-${Date.now()}.jpg`;
      await put(path, toBase64(new Uint8Array(await newImage.arrayBuffer())), `Add picture: ${post.title}`);
      freshImages[path] = $("post-preview").src;
      post.image = path;
      newImage = null;
      if (editing >= 0) items[editing].image = path;
    }
    const next = editing < 0 ? [post, ...items] : items.map((other, n) => (n === editing ? post : other));
    await saveList(next, `${editing < 0 ? "Add" : "Update"} article: ${post.title}`);
  });
  if (!saved) return;
  draw();
  show("manage");
  say(`Saved “${post.title}”. It will be on your website in about a minute.`);
});

document.querySelectorAll("[data-kind]").forEach((tab) => tab.addEventListener("click", () => {
  kind = tab.dataset.kind;
  say("");
  draw();
}));
$("post-cancel").addEventListener("click", () => {
  say("");
  show("manage");
});
$("add").addEventListener("click", () => edit(-1));
$("cancel").addEventListener("click", () => {
  say("");
  show("manage");
});
$("sign-out").addEventListener("click", () => {
  signOut();
  say("You’re signed out.");
});

async function open() {
  if (await run("Signing in…", load)) {
    say("");
    draw();
    show("manage");
    return true;
  }
  return false;
}

$("token-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  token = $("token").value.trim();
  if (await open()) {
    ($("remember").checked ? localStorage : sessionStorage).setItem(KEY, token);
    $("token").value = "";
  }
});

show("sign-in");
if (token) open();
