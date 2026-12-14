(function startHomepage(resources) {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const root = document.documentElement;
  const main = $("main");
  const menu = $("#menu-toggle");
  const languageButton = $("#lang-toggle");
  const styleGroup = $("#style-toggle");
  const themeButton = $("#theme-toggle");
  const copyrightNotice = $("#copyright-notice");
  const links = [...document.querySelectorAll("#navigation a")];
  const preview = window.__homepagePreview;
  const settings = profile.settings || {};
  // Stabilize all relative asset paths when switching between / and /r/ in place.
  const siteRoot = new URL(".", document.baseURI);
  const webSite = ["http:", "https:"].includes(siteRoot.protocol);
  if (webSite) {
    const base = $("base") || document.head.appendChild(document.createElement("base"));
    base.href = siteRoot.href;
  }
  const routeFor = item => "resources/" + encodeURIComponent(item.id);
  const resourcesByRoute = new Map(resources.map(item => [routeFor(item), item]));
  const resourcePaths = new Map(resources.map(item => [resourceIds.path(item.id), routeFor(item)]));
  function locationRoute() {
    if (location.hash) return location.hash.slice(1);
    const path = location.pathname.slice(siteRoot.pathname.length);
    if (path.startsWith("r/")) return resourcePaths.get(path) || "resources/";
    return preview?.route || "home";
  }
  function routeAddress(route) {
    const item = resourcesByRoute.get(route);
    if (!webSite) return new URL("#" + route, location.href).href;
    return new URL(item ? resourceIds.path(item.id) : "#" + route, siteRoot).href;
  }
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
  let pageStyle = (preview?.style || preference("homepage.style")) === "classic" ? "classic" : "modern";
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
    const copy = t("Copy email address", "复制邮箱");
    return `
      <article class="profile">
        <header class="intro">
          <img class="avatar" src="${escape(fileLink(avatar) || "assets/avatar.svg")}" width="176" height="176" alt="${local(name)}">
          <div class="identity">
            <h1>${nameHtml()}${secondaryName}</h1>
            ${translated(company) ? `<p class="affiliation">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21h20M5 21V3h10v18m0-12h5v12M9 7h2m-2 4h2m-2 4h2m-1 6v-2"/></svg>
              ${local(company)}
            </p>` : ""}
            ${translated(position) ? `<p class="position">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 12q10 4 20 0M12 13v3"/></svg>
              ${local(position)}
            </p>` : ""}
          </div>
          <div class="contacts">
            ${hasText(email) ? `<div class="contact-line">
              <a class="mail" href="mailto:${escape(email.trim())}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4.5" width="20" height="15" rx="3"/><path d="m3 6 9 7 9-7"/></svg>
                <span>${escape(email.trim())}</span>
              </a>
              <button type="button" class="copy-email" aria-label="${copy}" title="${copy}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2.5"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/></svg>
                <span role="status"></span>
              </button>
            </div>` : ""}
            ${translated(office) ? `<div class="contact-line office">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/></svg>
              ${local(office)}
            </div>` : ""}
          </div>
          ${socialProfiles()}
        </header>
        ${paragraphs.length || translated(interests) ? `<div class="bio">
          ${paragraphs.map(p => `<p>${escape(p).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`).join("")}
          ${translated(interests) ? `<p class="interests"><strong>${t("Research interests", "研究方向")}</strong>${local(interests)}</p>` : ""}
        </div>` : ""}
        ${experience.length || education.length ? `
          <div class="profile-history">
            ${historySection(t("Professional Experience", "职业经历"), experience)}
            ${historySection(t("Education", "教育经历"), education)}
          </div>` : ""}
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
  const tagLabels = typeof resourceTags === "undefined" ? {} : resourceTags || {};
  const resourceFilters = { query: "", category: "", format: "", tags: [], tagMode: "all", sort: "" };
  let resourceView = preference("homepage.resourceView") === "cards" ? "cards" : "list";

  function searchControls(type, label, placeholder, selects, extra = "") {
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
        ${extra}
        <div class="filter-feedback">
          <span role="status" aria-live="polite"></span>
          ${type === "resource" ? `<button id="reset-search" data-resource-reset type="button" hidden>${t("Clear all filters", "清空全部筛选")}</button>`
            : `<button id="reset-search" type="button" hidden>${t("Reset filters", "重置筛选")}</button>`}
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
    for (const el of main.querySelectorAll(".publication-group :is(h2,h3,h4,p), .resource-item :is(h2,p,small,[data-tag])")) {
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
  function bindSearch(filters, rows, updateResults, getExtraFilter) {
    const form = $('main form[role="search"]');
    const input = form.querySelector('input[type="search"]');
    const selects = [...form.querySelectorAll(".filter-fields select")];
    const reset = $("#reset-search");
    const clear = $("#clear-search");
    const feedback = form.querySelector('[role="status"]');
    input.value = filters.query;
    for (const select of selects) select.value = filters[select.name];

    function apply() {
      filters.query = input.value;
      for (const select of selects) filters[select.name] = select.value;
      const terms = [...new Set(filters.query.toLowerCase().split(/\s+/).filter(Boolean))];
      const extra = getExtraFilter?.();
      const active = Boolean(terms.length || extra || selects.some(select => select.value));
      let count = 0;
      for (const row of rows) {
        const matches = selects.every(({ name, value }) => !value ||
          (Array.isArray(row[name]) ? row[name].includes(value) : row[name] === value))
          && terms.every(term => row.text.includes(term)) && (!extra || extra(row));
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
    return apply;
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
    if (!item) return `<h1>${t("Post not found", "未找到文章")}</h1>`;
    const destination = links.find(link => !link.hidden && link.hash === item.url);
    const related = destination
      ? `<a href="${destination.hash}">${destination.textContent} →</a>`
      : /^https?:\/\//i.test(item.url) ? resource(item.url, t("Related link", "相关链接")) : "";
    return `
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

  function textFilename(item, markdown = false) {
    const clean = translated(item.title).trim().replace(/\.(txt|md|markdown)$/i, "")
      .replace(/[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, " ")
      .replace(/\s+/g, " ").trim();
    // Limit the UTF-8 filename even for multibyte scripts and emoji.
    let stem = Array.from(clean).slice(0, 60).join("").replace(/^[. ]+|[. ]+$/g, "");
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) stem = "_" + stem;
    return (stem || t("Notes", "资料")) + (markdown ? ".md" : ".txt");
  }

  const typeNames = {
    link: { en: "Link", zh: "链接" },
    text: { en: "Text", zh: "纯文本" },
    markdown: { en: "Markdown", zh: "Markdown" },
    pdf: { en: "PDF", zh: "PDF" },
    image: { en: "Image", zh: "图片" },
    audio: { en: "Audio", zh: "音频" },
    video: { en: "Video", zh: "视频" },
    code: { en: "Code", zh: "代码" },
    table: { en: "Spreadsheet", zh: "表格" },
    document: { en: "Document", zh: "文档" },
    archive: { en: "Archive", zh: "压缩包" },
    file: { en: "File", zh: "文件" }
  };

  function resourceDetails(item, index) {
    const { type, format, mime } = resourceTypes.describe(item);
    const url = item.kind === "link" ? resourceTypes.webURL(item.url) : null;
    const file = item.kind === "link" || item.kind === "text" ? "" : fileLink(item.file);
    const name = item.kind === "text" ? textFilename(item, item.markdown === true)
      : item.kind === "link" ? url?.hostname || t("Invalid link", "无效链接")
      : item.filename || file.split(/[?#]/)[0].split("/").pop();
    const category = Object.hasOwn(resourceCategories, item.category) ? item.category : "other";
    const tags = Array.isArray(item.tags) ? [...new Set(item.tags)].filter(key =>
      hasText(key) && Object.hasOwn(tagLabels, key) && hasText(translated(tagLabels[key]))) : [];
    return { item, index, file, name, category, type, format, mime, tags, url };
  }

  function categoryIcon(key) {
    const icon = resourceCategories[key]?.icon;
    return hasText(icon) ? escape(icon.trim()) : "";
  }

  function categoryLabel(key) {
    const icon = categoryIcon(key);
    return (icon ? `<span class="category-icon" aria-hidden="true">${icon}</span> ` : "") + local(resourceCategories[key]);
  }

  function tagButtons(tags) {
    if (!tags.length) return "";
    return `<div class="resource-tags" role="group" aria-label="${t("Filter by tags", "按标签筛选")}">
      ${tags.map(key => `<button type="button" data-tag="${escape(key)}" aria-pressed="${resourceFilters.tags.includes(key)}"
        dir="auto">#${local(tagLabels[key]).replace(/^#/, "")}</button>`).join("")}
    </div>`;
  }

  function tagControls(entries) {
    const used = new Set(entries.flatMap(entry => entry.tags));
    if (!used.size) return "";
    return `<div class="tag-filters">
      ${tagButtons(Object.keys(tagLabels).filter(key => used.has(key)))}
      <select id="resource-tag-mode" aria-label="${t("Match selected tags", "标签匹配方式")}" hidden>
        <option value="all">${t("Match all", "同时包含")}</option>
        <option value="any">${t("Match any", "包含任一")}</option>
      </select>
      <button type="button" id="clear-tags" hidden>${t("Clear tags", "清除标签")}</button>
    </div>`;
  }

  function toggleTag(key) {
    const { tags } = resourceFilters;
    const index = tags.indexOf(key);
    if (index < 0) tags.push(key);
    else tags.splice(index, 1);
    if (!tags.length) resourceFilters.tagMode = "all";
  }

  function tagFilter() {
    const { tags, tagMode } = resourceFilters;
    if (!tags.length) return;
    return row => tagMode === "any"
      ? tags.some(key => row.tags.includes(key))
      : tags.every(key => row.tags.includes(key));
  }

  function bindTagControls(apply) {
    const mode = $("#resource-tag-mode");
    if (!mode) return;
    const clear = $("#clear-tags");
    const { tags } = resourceFilters;
    const library = $(".library");
    function refresh() {
      mode.hidden = tags.length < 2;
      mode.value = resourceFilters.tagMode;
      clear.hidden = !tags.length;
      for (const button of library.querySelectorAll("[data-tag]")) {
        button.setAttribute("aria-pressed", String(tags.includes(button.dataset.tag)));
      }
    }
    function reset() {
      tags.length = 0;
      resourceFilters.tagMode = "all";
      refresh();
    }
    mode.form.addEventListener("reset", reset);
    clear.addEventListener("click", () => {
      reset();
      apply();
      $(".tag-filters [data-tag]").focus();
    });
    mode.addEventListener("change", () => {
      resourceFilters.tagMode = mode.value;
      apply();
    });
    library.addEventListener("click", event => {
      const button = event.target.closest("[data-tag]");
      if (!button) return;
      toggleTag(button.dataset.tag);
      refresh();
      apply();
      if (button.closest(".resource-item")) {
        const controls = $(".tag-filters");
        const target = [...controls.querySelectorAll("[data-tag]")].find(el => el.dataset.tag === button.dataset.tag);
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest" });
      }
    });
    refresh();
  }

  const chevron = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>`;
  const downloadIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>`;
  const folderIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7V6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7zm0 2h20"/></svg>`;
  const allIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3H5a2 2 0 0 0-2 2v5h7zm4 0h5a2 2 0 0 1 2 2v5h-7zM3 14h7v7H5a2 2 0 0 1-2-2zm11 0h7v5a2 2 0 0 1-2 2h-5z"/></svg>`;

  // Keep one choice per extension, even if notes and uploads both use TXT.
  // Show a type as well when an extension alone can't select that group.
  function formatPicker(entries) {
    const groups = new Map();
    const formats = new Map();
    for (const { type, format } of entries) {
      if (!groups.has(type)) groups.set(type, new Set());
      groups.get(type).add(format);
      if (format) {
        const shared = formats.has(format) && formats.get(format) !== type;
        formats.set(format, shared ? null : type);
      }
    }
    const types = [];
    for (const [type, values] of groups) {
      if (values.size > 1 || !formats.get(values.values().next().value)) {
        types.push(`<option value="type:${type}">${local(typeNames[type])}</option>`);
      }
    }
    const options = [...formats.keys()].sort().map(format => {
      const type = formats.get(format);
      const label = type === "link" || (type === "markdown" && groups.get(type).size === 1)
        ? local(typeNames[type]) : escape(format);
      return `<option value="${escape(format)}">${label}</option>`;
    });
    const single = types.length + options.length === 1;
    return `<select id="resource-format" name="format" ${single ? "data-single" : ""} aria-label="${t("Type or format", "类型或格式")}">
      <option value="">${t("All types", "全部类型")}</option>
      ${types.length ? `<optgroup label="${t("Type", "类型")}">${types.join("")}</optgroup>` : ""}
      ${options.length ? `<optgroup label="${t("Format", "格式")}">${options.join("")}</optgroup>` : ""}
    </select>`;
  }

  function resourceControls(entries) {
    const counts = new Map();
    for (const { category } of entries) counts.set(category, (counts.get(category) || 0) + 1);
    const categories = [
      { key: "", name: t("All resources", "全部资源"), count: entries.length },
      ...Object.entries(resourceCategories).filter(([key]) => counts.has(key))
        .map(([key, label]) => ({ key, icon: categoryIcon(key), name: local(label), count: counts.get(key) }))
    ];
    const label = t("Categories", "资源分类");
    const compact = entries.length <= 3 || counts.size === 1;
    const sidebar = compact ? "" : `<aside class="library-sidebar" aria-label="${label}">
      <h2>${label}</h2>
      ${categories.map(({ key, icon, name, count }) => `
        <button type="button" data-category="${escape(key)}" aria-pressed="false">
          ${icon ? `<span class="category-icon" aria-hidden="true">${icon}</span>` : key ? folderIcon : allIcon}
          <span>${name}</span><small>${count}</small>
        </button>`).join("")}
    </aside>`;
    const controls = searchControls("resource", t("Search resources", "搜索资源"),
      t("Search resources…", "搜索名称、正文或关键词…"), `
        <select id="resource-category" name="category" aria-label="${label}" ${counts.size === 1 ? "hidden" : ""}>
          ${categories.map(({ key, icon, name, count }) =>
            `<option value="${escape(key)}">${icon ? icon + " " : ""}${name} (${count})</option>`).join("")}
        </select>
        ${formatPicker(entries)}`, tagControls(entries) +
        (counts.size === 1 ? `<div class="single-category">${folderIcon}<span>${categories[1].name}</span>
          <span>${entries.length}</span></div>` : ""));
    return { sidebar, controls };
  }

  function resourceOrder() {
    const views = [
      ["list", t("List view", "列表视图"), "M4 5h.1M4 12h.1M4 19h.1M9 5h12M9 12h12M9 19h12"],
      ["cards", t("Card view", "卡片视图"), "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"]
    ];
    return `<div class="library-tools">
      <div class="view-switch" role="group" aria-label="${t("Resource view", "资源视图")}">
        ${views.map(([value, label, path]) => `<button type="button" data-resource-view="${value}" title="${label}"
          aria-label="${label}" aria-pressed="${resourceView === value}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`).join("")}
      </div>
      <label class="resource-order">
      <span class="sort-label" aria-hidden="true"></span>
      <svg class="sort-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
      <svg class="sort-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4"/></svg>
      <select id="resource-sort" aria-label="${t("Sort resources", "资源排序")}">
        <option value="">${t("Default order", "默认排序")}</option>
        <option value="name-asc">${t("Name A–Z", "名称升序")}</option>
        <option value="name-desc">${t("Name Z–A", "名称降序")}</option>
        <option value="updated-desc">${t("Recently updated", "最近更新")}</option>
        <option value="updated-asc">${t("Updated earliest", "最早更新")}</option>
        <option value="created-desc">${t("Recently created", "最近创建")}</option>
        <option value="created-asc">${t("Created earliest", "最早创建")}</option>
        <option value="size-desc">${t("Largest files first", "文件从大到小")}</option>
        <option value="size-asc">${t("Smallest files first", "文件从小到大")}</option>
      </select>
    </label></div>`;
  }

  function bindResourceOrder() {
    const picker = $("#resource-sort");
    const sortLabel = main.querySelector(".sort-label");
    const list = $(".resource-list");
    // Keep the initial pinned order for reset and stable ties. Moving the
    // existing nodes preserves search highlights, filters and resource IDs.
    const choices = main.querySelectorAll("[data-resource-view]");
    for (const button of choices) {
      button.addEventListener("click", () => {
        resourceView = button.dataset.resourceView;
        list.dataset.view = resourceView;
        preference("homepage.resourceView", resourceView);
        for (const choice of choices) choice.setAttribute("aria-pressed", String(choice === button));
      });
    }
    const original = [...list.children].map(el => ({
      el, item: resources[el.dataset.index], name: el.querySelector("h2 a").textContent
    }));
    function sort() {
      resourceFilters.sort = picker.value;
      const rows = resourceTypes.sortRows(original, picker.value, language);
      list.replaceChildren(...rows.map(row => row.el));
      sortLabel.textContent = picker.title = picker.selectedOptions[0].textContent;
    }
    picker.value = resourceFilters.sort;
    sort();
    picker.addEventListener("change", sort);
  }

  // A hit in the full article, another language or an alias might be missing
  // from the short row. Show the matching context as text, never as HTML.
  function showSearchContext(rows, terms) {
    for (const row of rows) {
      row.el.querySelector(".match-context")?.remove();
      if (row.el.hidden || !terms.length) continue;
      const copy = row.el.querySelector(".resource-copy");
      let visible = copy.textContent.toLowerCase();
      const excerpts = [];
      for (const term of terms) {
        if (visible.includes(term)) continue;
        const field = row.fields.find(value => value.toLowerCase().includes(term));
        if (!field) continue;
        const index = field.toLowerCase().indexOf(term);
        const start = Math.max(0, index - 30);
        const end = index + term.length + 52;
        const excerpt = (start ? "…" : "") + field.slice(start, end).replace(/\s+/g, " ") + (end < field.length ? "…" : "");
        visible += " " + excerpt.toLowerCase();
        excerpts.push(excerpt);
      }
      if (!excerpts.length) continue;
      const context = document.createElement("p");
      context.className = "match-context";
      context.dir = "auto";
      context.textContent = excerpts.join(" · ");
      copy.querySelector("small").before(context);
    }
  }

  function bindResourceSearch() {
    const select = $("#resource-category");
    const buttons = main.querySelectorAll("[data-category]");
    for (const button of buttons) {
      button.addEventListener("click", () => {
        select.value = button.dataset.category;
        select.dispatchEvent(new Event("change"));
        const library = $(".library");
        if (library.getBoundingClientRect().top < $(".topbar").offsetHeight) {
          library.scrollIntoView({ block: "start" });
        }
      });
    }
    const rows = [...main.querySelectorAll(".resource-item")].map(el => {
      const { item, name, category, type, format, tags, url } = resourceDetails(resources[el.dataset.index]);
      const labels = tags.flatMap(key => [tagLabels[key].en, tagLabels[key].zh]).filter(hasText);
      const fields = [name, item.title?.en, item.title?.zh, item.description?.en, item.description?.zh,
        item.text?.en, item.text?.zh, format, type, typeNames[type].en, typeNames[type].zh, url?.href, url && item.url,
        ...labels.map(label => "#" + label),
        item.keywords, item.version, ...Object.values(resourceCategories[category] || {})].filter(hasText);
      return { el, category, format: [format, "type:" + type], text: fields.join(" ").toLowerCase(), fields, tags };
    });
    const apply = bindSearch(resourceFilters, rows, (count, active, terms) => {
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.category === select.value));
      $(".resource-list").hidden = !count;
      const feedback = $(".filter-feedback");
      feedback.classList.toggle("no-matches", !count);
      showSearchContext(rows, terms);
      highlightMatches(terms);
      if (!count) {
        const multiple = resourceFilters.tags.length > 1 && resourceFilters.tagMode === "all";
        const hint = multiple ? t("Try matching any of the selected tags.", "试试把标签匹配方式改为「包含任一」。")
          : terms.length ? t("Try a shorter keyword or clear the filters.", "试试更短的关键词，或清空筛选条件。")
          : t("Try removing a filter to see more resources.", "试试减少分类、类型或标签限制。");
        return t("No matching resources", "没有找到匹配的资源") + "\n" + hint;
      }
      return active ? t(`Showing ${count} of ${rows.length} resources`, `共 ${rows.length} 份，匹配 ${count} 份`) : "";
    }, tagFilter);
    bindTagControls(apply);
    bindResourceOrder();
  }

  function copyButton(action, label, title) {
    return `<button type="button" class="copy-resource" ${action} title="${label}" aria-label="${label} · ${title}">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="8" y="8" width="12" height="13" rx="2.5"/>
        <path d="M4.5 16H4a1.5 1.5 0 0 1-1.5-1.5V5A2.5 2.5 0 0 1 5 2.5h9.5A1.5 1.5 0 0 1 16 4v.5"/>
      </svg>
      <span class="copy-label">${label}</span><span class="copy-feedback" role="status"></span>
    </button>`;
  }

  async function copyResource(button, text) {
    const result = button.querySelector(".copy-feedback");
    const copied = await resourceTypes.copy(text);
    result.textContent = copied ? t("Copied", "已复制") : t("Copy failed", "复制失败");
    setTimeout(() => { result.textContent = ""; }, 1800);
  }

  function textDownload(index, title, markdown = false) {
    const format = markdown ? "MD" : "TXT";
    const label = t("Download ", "下载 ") + format;
    const action = markdown ? "data-download-md" : "data-download-text";
    return `<button type="button" class="file-download text-download" ${action}="${index}"
      title="${label}" aria-label="${label} · ${title}">${downloadIcon}<span>${format}</span></button>`;
  }

  function textExcerpt(item) {
    const limit = t(155, 72);
    let excerpt = translated(item.text).trim().slice(0, limit * 2);
    if (item.markdown === true) {
      const fragment = resourceTypes.markdown(excerpt, { excerpt: true });
      excerpt = [...fragment.childNodes].map(node => node.textContent).join("\n");
    }
    const lines = excerpt.split(/\s*\n\s*/);
    const chars = Array.from(lines.slice(0, 3).join("\n"));
    const more = lines.length > 3 || chars.length > limit;
    return chars.slice(0, limit).join("").trimEnd() + (more ? "…" : "");
  }

  const readerSizes = [1, 1.125, 1.25, 1.4375, 1.625];
  const savedSize = Number.parseInt(preference("homepage.readerSize"), 10);
  let readerSize = readerSizes[savedSize] ? savedSize : 1;

  function sizeReader() {
    $(".text-body").style.fontSize = readerSizes[readerSize] + "rem";
    $('[data-font="-1"]').disabled = readerSize === 0;
    $('[data-font="1"]').disabled = readerSize === readerSizes.length - 1;
    $(".font-control [role=status]").textContent = t(`Text size ${readerSize + 1} of ${readerSizes.length}`,
      `字号 ${readerSize + 1}，共 ${readerSizes.length} 档`);
  }

  function resourceTime(value, field, precise = false) {
    if (!hasText(value)) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    // A manually entered calendar date has no time zone.
    const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const options = { year: "numeric", month: "short", day: "numeric" };
    if (day) options.timeZone = "UTC";
    const short = date.toLocaleDateString(root.lang, options);
    const full = day ? short : date.toLocaleString(root.lang, { ...options, hour: "2-digit", minute: "2-digit" });
    return `<time class="resource-${field}" datetime="${escape(value)}" title="${escape(full)}">${escape(precise ? full : short)}</time>`;
  }

  function versionBadge(item) {
    return hasText(item.version) ? `<span class="resource-version" dir="auto">${escape(item.version)}</span>` : "";
  }

  function versionNote(item) {
    return hasText(item.versionNote) ? `<p class="version-note" dir="auto">${escape(item.versionNote)}</p>` : "";
  }

  function historicalVersion(item, index) {
    const entry = resourceDetails(item);
    const title = local(item.title) || escape(entry.name);
    const version = versionBadge(item);
    const timestamp = resourceTime(item.updatedAt || item.createdAt, "updated", true);
    let action = "";
    if (item.kind === "text") {
      const lang = hasText(item.text?.[language]) ? root.lang : t("zh-CN", "en");
      action = `<details data-history-index="${index}">
        <summary>${t("Read this version", "阅读此版本")}</summary>
        <div class="version-text" lang="${lang}" dir="auto"></div>
      </details>`;
    } else if (entry.url) {
      action = `<a class="version-link" href="${escape(entry.url.href)}" target="_blank" rel="noopener noreferrer">
        ${t("Open", "访问")} ${escape(entry.url.hostname)} ↗</a>`;
    } else if (entry.file) {
      action = `<div class="version-download">${fileDownload(entry, title)}
        <small>${[escape(entry.name), fileSize(item.bytes)].filter(Boolean).join(" · ")}</small></div>`;
    }
    return `<li class="history-version">
      <div class="version-heading">${version}<strong dir="auto">${title}</strong>${timestamp}</div>
      ${versionNote(item)}${action}
    </li>`;
  }

  function resourceMetadata(item) {
    const dates = [
      [t("Created", "创建"), resourceTime(item.createdAt, "created")],
      [t("Updated", "更新"), resourceTime(item.updatedAt, "updated")],
      [t("Published", "发布"), resourceTime(item.publishedOn || item.createdAt, "published")]
    ].filter(([, value]) => value);
    const version = versionBadge(item);
    const note = versionNote(item);
    const entries = Array.isArray(item.history) ? item.history : [];
    if (!dates.length && !version && !note && !entries.length) return "";
    return `<div class="resource-metadata">
      <div class="version-heading">${version}
        ${dates.map(([label, time]) => `<span>${label} ${time}</span>`).join("")}
      </div>
      ${note}
      ${entries.length ? `<details class="resource-history">
        <summary>${t("Version history", "历史版本")} (${entries.length})</summary>
        <ol>${entries.map(historicalVersion).join("")}</ol>
      </details>` : ""}
    </div>`;
  }

  function renderResourceText(body, item) {
    const source = translated(item.text);
    if (item.markdown === true) {
      body.classList.add("markdown-body");
      body.append(resourceTypes.markdown(source));
    } else {
      body.textContent = source;
    }
  }

  function resourcePage(item) {
    if (!item) return `<div class="resource-missing">
      ${resourceIcon("file")}
      <h1>${t("Resource not found", "未找到这份资源")}</h1>
      <p>${t("This link may be incorrect or the resource is no longer public.", "链接可能有误，或资源已停止公开。")}</p>
      <a href="#resources">${t("Back to resources", "返回资源列表")}${chevron}</a>
    </div>`;
    const entry = resourceDetails(item, resources.indexOf(item));
    if (item.kind !== "text") return `<div class="file-resource">${resourceRow(entry, true)}${resourceMetadata(item)}</div>`;
    const { index, category, tags } = entry;
    const title = local(item.title) || t("Untitled resource", "未命名资源");
    const label = categoryLabel(category);
    const meta = pinLabel(item) + (label === title ? "" : label);
    const locale = hasText(item.text?.[language]) ? root.lang : t("zh-CN", "en");
    return `<article class="text-resource">
      <div class="reader-tools">
        <div class="font-control" role="group" aria-label="${t("Text size", "阅读字号")}">
          <button type="button" data-font="-1" aria-label="${t("Decrease text size", "缩小字号")}">A</button>
          <button type="button" data-font="1" aria-label="${t("Increase text size", "放大字号")}">A</button>
          <span class="visually-hidden" role="status"></span>
        </div>
        <div class="reader-actions">
          ${copyButton(`data-copy-text="${index}"`, t("Copy text", "复制全文"), title)}
          ${textDownload(index, title)}
          ${item.markdown === true ? textDownload(index, title, true) : ""}
        </div>
      </div>
      <header>
        <h1>${title}</h1>
        ${meta ? `<div class="reader-meta">${meta}</div>` : ""}
        ${tagButtons(tags)}
        ${shareControls(index)}
        ${resourceMetadata(item)}
      </header>
      <div class="text-body" dir="auto" lang="${locale}"></div>
    </article>`;
  }

  const textLimit = 256 * 1024;
  const localMarkdown = item => location.protocol === "file:" && typeof offlineMarkdown !== "undefined"
    && typeof offlineMarkdown[item.file] === "string";

  function previewType({ item, file, format, mime }) {
    if (!file || !mime || (mime === "text/plain" && item.bytes > textLimit)) return "";
    const url = new URL(file, document.baseURI);
    if (preview && url.protocol === "blob:") return mime;
    if (!url.href.startsWith(new URL("assets/", document.baseURI).href)) return "";
    const generic = hasText(item.filename) && /\.download$/i.test(url.pathname);
    if (!generic && !url.pathname.toUpperCase().endsWith("." + format)) return "";
    if (url.protocol === "file:" && !/^(image|audio|video)\//.test(mime) && !localMarkdown(item)) return "";
    return mime;
  }

  function fileDownload({ file, name }, title) {
    if (!file) return "";
    const label = t("Download", "下载");
    const target = location.protocol === "file:" ? 'target="_blank" rel="noopener"' : "";
    return `<a class="file-download" href="${escape(file)}" download="${escape(name)}" ${target}
      aria-label="${label} · ${title}">${downloadIcon}<span>${label}</span></a>`;
  }

  function resourceIcon(type) {
    return `<span class="file-icon ${type}">${resourceTypes.icon(type)}</span>`;
  }

  function shareControls(index) {
    return !webSite || preview ? "" : resourceShare.controls(index, language);
  }

  function shareOptions(index) {
    const item = resources[index];
    const entry = resourceDetails(item, index);
    const origin = $('meta[name="editor-token"]') ? new URL("/preview/", siteRoot) : siteRoot;
    return { item, language, title: translated(item.title) || entry.name,
      url: new URL(resourceIds.path(item.id), origin).href,
      summary: translated(item.description) ||
        (item.kind === "text" ? textExcerpt(item) : [displayName(), entry.name].filter(Boolean).join(" · ")) };
  }

  function resourceRow(entry, detail = false) {
    const { item, index, name, category, type, format, tags, url } = entry;
    const text = item.kind === "text";
    const description = translated(item.description) || (text && textExcerpt(item));
    const title = escape(translated(item.title) || name || t("Untitled resource", "未命名资源"));
    const label = categoryLabel(category);
    const kind = type === "link" ? escape(name) : text || type === "markdown" || !format ? local(typeNames[type]) : escape(format);
    const updated = !detail && resourceTime(item.updatedAt, "updated");
    const info = [label !== title && label, kind, fileSize(item.bytes), !detail && versionBadge(item)].filter(Boolean).join(" · ")
      + (updated ? `<span class="date-separator"> · </span><span class="update-label">${t("Updated", "更新于")} ${updated}</span>` : "");
    const read = escape(routeAddress(routeFor(item)));
    const detailLink = `data-resource-detail="${index}" href="${read}"`;
    const link = `<a ${detailLink}>${title}</a>`;
    let actions = "";
    if (url) {
      const attrs = `href="${escape(url.href)}" target="_blank" rel="noopener noreferrer"`;
      actions = `<a class="resource-read resource-open" ${attrs} aria-label="${t("Open in a new tab", "在新标签页打开")} · ${title}">${t("Open", "访问")} ↗</a>`
        + copyButton(`data-copy-link="${index}"`, t("Copy external link", "复制外部链接"), title);
    } else if (text) {
      actions = `<a class="resource-read" ${detailLink} aria-label="${t("Read", "在线阅读")} · ${title}">${t("Read", "阅读")}${chevron}</a>`
        + copyButton(`data-copy-text="${index}"`, t("Copy text", "复制全文"), title) + textDownload(index, title);
    } else if (entry.file) {
      if (previewType(entry)) {
        const action = type === "pdf" ? t("Preview PDF", "在线预览")
          : type === "markdown" ? t("Read", "阅读") : t("Preview", "预览");
        actions = `<button type="button" class="resource-read" data-preview="${index}" aria-label="${action} · ${title}">${action}${chevron}</button>`;
      }
      actions += fileDownload(entry, title);
    }
    return `
      <article class="resource-item${text ? " is-text" : ""}${item.pinned ? " is-pinned" : ""}" data-type="${type}" data-index="${index}">
        ${resourceIcon(type)}
        <div class="resource-copy">
          ${detail ? `<h1>${pinLabel(item)}${title}</h1>` : `<h2>${pinLabel(item)}${link}</h2>`}
          ${description ? `<p>${escape(description)}</p>` : ""}
          ${info ? `<small>${info}</small>` : ""}
          ${tagButtons(tags)}
        </div>
        <div class="text-actions">${actions}${shareControls(index)}</div>
      </article>`;
  }

  function resourceList() {
    if (!resources.length) return `<p class="empty">${t("No resources yet.", "暂无资源。")}</p>`;
    const entries = resources.map(resourceDetails).sort((a, b) => pinnedFirst(a.item, b.item));
    const { sidebar, controls } = resourceControls(entries);
    return `<div class="library${sidebar ? "" : " compact"}${entries.length === 1 ? " single" : ""}">${sidebar}<div class="library-content">${controls}
      <div class="resource-list" data-view="${resourceView}">${entries.map(entry => resourceRow(entry)).join("")}</div>
    </div></div>`;
  }

  // Keep attachments inert, even when served as generic downloads by the editor.
  async function previewFile(index, record = true) {
    const entry = resourceDetails(resources[index], index);
    const mime = previewType(entry);
    if (!mime) return;
    if (entry.type === "pdf" && typeof pdfReader !== "undefined") {
      // Leave the library mounted. Browser Back dismisses just this sheet.
      if (record && !embedded) history.pushState({ ...history.state, pdfPreview: index }, "");
      const dialog = pdfReader.open({
        url: entry.file, filename: entry.name, title: translated(entry.item.title) || entry.name, language
      });
      dialog.dataset.index = index;
      if (!embedded) dialog.addEventListener("close", () => {
        if (history.state?.pdfPreview === index) history.back();
      }, { once: true });
      return;
    }
    const title = escape(translated(entry.item.title) || entry.name);
    const dialog = document.createElement("dialog");
    dialog.className = "file-preview";
    dialog.setAttribute("aria-labelledby", "preview-title");
    dialog.innerHTML = `<div class="preview-bar">
      <h2 id="preview-title">${title}</h2>
      ${mime === "text/plain" ? copyButton("data-copy-preview hidden", t("Copy text", "复制全文"), title) : ""}
      ${fileDownload(entry, title)}
      <button type="button" class="preview-close" aria-label="${t("Close", "关闭")}" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div><div class="preview-content" role="status">${t("Loading…", "正在加载…")}</div>`;
    const content = dialog.querySelector(".preview-content");
    const controller = new AbortController();
    let objectURL;
    dialog.querySelector(".preview-close").onclick = () => dialog.close();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    dialog.onclose = () => {
      controller.abort();
      content.querySelector("audio, video")?.pause();
      if (objectURL) URL.revokeObjectURL(objectURL);
      dialog.remove();
    };
    document.body.append(dialog);
    dialog.showModal();
    function unavailable() {
      content.textContent = t("Preview unavailable. Download the file to open it.",
        "暂时无法预览，请下载后查看。");
    }
    if (entry.type === "pdf") return unavailable();
    try {
      let source = entry.file;
      if (location.protocol !== "file:" || localMarkdown(entry.item)) {
        const response = localMarkdown(entry.item) ? new Response(offlineMarkdown[entry.item.file])
          : await fetch(entry.file, { signal: controller.signal, redirect: "error" });
        if (!response.ok) return unavailable();
        const limit = mime === "text/plain" ? textLimit : 50 * 1024 * 1024;
        const stream = response.body.getReader();
        const chunks = [];
        let length = 0;
        while (true) {
          const { done, value } = await stream.read();
          if (done) break;
          length += value.byteLength;
          if (length > limit) {
            await stream.cancel();
            return unavailable();
          }
          chunks.push(value);
        }
        const blob = new Blob(chunks, { type: mime });
        if (mime === "text/plain") {
          const sourceText = await blob.text();
          if (!dialog.open) return;
          const markdown = entry.type === "markdown";
          const view = document.createElement(markdown ? "article" : "pre");
          view.tabIndex = 0;
          if (markdown) {
            view.className = "markdown-body";
            view.append(resourceTypes.markdown(sourceText));
          } else {
            view.textContent = sourceText;
          }
          content.removeAttribute("role");
          content.replaceChildren(view);
          const copy = dialog.querySelector("[data-copy-preview]");
          copy.hidden = false;
          copy.onclick = () => copyResource(copy, sourceText);
          return;
        }
        if (!dialog.open) return;
        objectURL = URL.createObjectURL(blob);
        source = objectURL;
      }
      const media = document.createElement({ image: "img", audio: "audio", video: "video" }[entry.type]);
      media.title = translated(entry.item.title) || entry.name;
      if (entry.type === "image") media.alt = media.title;
      if (entry.type === "audio" || entry.type === "video") {
        media.controls = true;
        media.preload = "metadata";
        if (entry.type === "video") media.playsInline = true;
      }
      media.onerror = unavailable;
      media.src = source;
      content.replaceChildren(media);
    } catch {
      if (dialog.open) unavailable();
    }
  }

  const pages = {
    home: { en: "Home", zh: "首页", render: home },
    news: { en: "News", zh: "新闻", render: news },
    research: { en: "Research", zh: "研究", render: research },
    teaching: { en: "Teaching", zh: "教学", render: courses },
    students: { en: "Students", zh: "学生", render: students },
    resources: { en: "Resources", zh: "资源", render: resourceList }
  };

  // Only entries created by this document may trigger a browser Back. Embedded
  // previews navigate in memory so their clicks never move the editor's history.
  const embedded = Boolean(preview) || window.top !== window;
  const visits = new Map();
  let currentVisit;
  const backButton = document.createElement("button");
  backButton.id = "page-back";
  backButton.type = "button";
  backButton.innerHTML = chevron;
  $(".topbar nav").prepend(backButton);

  function pageRoute(route) {
    if (hiddenPages.has(route.split("/")[0])) return "home";
    return Object.hasOwn(pages, route) || /^(news|resources)\//.test(route) ? route : "home";
  }

  function backRoute() {
    const { previous, route } = currentVisit;
    if (previous) return previous.route;
    if (route === "home") return "";
    return route.includes("/") ? route.split("/")[0] : "home";
  }

  function updateBackButton() {
    const route = backRoute();
    backButton.hidden = !route;
    backButton.classList.toggle("resource-back", currentVisit.route.startsWith("resources/"));
    backButton.classList.toggle("news-back", currentVisit.route.startsWith("news/"));
    if (!route) return;
    const target = pages[route]?.[language] ||
      (route.startsWith("news/") ? t("post", "文章") : t("resource", "资料"));
    backButton.title = t("Back to ", "返回") + target;
    backButton.setAttribute("aria-label", backButton.title);
  }

  function saveView(link) {
    const { route } = currentVisit;
    const anchor = route === "resources" && link?.closest("[data-resource-detail]");
    currentVisit.view = {
      y: window.scrollY,
      anchor: anchor && { index: anchor.dataset.resourceDetail, read: anchor.classList.contains("resource-read"),
        top: anchor.getBoundingClientRect().top, height: window.innerHeight },
      focus: link && main.contains(link) ? [...main.querySelectorAll('a[href^="#"], a[data-resource-detail]')].indexOf(link) : -1,
      open: [...main.querySelectorAll("details")].map(el => el.open),
      papers: route === "research" && { ...paperFilters },
      library: route === "resources" && { ...resourceFilters, tags: [...resourceFilters.tags] },
      news: route === "news" && newsFilter
    };
  }

  function showVisit(visit, link) {
    const initial = !currentVisit;
    if (!initial && visit !== currentVisit) saveView(link);
    currentVisit = visit;
    const view = visit.view;
    if (view?.papers) Object.assign(paperFilters, view.papers);
    if (view?.library) Object.assign(resourceFilters, view.library, { tags: [...view.library.tags] });
    if (view?.news) newsFilter = view.news;
    closeMenu();
    render();
    if (initial) return;
    if (view) main.querySelectorAll("details").forEach((el, i) => { el.open = view.open[i]; });
    const focus = view?.anchor
      ? main.querySelector(`${view.anchor.read ? ".resource-read" : "h2 a"}[data-resource-detail="${view.anchor.index}"]`)
      : view?.focus >= 0 && main.querySelectorAll('a[href^="#"], a[data-resource-detail]')[view.focus];
    // A rotation, language change or style switch can change the number of
    // cards per row. Keep the opened link at its former place in the viewport.
    let y = view?.y || 0;
    if (view?.anchor && focus && !focus.closest("[hidden]")) {
      const previous = view.anchor.top;
      const top = view.anchor.height === window.innerHeight ? previous
        : Math.max($(".topbar").offsetHeight + 12, Math.min(previous, window.innerHeight - 72));
      y = window.scrollY + focus.getBoundingClientRect().top - top;
    }
    window.scrollTo(0, y);
    (focus || main).focus({ preventScroll: true });
  }

  function navigate(route, link, replace = false) {
    const destination = pageRoute(route);
    if (currentVisit?.route === destination && !replace) return;
    const visit = { route: destination, previous: replace ? null : currentVisit };
    if (!embedded) {
      const id = performance.timeOrigin + "-" + visits.size;
      const state = { ...history.state, homepageVisit: id };
      delete state.pdfPreview;
      const address = routeAddress(destination);
      if (replace) {
        const keepURL = destination === route && !location.hash && destination === "home";
        history.replaceState(state, "", keepURL ? location.href : address);
      } else {
        history.pushState(state, "", address);
      }
      visits.set(id, visit);
    }
    showVisit(visit, link);
  }

  function goBack() {
    const previous = currentVisit.previous;
    if (!previous) {
      // Update the same entry so browser Forward still points back to this parent.
      const route = backRoute();
      if (!route) return;
      if (!embedded) history.replaceState(history.state, "", routeAddress(route));
      currentVisit.route = route;
      currentVisit.view = null;
      showVisit(currentVisit);
    } else if (embedded) {
      showVisit(previous);
    } else if (visits.get(history.state?.homepageVisit) === currentVisit) {
      backButton.disabled = true;
      history.back();
    }
  }
  backButton.addEventListener("click", goBack);

  // Switching layouts in place keeps filters, expanded articles and reader state intact.
  function setPageStyle() {
    const classic = pageStyle === "classic";
    root.dataset.style = pageStyle;
    styleGroup.setAttribute("aria-label", t("Page style", "页面风格"));
    for (const button of styleGroup.querySelectorAll("button")) {
      const choice = button.dataset.styleChoice;
      button.title = choice === "classic" ? t("Classic", "经典") : t("Modern", "简洁");
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", String(choice === pageStyle));
    }
    $(".brand").hidden = classic && !!$(".profile");
  }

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
    $(".file-preview")?.close();
    $(".share-dialog")?.close();
    const route = currentVisit.route;
    const isPost = route.startsWith("news/");
    const post = isPost && newsItems.find(item => "news/" + encodeURIComponent(item.id) === route);
    const isReader = route.startsWith("resources/");
    const note = isReader && resourcesByRoute.get(route);
    const key = isPost ? "news" : isReader ? "resources" : route;
    const page = Object.hasOwn(pages, key) ? pages[key] : pages.home;
    const isHome = page === pages.home;
    const name = displayName();
    root.lang = t("en", "zh-CN");
    const detailTitle = translated((post || note)?.title) || (note && resourceDetails(note).name);
    document.title = isHome ? name : `${detailTitle || page[language]} | ${name}`;
    const description = note ? translated(note.description) || translated(note.text)
      : post ? translated(post.body) : textList(translated(profile.bio))[0];
    $('meta[name="description"]').content = (description || translated(profile.interests) || name)
      .replaceAll("**", "").slice(0, 170);

    $(".brand").innerHTML = nameHtml();
    updateBackButton();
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
    const order = page === pages.resources && !isReader && resources.length ? resourceOrder() : "";
    const heading = isHome ? "" : `<header class="page-heading"><h1>${local(page)}</h1>${download}${order}</header>`;
    main.innerHTML = isPost ? newsPost(post) : isReader ? resourcePage(note) : heading + page.render();
    setPageStyle();
    if (note?.kind === "text") {
      renderResourceText($(".text-body"), note);
      sizeReader();
    }
    // Typeset historical Markdown only when the reader opens that version.
    for (const details of main.querySelectorAll("[data-history-index]")) {
      details.addEventListener("toggle", () => {
        const body = details.querySelector(".version-text");
        if (details.open && !body.hasChildNodes()) renderResourceText(body, note.history[details.dataset.historyIndex]);
      });
    }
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
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const detail = event.target.closest("a[data-resource-detail]");
    if (detail) {
      event.preventDefault();
      return navigate(routeFor(resources[detail.dataset.resourceDetail]), detail);
    }
    const link = event.target.closest('a[href^="#"]:not([target]):not([download])');
    if (!link) return;
    event.preventDefault();
    if (link.hash === "#resources" && currentVisit.route.startsWith("resources/") &&
        currentVisit.previous?.route === "resources") return goBack();
    navigate(link.getAttribute("href").slice(1), link);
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

  styleGroup.addEventListener("click", event => {
    const button = event.target.closest("[data-style-choice]");
    if (!button || button.dataset.styleChoice === pageStyle) return;
    pageStyle = button.dataset.styleChoice;
    preference("homepage.style", pageStyle);
    setPageStyle();
    progress();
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
    const tag = event.target.closest(":is(.text-resource, .file-resource) [data-tag]");
    if (tag) {
      toggleTag(tag.dataset.tag);
      if (!currentVisit.previous || currentVisit.previous.route === "resources") {
        // Return to the list with the tag just picked, not its old selection.
        if (currentVisit.previous) currentVisit.previous.view = null;
        goBack();
      } else {
        navigate("resources");
      }
      return;
    }
    const attachment = event.target.closest("[data-preview]");
    if (attachment) return previewFile(Number(attachment.dataset.preview));
    const share = event.target.closest("[data-copy-resource], [data-share]");
    if (share) {
      const options = shareOptions(Number(share.dataset.copyResource ?? share.dataset.share));
      return share.hasAttribute("data-share") ? resourceShare.open(options) : resourceShare.copy(share, options);
    }
    const copy = event.target.closest(".copy-resource");
    if (copy) {
      const { copyText, copyLink } = copy.dataset;
      const item = resources[copyText ?? copyLink];
      if (item.kind === "text") return copyResource(copy, translated(item.text));
      if (item.kind === "link") return copyResource(copy, resourceTypes.webURL(item.url)?.href);
      return;
    }
    const font = event.target.closest("[data-font]");
    if (font) {
      readerSize += Number(font.dataset.font);
      preference("homepage.readerSize", readerSize);
      sizeReader();
      return;
    }
    const email = event.target.closest(".copy-email");
    if (email) {
      const address = $(".mail span");
      const result = email.querySelector("[role=status]");
      try {
        await navigator.clipboard.writeText(address.textContent);
        result.textContent = t("Copied", "已复制");
      } catch {
        window.getSelection()?.selectAllChildren(address);
        result.textContent = t("Selected", "已选中");
      }
      setTimeout(() => { result.textContent = ""; }, 1800);
      return;
    }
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
    const download = event.target.closest("[data-download-text], [data-download-md]");
    if (download) {
      const item = resources[download.dataset.downloadText ?? download.dataset.downloadMd];
      const markdown = download.hasAttribute("data-download-md");
      if (item?.kind === "text") downloadText(translated(item.text), textFilename(item, markdown),
        markdown ? "text/markdown" : "text/plain");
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
  if (!embedded) {
    history.scrollRestoration = "manual";
    const restore = () => {
      backButton.disabled = false;
      const visit = visits.get(history.state?.homepageVisit);
      const route = locationRoute();
      const reader = $("dialog.pdf-reader[open]");
      const index = history.state?.pdfPreview;
      if (reader && Number(reader.dataset.index) !== index) reader.close();
      if (!visit || visit.route !== route) navigate(route, null, true);
      else if (visit !== currentVisit) showVisit(visit);
      else if (!reader && Number.isInteger(index) && resources[index] &&
          resourceTypes.describe(resources[index]).type === "pdf") previewFile(index, false);
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
  }
  window.addEventListener("scroll", progress, { passive: true });
  new ResizeObserver(progress).observe(main);
  navigate(locationRoute(), null, true);
})(resources.filter(item => item.status === undefined || item.status === "published"));
