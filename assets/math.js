// Markdown extensions run before emphasis and escapes consume TeX delimiters.
// Marked still owns surrounding code spans, fenced blocks, links and tables.
const resourceMath = (() => {
  "use strict";
  const base = typeof document !== "undefined" && document.currentScript?.src;
  let parser, loading;

  function formula(source) {
    if (source[0] !== "$") return;
    const display = source[1] === "$";
    const size = display ? 2 : 1;
    let end = size;
    for (; end < source.length; end++) {
      if (!display && source[end] === "\n") break;
      if (source[end] === "\\") {
        if (source[end + 1] !== "\n") end++;
        continue;
      }
      if (source[end] !== "$" || (display && source[end + 1] !== "$")) continue;
      const text = source.slice(size, end);
      // Keep prices like "$5 and $10" and ordinary currency prefixes intact.
      if (!display && (/\d/.test(source[end + 1] || "") || !text.trim() ||
          /^\s/.test(text) !== /\s$/.test(text))) return;
      return { type: "math", display, text, raw: source.slice(0, end + size) };
    }
    // Limit incomplete input to one line so later paragraphs still render.
    if (display || /^\$(?:\\[A-Za-z]|[a-zA-Z](?:[_^=+*/-]|$))/.test(source)) {
      const raw = source.split("\n", 1)[0];
      return { type: "math", display, raw, text: raw.slice(size), missing: true };
    }
  }

  function block(source) {
    const indent = /^ {0,3}(?=\$\$)/.exec(source);
    if (!indent) return;
    const token = formula(source.slice(indent[0].length));
    if (!token) return;
    const end = indent[0].length + token.raw.length;
    const boundary = /^[ \t]*(?:\n|$)/.exec(source.slice(end));
    if (!boundary) return;
    return { ...token, code: token.raw, raw: source.slice(0, end + boundary[0].length) };
  }

  function lexer(source) {
    parser ||= new marked.Marked({ gfm: true, breaks: false, extensions: [
      { name: "mathBlock", level: "block", start: src => src.search(/\n {0,3}\$\$/), tokenizer: block },
      { name: "math", level: "inline", start: src => src.indexOf("$"), tokenizer: formula }
    ] });
    return parser.lexer(source);
  }

  // Load both files only when typesetting a formula. Resolve against this script
  // so /r/, a project subdirectory and an unzipped file: site use the same copy.
  function load() {
    function asset(name) {
      const url = new URL("katex/katex.min." + name, base);
      const node = document.createElement(name === "css" ? "link" : "script");
      if (name === "css") { node.rel = "stylesheet"; node.href = url.href; }
      else node.src = url.href;
      return new Promise((resolve, reject) => {
        node.onload = resolve;
        node.onerror = reject;
        document.head.append(node);
      });
    }
    return loading ||= Promise.all([asset("css"), asset("js")]);
  }

  function options(displayMode) {
    return { displayMode, trust: false, strict: "ignore", throwOnError: true,
      maxSize: 20, maxExpand: 500, output: "htmlAndMathml" };
  }

  function reason(error, zh) {
    const raw = error.rawMessage || "";
    const at = Number.isInteger(error.position) ? error.position + 1 : null;
    let detail = raw;
    if (zh) {
      if (/^Undefined control sequence/.test(raw)) detail = "无法识别命令 " + raw.split(": ").pop();
      else if (/Double superscript/.test(raw)) detail = "上标重复，请用花括号分组";
      else if (/Double subscript/.test(raw)) detail = "下标重复，请用花括号分组";
      else if (/Expected '}'|expected '}'|Unexpected end of input/.test(raw)) detail = "请检查花括号和命令参数是否完整";
      else if (/\\end|\\begin/.test(raw)) detail = "请检查公式环境的起止名称是否一致";
      else if (/Too many expansions/.test(raw)) detail = "宏展开次数过多";
    }
    const position = at ? (zh ? "第 " + at + " 个字符" : "character " + at) : "";
    return [zh ? "公式语法错误" : "LaTeX error", position, detail.slice(0, 150)].filter(Boolean).join(" · ");
  }

  function render(token, { language } = {}) {
    const zh = (language || document.documentElement.lang).startsWith("zh");
    const source = token.code || token.raw;
    const label = zh ? "复制 LaTeX 源码" : "Copy LaTeX source";
    const host = document.createElement("span");
    host.className = "math-control " + (token.display ? "math-display" : "math-inline");
    host.dir = "ltr";
    host.tabIndex = 0;
    host.title = label;
    host.setAttribute("role", "button");
    host.setAttribute("aria-label", label + " · " + token.text.trim());
    const view = document.createElement("span");
    view.className = "math-view";
    view.textContent = source;
    const feedback = document.createElement("span");
    feedback.className = "math-feedback";
    feedback.setAttribute("role", "status");
    host.append(view, feedback);
    let timer;
    async function copy(event) {
      event.preventDefault();
      event.stopPropagation();
      const ok = await resourceTypes.copy(source);
      clearTimeout(timer);
      feedback.textContent = ok ? (zh ? "公式源码已复制" : "LaTeX copied")
        : (zh ? "复制受限，请手动复制" : "Select and copy manually");
      if (!ok) {
        const field = document.createElement("textarea");
        field.readOnly = true;
        field.value = source;
        field.className = "math-source";
        field.setAttribute("aria-label", label);
        field.onclick = event => event.stopPropagation();
        field.onblur = () => field.remove();
        host.append(field);
        field.focus();
        field.select();
      }
      timer = setTimeout(() => { feedback.textContent = ""; }, 1800);
    }
    host.onclick = copy;
    host.onkeydown = event => {
      if (event.target === host && !event.repeat && (event.key === "Enter" || event.key === " ")) copy(event);
    };
    function fail(message) {
      const note = document.createElement("span");
      note.className = "math-notice";
      note.textContent = message;
      const code = document.createElement("code");
      code.textContent = source;
      view.replaceChildren(code, note);
      host.classList.add("math-error");
      host.setAttribute("aria-label", message + " · " + label + " · " + source);
    }
    if (token.missing || !token.text.trim()) {
      const delimiter = token.display ? "$$" : "$";
      fail(token.missing ? (zh ? "公式缺少结束符 " : "Missing closing ") + delimiter
        : (zh ? "公式内容为空" : "Empty formula"));
    } else if (token.text.length > 16000) {
      fail(zh ? "公式过长，请拆分成多条公式" : "Formula too long. Split it into smaller formulas.");
    } else {
      load().then(() => {
        try {
          katex.render(token.text, view, options(token.display));
          host.classList.add("math-formula");
        } catch (error) { fail(reason(error, zh)); }
      }, () => fail(zh ? "无法加载公式组件，已显示源码" : "Math renderer unavailable. Showing source."));
    }
    return host;
  }
  return { lexer, render, options };
})();
if (typeof module !== "undefined") module.exports = resourceMath;
