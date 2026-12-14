// Resource links and QR codes always point to the page, never the attachment.
const resourceShare = (() => {
  const icons = {
    link: "M9 15l6-6M7 10l-2 2a5 5 0 1 0 7 7l2-2m-4-10 2-2a5 5 0 1 1 7 7l-2 2",
    share: "M12 15V3m-4 4 4-4 4 4M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    close: "m6 6 12 12M6 18 18 6"
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  const timers = new WeakMap();
  function controls(index, language) {
    const zh = language === "zh";
    const copy = zh ? "复制分享链接" : "Copy share link";
    const share = zh ? "分享与二维码" : "Share and QR code";
    return `<span class="share-tools">
      <button type="button" data-copy-resource="${index}" title="${copy}" aria-label="${copy}">
        ${icon("link")}<span class="share-label">${copy}</span><span class="copy-feedback" role="status"></span>
      </button>
      <button type="button" data-share="${index}" aria-haspopup="dialog" title="${share}" aria-label="${share}">
        ${icon("share")}<span class="share-label">${share}</span>
      </button>
    </span>`;
  }

  async function copy(button, options) {
    const ok = await resourceTypes.copy(options.url);
    const feedback = button.querySelector(".copy-feedback");
    const zh = options.language === "zh";
    if (!ok) {
      const field = (button.closest("dialog") || open(options)).querySelector("input");
      field.focus();
      field.select();
      field.parentNode.querySelector("[role=status]").textContent = zh ? "请手动复制" : "Copy manually";
      return;
    }
    feedback.textContent = zh ? "链接已复制" : "Link copied";
    clearTimeout(timers.get(button));
    timers.set(button, setTimeout(() => { feedback.textContent = ""; }, 1800));
  }

  function open(options) {
    const { item, url, title, summary, language, hint } = options;
    const t = (en, zh) => language === "zh" ? zh : en;
    const dialog = document.createElement("dialog");
    const label = t("Share resource", "分享资源");
    const close = t("Close", "关闭");
    dialog.className = "share-dialog";
    dialog.setAttribute("aria-labelledby", "share-heading");
    dialog.innerHTML = `<div class="share-head">
      <strong id="share-heading">${label}</strong>
      <button type="button" data-close aria-label="${close}" autofocus>${icon("close")}</button>
    </div>
    <div class="share-card">
      <div class="share-qr"></div>
      <strong class="share-title" dir="auto"></strong>
      <p class="share-summary" dir="auto"></p>
    </div>
    <div class="share-url">
      <input readonly aria-label="${t("Share link", "分享链接")}">
      <button type="button" data-copy-resource>${icon("link")}${t("Copy link", "复制链接")}<span class="copy-feedback" role="status"></span></button>
    </div>
    <div class="share-options">
      <a download>${icon("download")}${t("Save QR code", "保存二维码")}</a>
      <button type="button" data-native hidden>${icon("share")}${t("Share…", "系统分享")}</button>
    </div>
    <p class="share-hint"></p>`;
    const $ = selector => dialog.querySelector(selector);
    $(".share-title").textContent = title;
    $(".share-summary").textContent = summary;
    $(".share-summary").hidden = !summary;
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname);
    $(".share-hint").textContent = hint || (local ? t("Local preview link. Publish before sharing with others.", "此链接仅供本机预览。对外分享请使用发布后的网址。") : "");
    $("input").value = url;
    $("input").onclick = () => $("input").select();
    $("[data-close]").onclick = () => dialog.close();
    $("[data-copy-resource]").onclick = event => copy(event.currentTarget, options);
    const save = $("a[download]");
    try {
      const canvas = resourceQR.canvas(url);
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", t("QR code for ", "资源二维码 · ") + title);
      $(".share-qr").append(canvas);
      save.href = canvas.toDataURL("image/png");
      save.download = "QR-" + resourceIds.slug(item.id) + ".png";
    } catch {
      $(".share-qr").textContent = t("QR code unavailable. Copy the link below.", "二维码暂不可用，可复制下方链接。");
      save.hidden = true;
    }
    const native = $("[data-native]");
    if (navigator.share) {
      native.hidden = false;
      native.onclick = async () => {
        try { await navigator.share({ title, text: summary || title, url }); }
        catch (error) {
          if (error.name !== "AbortError") $(".share-hint").textContent = t("Please copy the link instead.", "请使用复制链接。");
        }
      };
    }
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  return { controls, copy, open };
})();
