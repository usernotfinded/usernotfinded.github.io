const calm = matchMedia("(prefers-reduced-motion: reduce)");
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// The word example. The splits are illustrations, independent of the measured results.
(() => {
  const pictures = $$(".images img");
  const next = $(".switch");
  const example = $("#example");
  const rows = $$(".pieces", example);
  let index = 0;

  next.addEventListener("click", () => {
    pictures[index].classList.remove("current");
    index = (index + 1) % pictures.length;
    const picture = pictures[index];
    picture.classList.add("current");

    const parts = picture.dataset.parts.split(" ");
    const split = Number(picture.dataset.join);
    const grouped = [parts.slice(0, split).join(""), parts.slice(split).join("")];
    $(".sr-only", example).textContent = "Example for the word " + parts.join("") + ".";
    [parts, grouped].forEach((words, row) => {
      words.forEach((word, i) => { rows[row].children[i].textContent = word; });
    });
  });
  next.hidden = false;
})();

// Every chart draws one square per unit, so a count can be checked by eye.
const square = (x, y) => `M${x + .8} ${y + .8}h8.4v8.4h-8.4z`;
const draw = total => {
  let path = "";
  for (let i = 0; i < total; i++) path += square(i % 10 * 10, 90 - Math.floor(i / 10) * 10);
  return path;
};

// Count from one value to another. The last frame is always the exact target.
function count(from, to, step, time = 480) {
  if (calm.matches || from === to) return step(to);
  const start = performance.now();
  const token = step.token = {};
  requestAnimationFrame(function tick(now) {
    if (step.token !== token) return;
    const t = Math.min(1, Math.max(0, (now - start) / time));
    step(t === 1 ? to : from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(tick);
  });
}

const number = cell => parseFloat(cell.firstChild.textContent.replaceAll(",", ""));

// VYPR. Token counts come from the compact version and speed from the fast one, each in its own chart.
// Both read the tables on this page and round only what they display.
const vypr = (() => {
  const board = $("#results");
  const charts = Object.fromEntries(["pieces", "speed"].map(name => {
    const figure = $("#" + name, board);
    const columns = $$(".columns li", figure).map(item => {
      const path = $("path", item);
      const step = value => { step.now = value; path.setAttribute("d", draw(Math.round(value))); };
      step.now = path.getAttribute("d").split("M").length - 1;
      return { item, step, value: $("strong", item) };
    });
    return [name, { figure, columns, headline: $("figcaption strong", figure), live: $$(".live", figure) }];
  }));

  const data = {};
  for (const row of $$("#compact-counts tbody tr")) {
    data[row.cells[0].textContent] = { reference: number(row.cells[2]), compact: number(row.cells[3]), rival: 0 };
  }
  // VYPR Small sets the speed. Each size had its own controls, so the rival is the fastest of both tables.
  for (const size of ["small", "large"]) {
    for (const row of $$(`#speed-${size} tbody tr`)) {
      const entry = data[row.cells[0].textContent] || data.All;
      if (size === "small") entry.fast = number(row.cells[1]);
      entry.rival = Math.max(entry.rival, number(row.cells[2]));
    }
  }

  let group = "All";
  const where = () => ({ All: "", Code: " on code", JSON: " on JSON", Markdown: " on Markdown" }[group] ?? ` on ${group} text`);
  const fill = (chart, values, unit) => chart.columns.forEach((column, i) => {
    const squares = Math.round(values[i] / unit);
    column.item.style.setProperty("--rows", Math.ceil(squares / 10));
    column.value.textContent = Math.round(values[i]).toLocaleString("en-US");
    count(column.step.now, squares, column.step);
  });
  const show = {
    pieces() {
      const { reference, compact } = data[group];
      fill(charts.pieces, [100, 100 * compact / reference], 1);
      charts.pieces.headline.textContent = (100 * (1 - compact / reference)).toFixed(2) + "%";
      charts.pieces.live[0].textContent = (reference / compact).toFixed(2) + " million" + where();
    },
    speed() {
      const { rival, fast } = data[group];
      const pages = Math.round(fast / 2) * 1000; // 2,000 bytes a page
      fill(charts.speed, [rival, fast], 10);
      charts.speed.headline.textContent = (fast / rival).toFixed(2) + "×";
      charts.speed.live[0].textContent = fast.toFixed(2) + " MB/s" + where();
      charts.speed.live[1].textContent = pages.toLocaleString("en-US");
    },
  };

  $$(".groups input", board).forEach(input => {
    input.disabled = false;
    input.addEventListener("change", () => { group = input.value; show.pieces(); show.speed(); });
  });
  return {
    figures: Object.values(charts).map(chart => chart.figure),
    replay(figure) { charts[figure.id].columns.forEach(column => { column.step.now = 0; }); show[figure.id](); },
  };
})();

// Motion. Nothing below is needed to read the page. The opening runs in CSS alone,
// and only parts still below the screen wait to appear, so nothing flashes on a slow connection.
if ("IntersectionObserver" in window && !calm.matches) {
  const below = element => element.getBoundingClientRect().top > innerHeight;
  const watch = (elements, share, enter) => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        enter(entry.target);
      }
    }, { threshold: share });
    elements.filter(below).forEach(element => observer.observe(element));
  };
  const finished = element => Promise.allSettled(element.getAnimations().map(animation => animation.finished));

  // Names go from dots to solid.
  const develop = element => {
    element.classList.add("developing");
    finished(element).then(() => element.classList.remove("developing"));
  };
  $$(".hero .wordmark").forEach(develop);
  watch($$("main .wordmark:not(.dots), .mail .wordmark"), .15, develop);
  watch(vypr.figures, .35, vypr.replay);

  const parts = $$(".plate, .intro div > *, #pitch, .groups, .stand h3, .stand p, .stand li, #soon > *, #updates > h2, #updates li, .contact-head > *").filter(below);
  watch(parts, 0, element => element.classList.add("in"));
  parts.forEach(element => {
    element.classList.add("rise");
    element.style.setProperty("--delay", Math.min(4, [...element.parentElement.children].indexOf(element)) * 70 + "ms");
  });

  // The butterfly opens its wings on arrival, and again when pointed at.
  const butterfly = $(".butterfly");
  const rest = () => finished($(".wing", butterfly)).then(() => butterfly.classList.add("still"));
  rest();
  $(".hero-art").addEventListener("pointerenter", () => {
    if (!butterfly.classList.contains("still")) return;
    butterfly.classList.remove("still");
    rest();
  });
}

// When the page last changed, from its public history.
(() => {
  const slot = $("#updated");
  const show = value => {
    const date = new Date(value);
    if (isNaN(date)) return;
    const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZoneName: "longOffset" }).replace("GMT", "UTC");
    slot.title = Intl.DateTimeFormat().resolvedOptions().timeZone;
    slot.textContent = "Updated " + day + ", " + time;
  };
  fetch("https://api.github.com/repos/usernotfinded/usernotfinded.github.io/commits?path=index.html&per_page=1", {
    headers: { Accept: "application/vnd.github+json" },
  }).then(response => {
    if (!response.ok) throw new Error("status");
    return response.json();
  }).then(commits => show(commits[0].commit.committer.date))
    .catch(() => { if (document.lastModified) show(document.lastModified); });
})();
