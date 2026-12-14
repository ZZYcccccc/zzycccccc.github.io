// Shared by the public resource library, the editor and its embedded preview.
const pdfReader = (() => {
  "use strict";
  const base = new URL(".", document.currentScript.src);
  const asset = name => new URL(name, base).href;
  const icons = {
    close: "m15 5-7 7 7 7",
    prev: "m14 6-6 6 6 6", next: "m10 6 6 6-6 6",
    out: "M5 12h14", in: "M5 12h14M12 5v14",
    fit: "M3 4v16M21 4v16M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3",
    full: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
    exit: "M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5",
    find: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    "prev-match": "m6 15 6-6 6 6", "next-match": "m6 9 6 6 6-6"
  };
  const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[key] + '"/></svg>';

  // PDF.js asks for individual CMaps, standard fonts or decoders on demand.
  // Fetch each group once per reader. No document data goes to a third party.
  class BinaryData {
    cache = new Map();
    async fetch({ kind, filename }) {
      const group = { cMapUrl: "cmaps", standardFontDataUrl: "standard_fonts", wasmUrl: "wasm" }[kind];
      if (!group) throw Error("Unknown PDF data group");
      if (!this.cache.has(group)) {
        this.cache.set(group, fetch(asset("pdfjs/" + group + ".bin")).then(response => {
          if (!response.ok) throw Error("Missing PDF data");
          return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
        }));
      }
      const pack = await this.cache.get(group);
      if (!Object.hasOwn(pack, filename)) throw Error("Missing PDF data file");
      return Uint8Array.from(atob(pack[filename]), c => c.charCodeAt(0));
    }
  }

  async function readFile(url, signal) {
    const response = await fetch(url, { signal, redirect: "error" });
    if (!response.ok) throw Error("Missing PDF");
    const limit = 50 * 1024 * 1024;
    let size = 0;
    const stream = response.body.getReader();
    const chunks = [];
    while (true) {
      const { value, done } = await stream.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await stream.cancel();
        throw Error("PDF too large");
      }
      chunks.push(value);
    }
    const file = new Blob(chunks);
    if (!(await file.slice(0, 1024).text()).includes("%PDF-")) throw Error("Invalid PDF");
    return new Uint8Array(await file.arrayBuffer());
  }

  function open({ url, filename, title, language }) {
    const t = (en, zh) => language === "zh" ? zh : en;
    const dialog = document.createElement("dialog");
    dialog.className = "pdf-reader";
    dialog.setAttribute("aria-labelledby", "pdf-title");
    const button = (key, label) => `<button type="button" data-action="${key}"
      aria-label="${label}" title="${label}">${icon(key)}</button>`;
    const download = t("Download original", "下载原文件");
    const findLabel = t("Find in PDF", "搜索 PDF 文字");
    const fitLabel = t("Fit to width", "适应宽度");
    dialog.innerHTML = `<div class="pdf-shell">
      <div class="pdf-header">
        ${button("close", t("Back", "返回"))}
        <strong id="pdf-title" dir="auto"></strong>
        ${button("find", findLabel)}
        <a class="file-download" aria-label="${download}" title="${download}">${icon("download")}</a>
        ${button("full", t("Full screen", "全屏阅读"))}
      </div>
      <div class="pdf-search" hidden>
        <input type="search" data-search placeholder="${findLabel}" aria-label="${findLabel}"
          maxlength="180" autocomplete="off" spellcheck="false">
        <span data-results role="status"></span>
        ${button("prev-match", t("Previous match", "上一个结果"))}
        ${button("next-match", t("Next match", "下一个结果"))}
      </div>
      <div class="pdf-controls">
        <div class="pdf-group">
          ${button("prev", t("Previous page", "上一页"))}
          <input type="text" data-page inputmode="numeric" enterkeyhint="go" autocomplete="off"
            aria-label="${t("Page number", "页码")}">
          <span class="pdf-total">/ <span data-count>–</span></span>
          ${button("next", t("Next page", "下一页"))}
        </div>
        <div class="pdf-group">
          ${button("out", t("Zoom out", "缩小"))}
          <span data-zoom>–</span>
          ${button("in", t("Zoom in", "放大"))}
          ${button("fit", fitLabel)}
        </div>
      </div>
      <div class="pdf-stage" tabindex="0" role="region" aria-label="${t("PDF document", "PDF 文档")}">
        <div class="pdf-sheet" hidden></div>
        <div class="pdf-message" role="status">${t("Loading PDF…", "正在加载 PDF…")}</div>
        <div class="pdf-message" data-error hidden role="alert">
          <strong></strong>
          <a class="file-download">${icon("download")}${download}</a>
        </div>
      </div>
    </div>`;

    const $ = selector => dialog.querySelector(selector);
    const action = name => $('button[data-action="' + name + '"]');
    const shell = $(".pdf-shell");
    const stage = $(".pdf-stage");
    const sheet = $(".pdf-sheet");
    const status = $('[role="status"].pdf-message');
    const pageInput = $("[data-page]");
    const search = $("[data-search]");
    const results = $("[data-results]");
    const error = $("[data-error]");
    const opener = document.activeElement;
    const controller = new AbortController();
    const { signal } = controller;
    $("#pdf-title").textContent = title || filename;
    $("#pdf-title").title = title || filename;
    for (const a of dialog.querySelectorAll("a.file-download")) {
      a.href = url;
      a.download = filename;
    }
    action("close").autofocus = true;
    action("find").setAttribute("aria-expanded", "false");
    let engine, searchApi, loading, pdf, renderTask, textTask;
    let page = 1, zoom = 1, generation = 0, resizeTimer;
    let searchId = 0, searchTimer, matches = [], current = -1, spans = [], drawnPage = 0;
    let pendingReveal = false, scanning = false;
    const index = new Map();
    const maxMatches = 1000;
    const minZoom = .5, maxZoom = 4;
    const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

    function controls() {
      pageInput.disabled = !pdf;
      pageInput.value = pdf ? page : "";
      $("[data-count]").textContent = pdf?.numPages || "–";
      action("prev").disabled = !pdf || page === 1;
      action("next").disabled = !pdf || page === pdf.numPages;
      action("fit").disabled = action("find").disabled = !pdf;
      action("fit").setAttribute("aria-pressed", String(zoom === 1));
      action("in").disabled = !pdf || zoom >= maxZoom;
      action("out").disabled = !pdf || zoom <= minZoom;
      $("[data-zoom]").textContent = pdf ? Math.round(zoom * 100) + "%" : "–";
    }

    function unavailable(reason) {
      if (!dialog.open) return;
      status.hidden = sheet.hidden = true;
      error.hidden = false;
      $("[data-error] strong").textContent = reason?.name === "PasswordException"
        ? t("This PDF requires a password. Download it to open it.", "这份 PDF 需要密码，请下载后打开。")
        : t("Preview unavailable. Download the PDF to read it.", "无法预览这份 PDF，请下载后阅读。");
    }

    // Keep just one page in the DOM. Cancel stale renders when flipping or resizing.
    async function draw(reset = false) {
      if (!pdf || !dialog.open) return;
      const id = ++generation;
      const number = page;
      renderTask?.cancel();
      textTask?.cancel();
      controls();
      error.hidden = true;
      if (drawnPage !== number) {
        sheet.hidden = true;
        status.hidden = false;
      }
      stage.setAttribute("aria-busy", "true");
      const stale = () => id !== generation || !dialog.open;
      try {
        const source = await pdf.getPage(number);
        if (stale()) return;
        const natural = source.getViewport({ scale: 1 });
        const width = Math.max(1, stage.clientWidth - 2 * parseFloat(getComputedStyle(stage).paddingLeft));
        const viewport = source.getViewport({ scale: width * zoom / natural.width });
        const ratio = Math.min(devicePixelRatio || 1, 4096 / Math.max(viewport.width, viewport.height),
          Math.sqrt(8000000 / (viewport.width * viewport.height)));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
        canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
        canvas.setAttribute("aria-label", t("Page ", "第 ") + number + t(" of ", " 页，共 ") + pdf.numPages + t("", " 页"));
        const text = document.createElement("div");
        text.className = "pdf-text";
        text.style.setProperty("--total-scale-factor", viewport.scale * viewport.userUnit);
        const task = renderTask = source.render({
          canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0],
          annotationMode: engine.AnnotationMode.DISABLE
        });
        await task.promise;
        if (stale()) return;
        const previousHeight = sheet.offsetHeight;
        const horizontal = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
        const vertical = previousHeight ? stage.scrollTop / previousHeight : 0;
        sheet.style.width = viewport.width + "px";
        sheet.style.height = viewport.height + "px";
        sheet.replaceChildren(canvas, text);
        sheet.hidden = false;
        status.hidden = true;
        stage.scrollTop = reset ? 0 : vertical * viewport.height;
        stage.scrollLeft = reset ? 0 : horizontal * stage.scrollWidth - stage.clientWidth / 2;
        drawnPage = number;
        spans = [];
        // Text extraction is optional. A scanned or malformed text layer must
        // never cover up a page whose graphics have already rendered.
        try {
          const data = await source.getTextContent();
          if (stale()) return;
          const layer = textTask = new engine.TextLayer({ textContentSource: data, container: text, viewport });
          await layer.render();
          if (stale()) return;
          spans = layer.textDivs;
          highlight();
        } catch { /* Image-only page */ }
        if (!stale()) source.cleanup();
      } catch (reason) {
        if (!stale()) unavailable(reason);
      } finally {
        if (!stale()) stage.removeAttribute("aria-busy");
      }
    }

    function go(number, reveal = false) {
      if (!pdf) return;
      pendingReveal = reveal;
      const next = clamp(number, 1, pdf.numPages);
      pageInput.value = next;
      if (next !== page || !error.hidden) {
        page = next;
        draw(true);
      } else if (reveal) highlight();
    }

    function changeZoom(step) {
      zoom = step ? clamp(zoom + step, minZoom, maxZoom) : 1;
      draw();
    }

    function highlight() {
      if (drawnPage !== page) return;
      for (const span of new Set([...sheet.querySelectorAll("mark")].map(mark => mark.parentNode))) {
        span.textContent = span.textContent;
      }
      // Work backwards so earlier UTF-16 offsets stay valid within a text run.
      for (let i = matches.length - 1; i >= 0; i--) {
        const match = matches[i];
        if (match.page !== page) continue;
        for (const { item, start, end } of match.parts) {
          const node = spans[item]?.firstChild;
          if (!node || node.nodeType !== Node.TEXT_NODE || node.length < end) continue;
          node.splitText(end);
          const part = node.splitText(start);
          const mark = document.createElement("mark");
          mark.className = "pdf-hit" + (i === current ? " current" : "");
          part.replaceWith(mark);
          mark.append(part);
        }
      }
      const first = $(".pdf-hit.current");
      if (pendingReveal && first && !sheet.hidden) {
        first.scrollIntoView({ block: "center", inline: "nearest" });
        pendingReveal = false;
      }
    }

    function resultCount() {
      const suffix = matches.length === maxMatches ? "+" : scanning ? "…" : "";
      results.textContent = (current + 1) + " / " + matches.length + suffix;
      action("prev-match").disabled = action("next-match").disabled = !matches.length;
    }

    function showResult(n) {
      if (!matches.length) return;
      current = (n + matches.length) % matches.length;
      resultCount();
      go(matches[current].page, true);
    }

    async function runSearch(id, query) {
      let available = false, incomplete = false;
      scanning = true;
      const stale = () => !dialog.open || id !== searchId;
      for (let n = 1; n <= pdf.numPages && matches.length < maxMatches; n++) {
        if (stale()) return;
        const count = matches.length;
        try {
          if (!index.has(n)) {
            const source = await pdf.getPage(n);
            const data = await source.getTextContent();
            if (stale()) return;
            if (index.size >= 200) index.delete(index.keys().next().value);
            index.set(n, searchApi.indexText(data.items));
            if (n !== page) source.cleanup();
          }
          const data = index.get(n);
          if (data.text) available = true;
          const hits = searchApi.findMatches(data, query, maxMatches - matches.length);
          for (const parts of hits) matches.push({ page: n, parts });
        } catch {
          incomplete = true;
        }
        if (stale()) return;
        if (matches.length && current === -1) showResult(0);
        else if (matches.length > count) resultCount();
        if (n % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (stale()) return;
      scanning = false;
      if (matches.length) {
        resultCount();
      } else {
        results.textContent = incomplete ? t("Search unavailable", "无法搜索")
          : available ? t("No results", "未找到") : t("No text layer", "无可搜索文字");
      }
    }

    function lookup() {
      const id = ++searchId;
      clearTimeout(searchTimer);
      matches = [];
      current = -1;
      pendingReveal = scanning = false;
      highlight();
      action("prev-match").disabled = action("next-match").disabled = true;
      const query = search.value.trim();
      results.textContent = query ? t("Searching…", "搜索中…") : "";
      if (query) searchTimer = setTimeout(() => runSearch(id, query), 180);
    }
    function showSearch(show) {
      $(".pdf-search").hidden = !show;
      action("find").setAttribute("aria-expanded", String(show));
      if (show) {
        search.focus();
        search.select();
      } else {
        search.value = "";
        lookup();
        action("find").focus();
      }
    }
    function fullscreen(on) {
      dialog.classList.toggle("pdf-full", on);
      const button = action("full");
      button.title = on ? t("Exit full screen", "退出全屏") : t("Full screen", "全屏阅读");
      button.setAttribute("aria-label", button.title);
      button.innerHTML = icon(on ? "exit" : "full");
    }
    async function toggleFullscreen() {
      const enter = !dialog.classList.contains("pdf-full");
      fullscreen(enter);
      // A dialog itself cannot enter native fullscreen. Older mobile browsers
      // still get an edge-to-edge reader when the API isn't available.
      try {
        if (enter && document.fullscreenEnabled) await shell.requestFullscreen();
        if (!enter && document.fullscreenElement === shell) await document.exitFullscreen();
      } catch { /* Use the viewport-filling layout. */ }
    }
    document.addEventListener("fullscreenchange", () => {
      fullscreen(document.fullscreenElement === shell);
    }, { signal });

    const jump = () => go(/^\d+$/.test(pageInput.value.trim()) ? Number(pageInput.value) : page);
    pageInput.onfocus = () => pageInput.select();
    pageInput.onchange = jump;
    search.oninput = lookup;
    const actions = {
      close: () => dialog.close(),
      prev: () => go(page - 1), next: () => go(page + 1),
      in: () => changeZoom(.25), out: () => changeZoom(-.25), fit: () => changeZoom(0),
      full: toggleFullscreen, find: () => showSearch($(".pdf-search").hidden),
      "prev-match": () => showResult(current - 1), "next-match": () => showResult(current + 1)
    };
    for (const [key, handler] of Object.entries(actions)) action(key).onclick = handler;
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
    dialog.onkeydown = event => {
      if (event.isComposing || !pdf) return;
      const key = event.key;
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "f") {
        event.preventDefault();
        return showSearch(true);
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target === search) {
        if (key === "Enter") {
          event.preventDefault();
          showResult(current + (event.shiftKey ? -1 : 1));
        }
        return;
      }
      if (event.target === pageInput) {
        if (key === "Enter") {
          event.preventDefault();
          jump();
          stage.focus({ preventScroll: true });
        }
        return;
      }
      const commands = { ArrowLeft: "prev", ArrowRight: "next", PageUp: "prev", PageDown: "next",
        "+": "in", "=": "in", "-": "out", "0": "fit" };
      if (Object.hasOwn(commands, key)) {
        event.preventDefault();
        action(commands[key]).click();
      }
    };
    let lastWidth;
    const observer = new ResizeObserver(() => {
      if (lastWidth === stage.clientWidth) return;
      lastWidth = stage.clientWidth;
      clearTimeout(resizeTimer);
      if (pdf) resizeTimer = setTimeout(() => draw(), 90);
    });
    dialog.onclose = () => {
      controller.abort();
      observer.disconnect();
      clearTimeout(searchTimer);
      clearTimeout(resizeTimer);
      renderTask?.cancel();
      textTask?.cancel();
      loading?.destroy().catch(() => {});
      index.clear();
      dialog.remove();
      if (opener?.isConnected && !document.querySelector("dialog[open]")) opener.focus({ preventScroll: true });
    };

    async function load() {
      try {
        const [lib, finder, data] = await Promise.all([
          import(asset("pdfjs/pdf.min.js")), import(asset("pdf-search.js")), readFile(url, signal)
        ]);
        if (!dialog.open) return;
        engine = lib;
        searchApi = finder;
        lib.GlobalWorkerOptions.workerSrc = asset("pdfjs/pdf.worker.min.js");
        loading = lib.getDocument({
          data, isEvalSupported: false, enableXfa: false, useWorkerFetch: false,
          BinaryDataFactory: BinaryData, canvasMaxAreaInBytes: 32 * 1024 * 1024
        });
        pdf = await loading.promise;
        if (dialog.open) draw(true);
      } catch (reason) {
        unavailable(reason);
      }
    }

    controls();
    lookup();
    document.body.append(dialog);
    dialog.showModal();
    observer.observe(stage);
    load();
    return dialog;
  }
  return { open };
})();
