import { el, getJSON, isDark, localized, postCard, say, webLink } from "./site.js?v=8";
import { startScene } from "./particles.js?v=8";

const stage = document.getElementById("stage");
startScene({
  canvas: stage.querySelector("canvas"),
  image: stage.querySelector("img"),
  panels: [...document.querySelectorAll(".panel")],
  isDark,
}).then(() => stage.classList.add("live")).catch((error) => console.info("Showing the photo instead:", error.message));

function projectCard(original) {
  const project = localized(original);
  const link = webLink(project.link);
  const card = el("article", "project");
  if (project.image) {
    const image = el("img");
    image.src = new URL(project.image, import.meta.url).href;
    image.alt = say(`Screenshot of ${project.title}`, `Kuvakaappaus: ${project.title}`);
    image.loading = "lazy";
    const shot = el(link ? "a" : "div", "shot", image);
    if (link) shot.href = link;
    card.append(shot);
  }
  const text = el("div", "project-text", el("h3", "", project.title));
  const description = el("p", "", project.description);
  description.lang = project.lang;
  const more = el("div", "", project.description ? description : "");
  const details = [project.tech, project.year].filter(Boolean).join(", ");
  if (details) more.append(el("p", "quiet", details));
  if (link) {
    const visit = el("a", "", link.startsWith("https://github.com/")
      ? say(`See ${project.title} on GitHub`, `Katso ${project.title} GitHubissa`)
      : say(`Visit ${project.title}`, `Avaa ${project.title}`));
    visit.href = link;
    more.append(el("p", "", visit));
  }
  text.append(more);
  card.append(text);
  return card;
}

async function fill(id, path, make, limit = Infinity) {
  const list = document.getElementById(id);
  try {
    const items = await getJSON(path);
    if (items.length) list.replaceChildren(...items.slice(0, limit).map(make));
    else list.closest("section").hidden = true;
  } catch {
    list.replaceChildren(el("p", "", say("This part couldn’t be loaded. Please refresh the page to try again.", "Tätä osaa ei voitu ladata. Yritä uudelleen päivittämällä sivu.")));
  }
}

fill("project-list", "projects.json", projectCard);
fill("post-list", "blog/posts.json", (post) => postCard(post, "h3"), 3);
