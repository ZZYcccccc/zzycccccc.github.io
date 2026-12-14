// Shared by the public library, the local upload dialog and the full editor.
const resourceTypes = (() => {
  "use strict";

  // The original filename survives safe storage under a generated .download name.
  const media = {
    PNG: "image/png", JPG: "image/jpeg", JPEG: "image/jpeg", GIF: "image/gif",
    WEBP: "image/webp", AVIF: "image/avif", BMP: "image/bmp",
    MP3: "audio/mpeg", WAV: "audio/wav", OGG: "audio/ogg", OGA: "audio/ogg",
    M4A: "audio/mp4", AAC: "audio/aac", FLAC: "audio/flac", OPUS: "audio/ogg",
    MP4: "video/mp4", M4V: "video/mp4", MOV: "video/quicktime", WEBM: "video/webm", OGV: "video/ogg"
  };
  function describe(item) {
    if (item.kind === "link") return { type: "link", format: "LINK", mime: "" };
    if (item.kind === "text") return item.markdown === true
      ? { type: "markdown", format: "MD", mime: "text/plain" }
      : { type: "text", format: "TXT", mime: "text/plain" };
    const name = item.filename || item.file?.split(/[?#]/)[0] || "";
    const format = name.match(/\.([a-z0-9]{1,12})$/i)?.[1].toUpperCase() || "";
    const metadata = (type, mime = "") => ({ type, format, mime });
    if (Object.hasOwn(media, format)) return metadata(media[format].split("/")[0], media[format]);
    if (format === "PDF") return metadata("pdf", "application/pdf");
    if (/^(MD|MARKDOWN|MDOWN)$/.test(format)) return metadata("markdown", "text/plain");
    if (/^(CSV|TSV)$/.test(format)) return metadata("table", "text/plain");
    if (/^(XLSX?|ODS|NUMBERS)$/.test(format)) return metadata("table");
    if (/^(TXT|LOG)$/.test(format)) return metadata("document", "text/plain");
    if (/^(DOCX?|PPTX?|OD[PT]|RTF|EPUB|PAGES|KEY)$/.test(format)) return metadata("document");
    if (/^(ZIP|RAR|7Z|TAR|GZ|XZ|TGZ|BZ2)$/.test(format)) return metadata("archive");
    if (/^(PY|R|JL|M|DO|ADO|JAVA|KTS?|GO|RS|RB|PHP|SWIFT|C|CC|CPP|CS|H|HPP|F90|LUA|SCALA|DART|TSX?|JSX?|MJS|CJS|VUE|JSONL?|XML|HTML?|CSS|SQL|YA?ML|TOML|SH|BASH|ZSH|TEX|BIB|IPYNB)$/.test(format)) {
      return metadata("code", "text/plain");
    }
    return metadata("file");
  }

  function webURL(value) {
    if (typeof value !== "string") return null;
    const raw = value.trim();
    if (!/^https?:\/\/[^/?#]/i.test(raw) || /^https?:\/\/[^/?#]*@/i.test(raw)
        || /[\\\s\p{Cc}]/u.test(raw)) return null;
    try {
      const url = new URL(raw);
      return url.hostname && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  }

  async function copy(text) {
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Clipboard access can be unavailable in a local file or an embedded preview.
      const previous = document.activeElement;
      const field = document.createElement("textarea");
      field.value = text;
      field.readOnly = true;
      field.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0";
      (previous?.closest("dialog[open]") || document.querySelector("dialog[open]") || document.body).append(field);
      try {
        field.focus({ preventScroll: true });
        field.select();
        return document.execCommand("copy");
      } catch {
        return false;
      } finally {
        field.remove();
        previous?.focus({ preventScroll: true });
      }
    }
  }

  // Use Marked only as a tokenizer. Build known elements directly, keep raw HTML
  // as text and display remote images as links with no automatic network request.
  function markdown(source, options = {}) {
    const root = document.createDocumentFragment();
    const tags = { paragraph: "p", blockquote: "blockquote", list_item: "li",
      strong: "strong", em: "em", codespan: "code", del: "del", br: "br", hr: "hr" };
    function element(parent, name) {
      const node = document.createElement(name);
      parent.append(node);
      return node;
    }
    function render(parent, tokens, depth = 0) {
      if (depth > 48) throw new Error("Markdown nested too deeply");
      for (const token of tokens) {
        const { type, text, tokens: nested } = token;
        const children = node => nested ? render(node, nested, depth + 1) : node.append(text || "");
        if (type === "space" || type === "def") continue;
        if (type === "heading") children(element(parent, "h" + Math.min(6, token.depth + 1)));
        else if (type === "math") parent.append(options.excerpt ? text.trim() : resourceMath.render(token, options));
        else if (type === "code") element(element(parent, "pre"), "code").textContent = text;
        else if (type === "list") {
          const list = element(parent, token.ordered ? "ol" : "ul");
          if (token.ordered && token.start !== 1) list.start = token.start;
          render(list, token.items, depth + 1);
        } else if (type === "checkbox") {
          const box = element(parent, "input");
          box.type = "checkbox";
          box.checked = token.checked;
          box.disabled = true;
          parent.append(" ");
        } else if (type === "table") {
          const table = element(element(parent, "div"), "table");
          table.parentNode.className = "md-table";
          const row = (section, cells, name) => {
            const tr = element(section, "tr");
            for (const cell of cells) {
              const node = element(tr, name);
              if (cell.align) node.style.textAlign = cell.align;
              render(node, cell.tokens, depth + 1);
            }
          };
          row(element(table, "thead"), token.header, "th");
          const body = element(table, "tbody");
          for (const cells of token.rows) row(body, cells, "td");
        } else if (type === "link" || type === "image") {
          const url = webURL(token.href);
          if (!url) { children(parent); continue; }
          const a = element(parent, "a");
          a.href = url.href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          if (token.title) a.title = token.title;
          if (type === "image") a.append(text || url.hostname);
          else children(a);
        } else if (Object.hasOwn(tags, type)) children(element(parent, tags[type]));
        else if (type === "text") children(parent);
        else parent.append(text || token.raw || "");
      }
    }
    try {
      const math = source.includes("$") && typeof resourceMath !== "undefined";
      render(root, math ? resourceMath.lexer(source) : marked.lexer(source, { gfm: true, breaks: false }));
    } catch {
      root.replaceChildren();
      element(root, "pre").textContent = source;
    }
    return root;
  }
  return { describe, webURL, copy, markdown };
})();
if (typeof module !== "undefined") module.exports = resourceTypes;
