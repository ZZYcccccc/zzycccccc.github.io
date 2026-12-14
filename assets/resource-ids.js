// Shared by the site, editor and exporter. Persist these IDs on the next
// resource save. Only legacy attachments ever need the file-based fallback.
const resourceIds = (() => {
  function fingerprint(text) {
    // Non-secret path fingerprint, never a credential or an access check.
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
      b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b) ^ (a >>> 13);
    }
    return [a, b].map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  function ensure(rows, source = row => row.file) {
    const taken = new Set(rows.map(item => item?.id));
    for (const row of rows) {
      if (!row || row.id !== undefined || row.kind === "link" || row.kind === "text") continue;
      const path = source(row);
      if (typeof path !== "string" || !path) continue;
      const key = "legacy-" + fingerprint(path);
      let id = key;
      for (let i = 2; taken.has(id); i++) id = key + "-" + i;
      row.id = id;
      taken.add(id);
    }
    return rows;
  }

  // Preserve manually assigned IDs in old hash links, even if they cannot
  // be used as a filename on Windows or on a case-insensitive volume.
  function slug(id) {
    return /^[a-z0-9][a-z0-9_-]{0,95}$/.test(id) && !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(id)
      ? id : "~" + fingerprint(id);
  }
  const path = id => "r/" + slug(id) + ".html";
  const validPage = path => /^r\/(?:[a-z0-9][a-z0-9_-]{0,95}|~[a-f0-9]{16})\.html$/.test(path);
  return { ensure, slug, path, validPage };
})();

if (typeof module !== "undefined") module.exports = resourceIds;
else if (typeof resources !== "undefined") resourceIds.ensure(resources);
