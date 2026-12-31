/* Text editor for the site. Works only on this computer, with: node scripts/serve.mjs
   On the public site it stops at the first line. The server marks what may be edited (data-edit) and saves it. */
(function () {
  if (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return;

  var meta = document.querySelector('meta[name="site-edit"]');
  var NOTE = 'site-edit-note';
  var editing = false;
  var saving = false;
  var before = {};

  var style = document.createElement('style');
  style.textContent = [
    '.site-edit-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:1000;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:10px;background:#3d2f24;color:#f6efe0;box-shadow:0 6px 20px rgba(0,0,0,.35);font:15px/1.35 system-ui,sans-serif}',
    '.site-edit-bar button{font:600 15px/1 system-ui,sans-serif;padding:8px 14px;border-radius:6px;border:1px solid #f6efe0;background:transparent;color:#f6efe0;cursor:pointer}',
    '.site-edit-bar button.main{background:#f6efe0;color:#3d2f24}',
    '.site-edit-bar button:disabled{opacity:.5;cursor:default}',
    '.site-edit-bar [hidden]{display:none}',
    '.site-editing [data-edit]{outline:1px dashed rgba(61,47,36,.55);outline-offset:3px;border-radius:2px;cursor:text}',
    '.site-editing .foot [data-edit]{outline-color:rgba(246,239,224,.6)}',
    '.site-editing [data-edit]:focus{outline:2px solid #b5651d}'
  ].join('\n');
  document.head.appendChild(style);

  var bar = document.createElement('div');
  bar.className = 'site-edit-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Text editor');
  bar.innerHTML = '<button type="button" class="main" data-do="edit">Edit</button>' +
    '<button type="button" class="main" data-do="save" hidden>Save</button>' +
    '<button type="button" data-do="cancel" hidden>Cancel</button><span role="status"></span>';
  document.body.appendChild(bar);
  var status = bar.querySelector('[role="status"]');
  function button(name) { return bar.querySelector('[data-do="' + name + '"]'); }
  function say(text) { status.textContent = text; }

  function all() { return Array.prototype.slice.call(document.querySelectorAll('[data-edit]')); }

  /* A paragraph split with Enter becomes several elements with the same number. */
  function parts() {
    var by = {};
    all().forEach(function (el) {
      var n = el.getAttribute('data-edit');
      (by[n] = by[n] || []).push(el.innerHTML);
    });
    return by;
  }

  function changes() {
    var now = parts();
    return Object.keys(before).filter(function (n) {
      return JSON.stringify(now[n] || []) !== JSON.stringify(before[n]);
    }).map(function (n) { return { n: Number(n), parts: now[n] || [] }; });
  }

  function start() {
    before = parts();
    editing = true;
    document.body.classList.add('site-editing');
    all().forEach(function (el) { el.setAttribute('contenteditable', 'true'); });
    button('edit').hidden = true;
    button('save').hidden = button('cancel').hidden = false;
    say('Click any outlined text. Ctrl+S saves.');
  }

  function leave(note) {
    editing = false;
    if (note) sessionStorage.setItem(NOTE, note);
    location.reload();
  }

  function names(files) {
    return files.map(function (f) { return f === 'index.html' ? 'Home' : f.split('/')[0].replace(/^./, function (c) { return c.toUpperCase(); }); }).join(', ');
  }

  function save() {
    if (!editing || saving) return;
    var edits = changes();
    if (!edits.length) { say('Nothing has changed yet.'); return; }
    saving = true;
    button('save').disabled = button('cancel').disabled = true;
    say('Saving…');
    fetch('/__save-text', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: location.pathname, version: meta.content, edits: edits })
    }).then(function (res) {
      return res.json().then(function (body) {
        if (!res.ok) throw new Error(body.error);
        var note = body.problem ? 'Saved, but it will not go live until this is fixed: ' + body.problem : 'Saved. Auto-publish sends it to the live site.';
        if (body.alsoOn.length) note += ' The old words are still on: ' + names(body.alsoOn) + '.';
        leave(note);
      });
    }).catch(function (e) {
      say('Not saved: ' + e.message + (/changed since/.test(e.message) ? '. Copy your words, press Cancel, and edit again.' : '.'));
    }).then(function () {
      saving = false;
      button('save').disabled = button('cancel').disabled = false;
    });
  }

  function pieceAt(node) {
    var el = node && (node.nodeType === 1 ? node : node.parentElement);
    return el && el.closest('[data-edit]');
  }

  function caretTo(node, offset) {
    var sel = getSelection();
    sel.removeAllRanges();
    var r = document.createRange();
    r.setStart(node, offset);
    r.collapse(true);
    sel.addRange(r);
  }

  /* Enter: the rest of the paragraph moves to a new one below. */
  function split(el) {
    var sel = getSelection();
    if (!el.hasAttribute('data-edit-split') || !sel.rangeCount) return;
    var r = sel.getRangeAt(0);
    r.deleteContents();
    r.setEndAfter(el.lastChild || el);
    if (!el.lastChild) return;
    var next = el.cloneNode(false);
    next.removeAttribute('id');
    next.appendChild(r.extractContents());
    el.parentNode.insertBefore(next, el.nextSibling);
    next.focus();
    caretTo(next, 0);
  }

  /* Backspace at the very start of a paragraph made with Enter joins it back on. */
  function join(el) {
    var prev = el.previousElementSibling;
    var sel = getSelection();
    if (!prev || prev.getAttribute('data-edit') !== el.getAttribute('data-edit') || !sel.isCollapsed) return false;
    var r = document.createRange();
    r.selectNodeContents(el);
    r.setEnd(sel.anchorNode, sel.anchorOffset);
    if (r.toString()) return false;
    var at = prev.childNodes.length;
    while (el.firstChild) prev.appendChild(el.firstChild);
    el.remove();
    prev.focus();
    caretTo(prev, at);
    return true;
  }

  bar.addEventListener('click', function (e) {
    var act = e.target.getAttribute('data-do');
    if (act === 'edit') start();
    if (act === 'save') save();
    if (act === 'cancel' && (!changes().length || confirm('Throw away your changes on this page?'))) leave('');
  });

  document.addEventListener('keydown', function (e) {
    if (!editing) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
    if (e.isComposing) return;
    var el = pieceAt(e.target);
    if (!el) return;
    if (e.key === 'Enter') { e.preventDefault(); split(el); }
    if (e.key === 'Backspace' && join(el)) e.preventDefault();
  });

  /* Words only: no bold or colour from the keyboard, and pasted text loses its formatting. */
  document.addEventListener('beforeinput', function (e) {
    if (editing && pieceAt(e.target) && /^(format|insertFromDrop)/.test(e.inputType)) e.preventDefault();
  });
  document.addEventListener('paste', function (e) {
    if (!editing || !pieceAt(e.target)) return;
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' '));
  });
  /* A link inside editable text is for editing, and other links would lose the changes. */
  document.addEventListener('click', function (e) {
    if (editing && pieceAt(e.target)) e.preventDefault();
  });
  window.addEventListener('beforeunload', function (e) {
    if (editing && changes().length) e.preventDefault();
  });

  if (!meta) {
    button('edit').disabled = true;
    say('To edit, open the site with: node scripts/serve.mjs');
    return;
  }
  say(sessionStorage.getItem(NOTE) || '');
  sessionStorage.removeItem(NOTE);
})();
