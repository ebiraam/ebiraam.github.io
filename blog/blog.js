import { article, cover, el, getJSON, niceDate, postCard, readingTime } from "../site.js?v=6";

const list = document.getElementById("posts");
const page = document.getElementById("post");

function notFound(message) {
  const back = el("a", "", "See all articles");
  back.href = "./";
  page.replaceChildren(el("h1", "", message), el("p", "", back));
}

try {
  const posts = await getJSON("blog/posts.json");
  if (list) {
    list.replaceChildren(...(posts.length ? posts.map((post) => postCard(post)) : [el("p", "", "The first article is on its way.")]));
  } else {
    const slug = new URLSearchParams(location.search).get("p");
    const at = posts.findIndex((post) => post.slug === slug);
    const post = posts[at];
    if (!post) {
      document.title = "Article not found, Ibrahim Mosavi";
      notFound("This article doesn’t exist");
    } else {
      document.title = `${post.title} | Ibrahim Mosavi`;
      document.querySelector('meta[name="description"]').content = post.summary;
      page.replaceChildren(...[
        el("h1", "", post.title),
        el("p", "quiet", [niceDate(post.date), readingTime(post)].filter(Boolean).join(", ")),
        cover(post),
        el("div", "body", ...article(post.body)),
      ].filter(Boolean));
      const others = [...posts.slice(at + 1), ...posts.slice(0, at)].slice(0, 2);
      if (others.length) {
        document.getElementById("next-posts").replaceChildren(...others.map((other) => postCard(other, "h3")));
        document.getElementById("next").hidden = false;
      }
    }
  }
} catch {
  if (list) list.replaceChildren(el("p", "", "The articles couldn’t be loaded. Please refresh the page to try again."));
  else notFound("The article couldn’t be loaded");
}
