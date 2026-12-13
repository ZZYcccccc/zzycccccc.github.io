(function startHomepage() {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const root = document.documentElement;
  const main = $("main");
  const menu = $("#menu-toggle");
  const languageButton = $("#lang-toggle");
  const themeButton = $("#theme-toggle");
  const copyrightNotice = $("#copyright-notice");
  const links = [...document.querySelectorAll("#navigation a")];
  const preview = window.__homepagePreview;
  const settings = profile.settings || {};
  const hiddenPages = new Set(settings.hidden || []);
  hiddenPages.delete("home");

  function preference(key, value) {
    // A draft preview must not change or inherit the visitor's preferences.
    if (preview) return;
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch {
      // Browsers may block storage when opening a local file.
    }
  }

  let language = (preview?.language || preference("homepage.language") || settings.language) === "zh" ? "zh" : "en";
  let theme = (preview?.theme || preference("homepage.theme") || settings.theme) === "dark" ? "dark" : "light";
  const t = (en, zh) => language === "zh" ? zh : en;
  const escape = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const hasText = text => typeof text === "string" && Boolean(text.trim());
  const hasContent = value => Array.isArray(value) ? value.some(hasText) : hasText(value);
  function translated(field, locale = language) {
    const alternative = locale === "en" ? "zh" : "en";
    if (hasContent(field?.[locale])) return field[locale];
    return hasContent(field?.[alternative]) ? field[alternative] : "";
  }
  const textList = value => [].concat(value).filter(hasText);
  const local = value => escape(translated(value));
  const displayName = () => translated(profile.name) || t("Academic Homepage", "学术主页");

  // Allow web links and project files. Draft uploads are local object URLs.
  function fileLink(value) {
    if (!hasText(value)) return "";
    const path = value.trim();
    try {
      const url = new URL(path, document.baseURI);
      if (url.protocol === "blob:") {
        return preview && url.origin === new URL(document.baseURI).origin ? path : "";
      }
      if (["http:", "https:"].includes(url.protocol)) return path;
      if (url.protocol === "file:" && location.protocol === "file:" &&
          !/^file:/i.test(path) && url.href.startsWith(new URL(".", document.baseURI).href)) return path;
    } catch {
      // The URL may still be incomplete in the live preview.
    }
    return "";
  }

  function nameHtml() {
    const name = displayName();
    if (language === "zh") return `<strong>${escape(name)}</strong>`;
    const [first, ...rest] = name.trim().split(/\s+/);
    return `<strong>${escape(first)}</strong>${rest.length ? " " + escape(rest.join(" ")) : ""}`;
  }

  function socialProfiles() {
    const icons = [];
    for (const [key, url] of Object.entries(socialLinks)) {
      if (!Object.hasOwn(socialIcons, key) || !url?.trim()) continue;
      let target;
      try {
        target = new URL(url);
      } catch {
        continue;
      }
      if (!["https:", "http:"].includes(target.protocol)) continue;
      const { name, color, path } = socialIcons[key];
      icons.push(`<a href="${escape(target.href)}" target="_blank" rel="noopener noreferrer"
          aria-label="${name}" style="--brand: ${color}">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>
        </a>`);
    }
    if (!icons.length) return "";
    return `<div class="social-links" role="group" aria-label="${t("Academic and professional profiles", "学术与职业主页")}">
      ${icons.join("")}
    </div>`;
  }

  function historyPeriod(entry) {
    const start = String(entry.start ?? "").trim();
    const end = String(entry.end ?? "").trim();
    if (!start && !end) return "";
    const until = !end || /^(?:至今|present)$/i.test(end) ? t("Present", "至今") : end;
    return [start, until].filter(Boolean).join("–");
  }

  function historyEntry(entry) {
    const institution = `<strong>${local(entry.institution)}</strong>`;
    const period = historyPeriod(entry);
    const dates = period ? `<span class="period">${escape(period)}</span>` : "";
    if (entry.position) {
      return `<li>${institution}<span class="qualification">${local(entry.position)}</span>${dates}</li>`;
    }

    const place = local(entry.location).trim();
    const minor = local(entry.minor).trim();
    return `<li class="education-entry">
      ${institution}
      ${place || dates ? `<span class="education-meta">
        ${place ? `<span class="education-location">${place}</span>` : ""}
        ${dates}
      </span>` : ""}
      <span class="qualification">${local(entry.degree)}${minor
        ? `<span class="education-minor">${t("Minor in ", "辅修")}${minor}</span>`
        : ""}</span>
    </li>`;
  }

  function historySection(label, entries) {
    if (!entries.length) return "";
    return `<section class="history">
      <h2>${label}</h2>
      <ul>${entries.map(historyEntry).join("")}</ul>
    </section>`;
  }

  function home() {
    const { name, company, position, avatar, email, office, bio, interests } = profile;
    const alternate = t(name?.zh, name?.en);
    const secondaryName = hasText(alternate) && alternate !== displayName()
      ? ` <span lang="${t("zh-CN", "en")}">${escape(alternate)}</span>` : "";
    const paragraphs = textList(translated(bio));
    const hasContacts = hasText(email) || [company, position, office].some(value => translated(value));
    return `
      <article class="profile">
        <header class="intro">
          <h1>${nameHtml()}${secondaryName}</h1>
          ${hasContacts ? `<div class="contacts">
            ${translated(company) ? `<span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21h20M5 21V3h10v18m0-12h5v12M9 7h2m-2 4h2m-2 4h2m-1 6v-2"/></svg>
              ${local(company)}
            </span>` : ""}
            ${translated(position) ? `<span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 12q10 4 20 0M12 13v3"/></svg>
              ${local(position)}
            </span>` : ""}
            ${hasText(email) ? `<a href="mailto:${escape(email.trim())}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/></svg>
              ${escape(email)}
            </a>` : ""}
            ${translated(office) ? `<span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/></svg>
              ${local(office)}
            </span>` : ""}
          </div>` : ""}
        </header>
        <img class="avatar" src="${escape(fileLink(avatar) || "assets/avatar.svg")}" width="500" height="600" alt="${local(name)}">
        ${paragraphs.length || translated(interests) ? `<div class="bio">
          ${paragraphs.map(p => `<p>${escape(p).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`).join("")}
          ${translated(interests) ? `<p class="interests"><strong>${t("Research interests", "研究方向")}</strong>${local(interests)}</p>` : ""}
        </div>` : ""}
        ${experience.length || education.length ? `
          <div class="profile-history">
            ${historySection(t("Professional Experience", "职业经历"), experience)}
            ${historySection(t("Education", "教育经历"), education)}
          </div>` : ""}
        ${socialProfiles()}
      </article>`;
  }

  function resource(url, label) {
    const href = fileLink(url);
    return href ? `<a class="resource" href="${escape(href)}" target="_blank" rel="noopener">${label} ↗</a>` : "";
  }

  function citation(paper, usedKeys) {
    if (paper.bib?.trim()) return paper.bib.trim();

    const { title, authors, year, venue, volume, issue, pages } = paper;
    const published = paper.status === "published";
    const names = textList(translated(authors, "en"));
    const citationTitle = translated(title, "en");
    const author = names[0]?.trim().split(/\s+/).pop() || "";
    const keyword = citationTitle.match(/[a-z0-9]+/i)?.[0] || "paper";
    const base = (author + (year || "") + keyword).toLowerCase().replace(/[^a-z0-9]/g, "");
    let key = base;
    for (let n = 2; usedKeys.has(key); n++) key = base + n;
    usedKeys.add(key);

    const fields = {
      title: citationTitle,
      author: names.join(" and "),
      year,
      [published ? "journal" : "note"]: translated(venue, "en"),
      volume,
      number: issue,
      pages: pages && String(pages).replace(/[-–—]+/g, "--")
    };
    const lines = Object.entries(fields)
      .filter(([, value]) => value)
      .map(([name, value]) => `  ${name} = {${String(value).replace(/[&%#_]/g, "\\$&")}}`);
    return `@${published ? "article" : "misc"}{${key},\n${lines.join(",\n")}\n}`;
  }

  function publication(paper, index, usedKeys) {
    const names = translated(paper.authors);
    const authors = textList(names).map(author =>
      Object.values(profile.name || {}).includes(author) ? `<strong>${escape(author)}</strong>` : escape(author)
    ).join(names === paper.authors?.zh ? "、" : ", ");

    const journal = local(paper.venue);
    const keywords = textList(translated(paper.keywords));
    const abstract = local(paper.abstract);
    const issue = paper.issue ? `(${paper.issue})` : "";
    const volume = `${paper.volume || ""}${issue}`;
    const metadata = [
      journal && `<cite>${journal}</cite>`,
      escape(volume),
      escape(paper.pages || "")
    ].filter(Boolean).join(", ");

    return `
      <article class="paper" data-index="${index}">
        <h4>${local(paper.title)}</h4>
        ${authors ? `<p>${authors}</p>` : ""}
        ${metadata ? `<p class="muted">${metadata}</p>` : ""}
        <div class="actions">
          ${abstract || keywords.length ? `<details><summary>${abstract ? t("Abstract", "摘要") : t("Keywords", "关键词")}</summary>
            <p>${abstract}
              ${keywords.length ? `<span class="keywords">${escape(keywords.join(" · "))}</span>` : ""}
            </p></details>` : ""}
          <details>
            <summary>BibTeX</summary>
            <div class="citation">
              <pre><code>${escape(citation(paper, usedKeys))}</code></pre>
              <button type="button" class="copy" aria-live="polite">${t("Copy", "复制")}</button>
            </div>
          </details>
          ${resource(paper.url, t("Article", "原文"))}
          ${resource(paper.pdf, "PDF")}
          ${resource(paper.arxiv, "arXiv")}
          ${resource(paper.code, t("Code", "代码"))}
          ${resource(paper.data, t("Data", "数据"))}
        </div>
      </article>`;
  }

  const statuses = {
    published: { en: "Published Papers", zh: "已发表论文" },
    working: { en: "Working Papers", zh: "工作论文" }
  };
  const paperFilters = { query: "", year: "", status: "" };
  const resourceFilters = { query: "", category: "", format: "" };

  function searchControls(type, label, placeholder, selects) {
    return `
      <form class="${type}-filters" role="search" aria-label="${label}">
        <div class="filter-fields">
          <div class="search-box">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
            <input id="${type}-search" type="search" autocomplete="off" spellcheck="false"
              aria-label="${label}" placeholder="${placeholder}">
            <button id="clear-search" hidden type="button" aria-label="${t("Clear search", "清空关键词")}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          </div>
          ${selects}
        </div>
        <div class="filter-feedback">
          <span role="status" aria-live="polite"></span>
          <button id="reset-search" type="button" hidden>${t("Reset filters", "重置筛选")}</button>
        </div>
      </form>`;
  }

  function paperControls(ordered) {
    const years = [...new Set(ordered.map(({ paper }) => String(paper.year || "")).filter(Boolean))];
    return searchControls("paper", t("Search papers", "搜索论文"),
      t("Title, author, or keyword…", "搜索标题、作者或关键词…"), `
        ${paperSearch.yearFilter ? `
          <select id="paper-year" name="year" aria-label="${t("Year", "年份")}">
            <option value="">${t("All years", "全部年份")}</option>
            ${years.map(year => `<option>${escape(year)}</option>`).join("")}
          </select>` : ""}
        ${paperSearch.statusFilter ? `
          <select id="paper-status" name="status" aria-label="${t("Publication status", "发表状态")}">
            <option value="">${t("All papers", "全部状态")}</option>
            ${Object.entries(statuses).map(([key, name]) =>
              `<option value="${key}">${local(name)}</option>`).join("")}
          </select>` : ""}`);
  }

  function searchText(paper) {
    const fields = [paper.title, paper.authors, paper.venue, paper.keywords, statuses[paper.status || "working"]];
    if (paperSearch.searchAbstract) fields.push(paper.abstract);
    return [paper.year, ...fields.flatMap(field => Object.values(field || {})).flat()]
      .join(" ").toLowerCase();
  }

  // Preserve author markup and keep links and raw BibTeX intact.
  function highlightMatches(terms) {
    for (const mark of main.querySelectorAll(".publication-group mark, .resource-item mark")) {
      const parent = mark.parentNode;
      mark.replaceWith(mark.textContent);
      parent.normalize();
    }
    if (!terms.length) return;
    const literals = terms.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(literals.sort((a, b) => b.length - a.length).join("|"), "gi");
    for (const el of main.querySelectorAll(".publication-group :is(h2,h3,h4,p), .resource-item :is(h2,p,small)")) {
      if (el.closest("[hidden]")) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) {
        const text = node.data;
        let start = 0;
        const parts = [];
        for (const match of text.matchAll(pattern)) {
          const mark = document.createElement("mark");
          mark.textContent = match[0];
          parts.push(text.slice(start, match.index), mark);
          start = match.index + match[0].length;
        }
        if (parts.length) node.replaceWith(...parts, text.slice(start));
      }
    }
  }

  // The two search forms have independent state and share matching and reset behavior.
  function bindSearch(filters, rows, updateResults) {
    const form = $('main form[role="search"]');
    const input = form.querySelector('input[type="search"]');
    const selects = [...form.querySelectorAll("select")];
    const reset = $("#reset-search");
    const clear = $("#clear-search");
    const feedback = form.querySelector('[role="status"]');
    input.value = filters.query;
    for (const select of selects) select.value = filters[select.name];

    function apply() {
      filters.query = input.value;
      for (const select of selects) filters[select.name] = select.value;
      const terms = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
      const active = Boolean(terms.length || selects.some(select => select.value));
      let count = 0;
      for (const row of rows) {
        const matches = selects.every(({ name, value }) => !value || row[name] === value)
          && terms.every(term => row.text.includes(term));
        row.el.hidden = !matches;
        if (matches) count++;
      }
      clear.hidden = !input.value;
      reset.hidden = !active;
      feedback.textContent = updateResults(count, active, terms);
    }

    form.addEventListener("submit", event => event.preventDefault());
    input.addEventListener("input", apply);
    for (const select of selects) select.addEventListener("change", apply);
    clear.addEventListener("click", () => {
      input.value = "";
      apply();
      input.focus();
    });
    reset.addEventListener("click", () => {
      form.reset();
      apply();
      input.focus();
    });
    apply();
  }

  function bindPaperSearch() {
    const rows = [...main.querySelectorAll(".paper")].map(el => {
      const paper = publications[el.dataset.index];
      return { el, text: searchText(paper), year: String(paper.year), status: paper.status || "working" };
    });
    bindSearch(paperFilters, rows, (count, active, terms) => {
      for (const group of main.querySelectorAll(".paper-year, .publication-group")) {
        group.hidden = !group.querySelector(".paper:not([hidden])");
      }
      if (paperSearch.highlight) highlightMatches(terms);
      $(".export-bib").disabled = count === 0;
      if (!count) return t("No matching papers. Try another search.", "没有找到匹配的论文，请换个关键词或调整筛选条件。");
      return active && paperSearch.showResultCount
        ? t(`Showing ${count} of ${rows.length} papers`, `共 ${rows.length} 篇，匹配 ${count} 篇`)
        : "";
    });
  }

  function research() {
    if (!publications.length) return `<p class="empty">${t("No papers yet.", "暂无论文。")}</p>`;
    const usedKeys = new Set(publications.map(p => p.bib?.match(/@\w+\s*\{\s*([^,\s]+)/)?.[1]));
    const ordered = publications.map((paper, index) => ({ paper, index }))
      .sort((a, b) => b.paper.year - a.paper.year);
    const controls = paperSearch.enabled ? paperControls(ordered) : "";
    return controls + Object.entries(statuses).map(([status, label]) => {
      const papers = ordered.filter(({ paper }) => (paper.status || "working") === status);
      if (!papers.length) return "";
      const years = new Map();
      for (const { paper, index } of papers) {
        const year = String(paper.year || "");
        if (!years.has(year)) years.set(year, []);
        years.get(year).push(publication(paper, index, usedKeys));
      }
      return `
        <section class="publication-group">
          <h2>${local(label)}</h2>
          ${Array.from(years, ([year, entries]) => `
            <div class="paper-year">
              <h3>${escape(year)}</h3>
              <div>${entries.join("")}</div>
            </div>`).join("")}
        </section>`;
    }).join("");
  }

  function exportCitations() {
    const entries = [...main.querySelectorAll(".paper:not([hidden]) .citation code")].map(el => el.textContent);
    if (!entries.length) return;
    downloadText(entries.join("\n\n") + "\n", "publications.bib", "application/x-bibtex");
  }

  function downloadText(text, filename, type = "text/plain") {
    const file = new Blob([text], { type: type + ";charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function course(item) {
    const outline = local(item.outline);
    const syllabus = resource(item.syllabus, t("Syllabus", "教学大纲"));
    return `
      <article class="course">
        <div class="muted">${local(item.term)}</div>
        <div>
          <h3>${local(item.title)}${item.code ? ` <span>${escape(item.code)}</span>` : ""}</h3>
          ${translated(item.level) ? `<p>${local(item.level)}</p>` : ""}
          ${outline || syllabus ? `<div class="actions">
            ${outline ? `<details><summary>${t("Course outline", "课程简介")}</summary>
              <p>${outline}</p></details>` : ""}
            ${syllabus}
          </div>` : ""}
        </div>
      </article>`;
  }

  function courses() {
    const schools = teaching.filter(school => school.courses?.length);
    if (!schools.length) return `<p class="empty">${t("No courses yet.", "暂无课程。")}</p>`;
    return schools.map(school => `
      <section>
        ${translated(school.university) ? `<h2>${local(school.university)}</h2>` : ""}
        ${school.courses.map(course).join("")}
      </section>`).join("");
  }

  function students() {
    const groups = studentGroups.filter(group => group.students?.length);
    if (!groups.length) return `<p class="empty">${t("No students listed yet.", "暂无学生信息。")}</p>`;
    return groups.map(group => `
      <section>
        ${translated(group.title) ? `<h2>${local(group.title)}</h2>` : ""}
        <ul>
          ${group.students.map(s => `
            <li><strong>${local(s.name)}</strong>
              ${s.year ? `<span class="muted">(${escape(s.year)})</span>` : ""}
              ${local(s.topic)}</li>`).join("")}
        </ul>
      </section>`).join("");
  }

  const newsTypes = {
    all: { en: "All", zh: "全部" },
    blog: { en: "Blog", zh: "博客" },
    research: { en: "Research news", zh: "研究动态" }
  };
  let newsFilter = "all";

  // Stable sorting keeps the editor's order for resources and same-day news.
  function pinnedFirst(a, b) {
    return Number(b.pinned === true) - Number(a.pinned === true);
  }

  function pinLabel(item) {
    if (item.pinned !== true) return "";
    return `<span class="pin-label"><svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14 3l7 7-3 1-4 5-1 4-9-9 4-1 5-4zM9 15l-6 6"/>
    </svg>${t("Pinned", "置顶")}</span>`;
  }

  function newsDate(item) {
    const date = new Date(`${item.date}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return "";
    const formatted = date.toLocaleDateString(root.lang, {
      year: "numeric", month: "short", day: "numeric", timeZone: "UTC"
    });
    return `<time datetime="${escape(item.date)}">${escape(formatted)}</time>`;
  }

  function news() {
    if (!newsItems.length) return `<p class="empty">${t("No posts yet.", "暂无文章。")}</p>`;
    const entries = [...newsItems].sort((a, b) =>
      pinnedFirst(a, b) || (b.date || "").localeCompare(a.date || ""));
    const tabs = Object.entries(newsTypes).filter(([key]) =>
      key === "all" || entries.some(item => item.type === key)
    );
    if (!tabs.some(([key]) => key === newsFilter)) newsFilter = "all";
    return `
      <div class="news-tabs" role="group" aria-label="${t("Filter news", "筛选新闻")}">
        ${tabs.map(([key, label]) => `
          <button type="button" data-news-filter="${key}" aria-pressed="${newsFilter === key}">${local(label)}</button>
        `).join("")}
      </div>
      ${entries.map(item => {
        const excerpt = (translated(item.summary) || translated(item.body)).split(/\n\s*\n/)[0];
        const limit = t(185, 85);
        return `
          <article class="news-item${item.pinned === true ? " is-pinned" : ""}" data-type="${escape(item.type)}"
            ${newsFilter === "all" || item.type === newsFilter ? "" : "hidden"}>
            <div class="news-meta">${newsDate(item)}<span>${local(newsTypes[item.type])}</span></div>
            <div>
              <h2>${pinLabel(item)}<a href="#news/${encodeURIComponent(item.id)}">${local(item.title)}</a></h2>
              <p>${escape(excerpt.length > limit ? excerpt.slice(0, limit).trimEnd() + "…" : excerpt)}</p>
            </div>
          </article>`;
      }).join("")}`;
  }

  function newsPost(item) {
    const back = `<a class="news-back" href="#news">← ${t("Back to news", "返回新闻")}</a>`;
    if (!item) return `${back}<h1>${t("Post not found", "未找到文章")}</h1>`;
    const destination = links.find(link => !link.hidden && link.hash === item.url);
    const related = destination
      ? `<a href="${destination.hash}">${destination.textContent} →</a>`
      : /^https?:\/\//i.test(item.url) ? resource(item.url, t("Related link", "相关链接")) : "";
    return `${back}
      <article class="news-post">
        <h1>${local(item.title)}</h1>
        <div class="news-meta">${newsDate(item)}<span>${local(newsTypes[item.type])}</span>${pinLabel(item)}</div>
        ${translated(item.body).split(/\n\s*\n/).map(p => `<p>${escape(p)}</p>`).join("")}
        ${related ? `<p>${related}</p>` : ""}
      </article>`;
  }

  function fileSize(bytes) {
    if (!Number.isFinite(bytes)) return "";
    const unit = bytes < 1024 ? 0 : Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)));
    const size = (bytes / 1024 ** unit).toLocaleString(root.lang, { maximumFractionDigits: 1 });
    return `${size} ${["B", "KB", "MB", "GB"][unit]}`;
  }

  function textFilename(item) {
    const clean = translated(item.title).trim().replace(/\.txt$/i, "")
      .replace(/[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, " ")
      .replace(/\s+/g, " ").trim();
    // Limit the UTF-8 filename even for multibyte scripts and emoji.
    let stem = Array.from(clean).slice(0, 60).join("").replace(/^[. ]+|[. ]+$/g, "");
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) stem = "_" + stem;
    return (stem || t("Notes", "资料")) + ".txt";
  }

  function resourceDetails(item, index) {
    const file = fileLink(item.file);
    const name = item.kind === "text" ? textFilename(item) : item.filename || file.split(/[?#]/)[0].split("/").pop();
    const extension = name.lastIndexOf(".");
    const format = extension > 0 ? name.slice(extension + 1).toUpperCase() : "";
    const category = Object.hasOwn(resourceCategories, item.category) ? item.category : "other";
    return { item, index, file, name, category, format };
  }

  function resourceControls(entries) {
    const categories = new Set(entries.map(entry => entry.category));
    const formats = [...new Set(entries.map(entry => entry.format).filter(Boolean))].sort();
    return searchControls("resource", t("Search resources", "搜索资源"),
      t("Name, text, file or keyword…", "搜索名称、正文、文件名或关键词…"), `
        <select id="resource-category" name="category" aria-label="${t("Category", "资源分类")}">
          <option value="">${t("All categories", "全部分类")}</option>
          ${Object.entries(resourceCategories).filter(([key]) => categories.has(key))
            .map(([key, label]) => `<option value="${escape(key)}">${local(label)}</option>`).join("")}
        </select>
        ${formats.length ? `
          <select id="resource-format" name="format" aria-label="${t("File format", "文件格式")}">
            <option value="">${t("All formats", "全部格式")}</option>
            ${formats.map(format => `<option>${escape(format)}</option>`).join("")}
          </select>` : ""}`);
  }

  function bindResourceSearch() {
    const rows = [...main.querySelectorAll(".resource-item")].map(el => {
      const { item, name, category, format } = resourceDetails(resources[el.dataset.index]);
      const text = [name, item.title?.en, item.title?.zh, item.description?.en, item.description?.zh,
        item.text?.en, item.text?.zh,
        item.keywords, ...Object.values(resourceCategories[category] || {})].join(" ").toLowerCase();
      return { el, category, format, text };
    });
    bindSearch(resourceFilters, rows, (count, active, terms) => {
      $(".resource-list").hidden = !count;
      highlightMatches(terms);
      if (!count) return t("No matching resources. Try another keyword or filter.",
        "没有找到匹配的资源，请换个关键词或调整筛选条件。");
      return active ? t(`Showing ${count} of ${rows.length} resources`, `共 ${rows.length} 份，匹配 ${count} 份`) : "";
    });
  }

  const downloadIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>`;

  function textDownload(index, title) {
    const label = t("Download TXT", "下载 TXT");
    return `<button type="button" class="file-download text-download" data-download-text="${index}"
      aria-label="${label} · ${title}">${downloadIcon}${label}</button>`;
  }

  function textExcerpt(item) {
    const limit = t(155, 72);
    const chars = Array.from(translated(item.text).trim().slice(0, limit * 2).replace(/\s+/g, " "));
    return chars.length > limit ? chars.slice(0, limit).join("").trimEnd() + "…" : chars.join("");
  }

  function textResource(item) {
    const back = `<a class="resource-back" href="#resources">← ${t("Back to resources", "返回资源")}</a>`;
    if (!item) return `${back}<h1>${t("Resource not found", "未找到资料")}</h1>`;
    const { index, category } = resourceDetails(item, resources.indexOf(item));
    const title = local(item.title) || t("Untitled resource", "未命名资源");
    const locale = hasText(item.text?.[language]) ? root.lang : t("zh-CN", "en");
    return `<article class="text-resource">
      <div class="reader-tools">${back}${textDownload(index, title)}</div>
      <header>
        <h1>${title}</h1>
        <div class="reader-meta">${pinLabel(item)}${local(resourceCategories[category])}</div>
      </header>
      <div class="text-body" dir="auto" lang="${locale}"></div>
    </article>`;
  }

  function resourceList() {
    if (!resources.length) return `<p class="empty">${t("No resources yet.", "暂无资源。")}</p>`;
    // Some browsers preview a local text file instead of downloading it.
    const target = location.protocol === "file:" ? 'target="_blank" rel="noopener"' : "";
    const entries = resources.map(resourceDetails).sort((a, b) => pinnedFirst(a.item, b.item));
    return resourceControls(entries) + `<div class="resource-list">${entries.map(({ item, index, file, name, category, format }) => {
      const info = [translated(resourceCategories[category]), format, fileSize(item.bytes)].filter(Boolean).join(" · ");
      const read = item.kind === "text" ? "#resources/" + encodeURIComponent(item.id) : "";
      const description = translated(item.description) || (read && textExcerpt(item));
      const title = escape(translated(item.title) || name || t("Untitled resource", "未命名资源"));
      return `
        <article class="resource-item${read ? " is-text" : ""}${item.pinned === true ? " is-pinned" : ""}" data-index="${index}">
          <svg class="file-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8zM14 2v6h6M8 12h8M8 16h6"/>
          </svg>
          <div>
            <h2>${pinLabel(item)}${read ? `<a href="${read}">${title}</a>` : title}</h2>
            ${description ? `<p>${escape(description)}</p>` : ""}
            ${info ? `<small>${escape(info)}</small>` : ""}
          </div>
          ${read ? `<div class="text-actions">
            <a class="resource-read" href="${read}" aria-label="${t("Read", "在线阅读")} · ${title}">${t("Read", "在线阅读")}</a>
            ${textDownload(index, title)}
          </div>` : file ? `<a class="file-download" href="${escape(file)}" download="${escape(name)}" ${target}
             aria-label="${t("Download", "下载")} ${title}">
            ${downloadIcon}${t("Download", "下载")}
          </a>` : ""}
        </article>`;
    }).join("")}</div>`;
  }

  const pages = {
    home: { en: "Home", zh: "首页", render: home },
    news: { en: "News", zh: "新闻", render: news },
    research: { en: "Research", zh: "研究", render: research },
    teaching: { en: "Teaching", zh: "教学", render: courses },
    students: { en: "Students", zh: "学生", render: students },
    resources: { en: "Resources", zh: "资源", render: resourceList }
  };

  function setTheme() {
    root.dataset.theme = theme;
    themeButton.title = theme === "dark" ? t("Light mode", "浅色模式") : t("Dark mode", "深色模式");
    themeButton.setAttribute("aria-label", themeButton.title);
  }

  function progress() {
    const height = root.scrollHeight - root.clientHeight;
    const fraction = height > 0 ? Math.max(0, Math.min(1, window.scrollY / height)) : 0;
    $("#progress").style.transform = `scaleX(${fraction})`;
  }

  function render() {
    let route = location.hash.slice(1) || preview?.route || "";
    if (hiddenPages.has(route.split("/")[0])) {
      route = "home";
      if (!preview) history.replaceState(null, "", "#home");
    }
    const isPost = route.startsWith("news/");
    const post = isPost && newsItems.find(item => "news/" + encodeURIComponent(item.id) === route);
    const isReader = route.startsWith("resources/");
    const note = isReader && resources.find(item => item.kind === "text" && "resources/" + encodeURIComponent(item.id) === route);
    const key = isPost ? "news" : isReader ? "resources" : route;
    const page = Object.hasOwn(pages, key) ? pages[key] : pages.home;
    const isHome = page === pages.home;
    const name = displayName();
    root.lang = t("en", "zh-CN");
    const detail = post || note;
    document.title = isHome ? name : `${detail ? translated(detail.title) : page[language]} | ${name}`;
    const description = note ? translated(note.description) || translated(note.text)
      : post ? translated(post.body) : textList(translated(profile.bio))[0];
    $('meta[name="description"]').content = (description || translated(profile.interests) || name)
      .replaceAll("**", "").slice(0, 170);

    $(".brand").hidden = isHome;
    $(".brand").innerHTML = nameHtml();
    $("nav").setAttribute("aria-label", t("Main navigation", "主导航"));
    menu.setAttribute("aria-label", t("Menu", "菜单"));
    for (const link of links) {
      const key = link.hash.slice(1);
      const target = pages[key];
      link.hidden = hiddenPages.has(key);
      link.textContent = target[language];
      if (target === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    languageButton.lang = t("zh-CN", "en");
    languageButton.querySelector("span").textContent = t("中文", "English");
    languageButton.title = t("切换到中文", "Switch to English");
    setTheme();

    const download = page === pages.research && publications.length ? `
      <button type="button" class="export-bib">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
        ${t("Export BibTeX", "导出 BibTeX")}
      </button>` : "";
    const heading = isHome ? "" : `<header class="page-heading"><h1>${local(page)}</h1>${download}</header>`;
    main.innerHTML = isPost ? newsPost(post) : isReader ? textResource(note) : heading + page.render();
    if (note) $(".text-body").textContent = translated(note.text);
    if ($("#paper-search")) bindPaperSearch();
    if ($("#resource-search")) bindResourceSearch();
    const copyright = $("#copyright");
    copyright.textContent = `© ${new Date().getFullYear()} ${name}` +
      t(". All rights reserved.", "。保留所有权利。");
    copyright.title = t("Copyright notice", "版权说明");
    if (copyrightNotice) copyrightNotice.textContent = t(
      `Unless otherwise noted, ${name} holds the copyright to the original content on this site. Third-party materials remain the property of their respective rights holders. The website template is licensed under the MIT License.`,
      `除另有说明外，本站原创内容的版权归${name}所有。第三方资料的版权归各自权利人所有。网站模板代码采用 MIT 许可证。`
    );
    const updated = new Date(`${profile.updated}-01T00:00:00Z`);
    const footerDate = $("footer time");
    footerDate.hidden = !profile.updated || Number.isNaN(updated.getTime());
    if (!footerDate.hidden) {
      footerDate.dateTime = profile.updated;
      footerDate.textContent = t("Last updated ", "更新于 ") +
        updated.toLocaleDateString(root.lang, { month: "long", year: "numeric", timeZone: "UTC" });
    }
    progress();
  }

  function closeMenu() {
    menu.setAttribute("aria-expanded", "false");
  }

  $("#copyright-details")?.addEventListener("toggle", event => {
    if (event.currentTarget.open) copyrightNotice.scrollIntoView({ block: "nearest" });
    progress();
  });

  menu.addEventListener("click", () => {
    menu.setAttribute("aria-expanded", menu.getAttribute("aria-expanded") !== "true");
  });
  document.addEventListener("click", event => {
    if (!menu.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      closeMenu();
      menu.focus();
    }
  });
  document.addEventListener("focusin", event => {
    if (!event.target.closest("nav")) closeMenu();
  });

  themeButton.addEventListener("click", () => {
    theme = theme === "light" ? "dark" : "light";
    preference("homepage.theme", theme);
    setTheme();
  });
  languageButton.addEventListener("click", () => {
    const open = [...main.querySelectorAll("details")].map(item => item.open);
    language = t("zh", "en");
    preference("homepage.language", language);
    render();
    main.querySelectorAll("details").forEach((item, i) => { item.open = open[i]; });
  });

  main.addEventListener("click", async event => {
    const tab = event.target.closest("[data-news-filter]");
    if (tab) {
      newsFilter = tab.dataset.newsFilter;
      main.querySelectorAll("[data-news-filter]").forEach(button =>
        button.setAttribute("aria-pressed", button === tab));
      main.querySelectorAll(".news-item").forEach(item => {
        item.hidden = newsFilter !== "all" && item.dataset.type !== newsFilter;
      });
      return;
    }
    if (event.target.closest(".export-bib")) return exportCitations();
    const download = event.target.closest("[data-download-text]");
    if (download) {
      const item = resources[download.dataset.downloadText];
      if (item?.kind === "text") downloadText(translated(item.text), textFilename(item));
      return;
    }
    const button = event.target.closest(".copy");
    if (!button) return;
    const code = button.parentElement.querySelector("code");
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = t("Copied", "已复制");
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      button.textContent = t("Selected", "已选中");
    }
    setTimeout(() => { button.textContent = t("Copy", "复制"); }, 1700);
  });
  window.addEventListener("hashchange", () => {
    render();
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  });
  window.addEventListener("scroll", progress, { passive: true });
  new ResizeObserver(progress).observe(main);
  render();
})();
