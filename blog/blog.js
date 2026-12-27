import { article, cover, el, getJSON, localized, niceDate, postCard, readingTime, say } from "../site.js?v=7";

const list = document.getElementById("posts");
const page = document.getElementById("post");

function notFound(message) {
  const back = el("a", "", say("See all articles", "Katso kaikki artikkelit"));
  back.href = "./";
  page.replaceChildren(el("h1", "", message), el("p", "", back));
}

try {
  const posts = await getJSON("blog/posts.json");
  if (list) {
    list.replaceChildren(...(posts.length ? posts.map((post) => postCard(post)) : [el("p", "", say("The first article is on its way.", "Ensimmäinen artikkeli on tulossa."))]));
  } else {
    const slug = new URLSearchParams(location.search).get("p");
    const at = posts.findIndex((post) => post.slug === slug);
    const post = posts[at] && localized(posts[at]);
    document.querySelector(".lang").search = location.search;
    if (!post) {
      document.title = say("Article not found, Ibrahim Mosavi", "Artikkelia ei löytynyt, Ibrahim Mosavi");
      notFound(say("This article doesn’t exist", "Tätä artikkelia ei ole"));
    } else {
      document.title = `${post.title} | Ibrahim Mosavi`;
      document.querySelector('meta[name="description"]').content = post.summary;
      page.replaceChildren(...[
        el("h1", "", post.title),
        el("p", "quiet", [niceDate(post.date), readingTime(post)].filter(Boolean).join(", ")),
        cover(post),
        el("div", "body", ...article(post.body)),
      ].filter(Boolean));
      page.querySelectorAll("h1, .body").forEach((text) => (text.lang = post.lang));
      const others = [...posts.slice(at + 1), ...posts.slice(0, at)].slice(0, 2);
      if (others.length) {
        document.getElementById("next-posts").replaceChildren(...others.map((other) => postCard(other, "h3")));
        document.getElementById("next").hidden = false;
      }
    }
  }
} catch {
  if (list) list.replaceChildren(el("p", "", say("The articles couldn’t be loaded. Please refresh the page to try again.", "Artikkeleita ei voitu ladata. Yritä uudelleen päivittämällä sivu.")));
  else notFound(say("The article couldn’t be loaded", "Artikkelia ei voitu ladata"));
}
