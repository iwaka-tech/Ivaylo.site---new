import type { SignedUpload } from './cloudinary';

/*
 * One small page with a place to drop files. It runs in two ways:
 *  - inside a Claude chat, as an MCP App: Claude's window gives it the signed upload and gets the links back;
 *  - as an ordinary page, for apps that don't show such boxes: the person copies the links into the chat.
 * The files go straight from the browser to Cloudinary.
 */
export const UPLOAD_BOX_URI = 'ui://ivaylog/upload.html';

const HTML = String.raw`<!DOCTYPE html>
<html lang="bg">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Качи файл | IvayLog</title>
<style>
  :root { color-scheme: light dark; --ink: light-dark(#1f1f1d, #f2f1ec); --soft: light-dark(#66645e, #aaa89f); --line: light-dark(#cfcdc4, #55534d); --face: light-dark(#f6f5f0, #2b2a27); --accent: light-dark(#0b7285, #5fd4e6); --bad: light-dark(#b42318, #ff9b8f); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; font: 15px/1.45 system-ui, sans-serif; color: var(--ink); background: transparent; }
  body.page { max-width: 560px; margin: 8vh auto 0; background: light-dark(#fff, #1c1b19); }
  h1 { font-size: 22px; margin: 0 0 12px; }
  body:not(.page) h1 { display: none; }
  #drop { display: block; width: 100%; padding: 24px 16px; border: 2px dashed var(--line); border-radius: 12px; background: var(--face); color: inherit; font: inherit; text-align: center; cursor: pointer; }
  #drop:hover, #drop.over { border-color: var(--accent); }
  #drop:disabled { opacity: .6; cursor: default; }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  #drop b { display: block; }
  small, #drop span { color: var(--soft); font-size: 13px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: 12px; align-items: center; margin-top: 10px; }
  li img, li i { flex: none; width: 48px; height: 48px; border-radius: 8px; object-fit: cover; background: var(--face); display: grid; place-items: center; font-style: normal; }
  li div { min-width: 0; flex: 1; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bad { color: var(--bad); }
  progress { width: 100%; accent-color: var(--accent); }
  #send { margin-top: 12px; padding: 10px 16px; border: 0; border-radius: 10px; background: var(--ink); color: light-dark(#fff, #1c1b19); font: inherit; font-weight: 600; cursor: pointer; }
  #note { margin: 10px 0 0; font-size: 13px; color: var(--soft); overflow-wrap: anywhere; user-select: text; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<h1>Качи файл за статия</h1>
<button id="drop" type="button" disabled><b>Пусни файл тук или натисни, за да избереш</b><span>GIF и снимка до 10 MB, видео и аудио до 100 MB</span></button>
<input id="pick" type="file" multiple hidden accept="image/*,video/*,audio/*">
<ul id="list" aria-live="polite"></ul>
<button id="send" type="button" hidden></button>
<p id="note" role="status" hidden></p>
<script>
(function () {
  var signed = /*SIGNED*/null;
  var inChat = !signed;
  var $ = function (id) { return document.getElementById(id); };
  var drop = $('drop'), pick = $('pick'), list = $('list'), send = $('send'), note = $('note');
  var done = [], busy = 0, MB = 1024 * 1024;
  var say = function (text) { note.textContent = text; note.hidden = !text; };

  // ---- Talking to Claude ----
  var waiting = {}, last = 0;
  var post = function (message) { message.jsonrpc = '2.0'; parent.postMessage(message, '*'); };
  var ask = function (method, params) {
    return new Promise(function (ok, no) {
      var id = ++last;
      waiting[id] = { ok: ok, no: no };
      post({ id: id, method: method, params: params });
      setTimeout(function () { if (waiting[id]) { delete waiting[id]; no(new Error('timeout')); } }, 60000);
    });
  };
  var take = function (result) {
    if (result && result.isError) {
      say(result.content && result.content[0] ? result.content[0].text : 'Качването не тръгна.');
      return;
    }
    var next = result && result.structuredContent && result.structuredContent.upload;
    if (next) { signed = next; drop.disabled = false; }
  };
  var theme = function (context) { if (context && context.theme) document.documentElement.style.colorScheme = context.theme; };
  if (inChat) {
    addEventListener('message', function (event) {
      var m = event.data;
      if (event.source !== parent || !m || m.jsonrpc !== '2.0') return;
      if (m.method === 'ui/notifications/tool-result') take(m.params);
      else if (m.method === 'ui/notifications/host-context-changed') theme(m.params);
      else if (m.method && m.id !== undefined) post({ id: m.id, result: {} });
      else if (waiting[m.id]) {
        var w = waiting[m.id];
        delete waiting[m.id];
        if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result);
      }
    });
    ask('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'ivaylog-upload', version: '1.0.0' }, appCapabilities: { availableDisplayModes: ['inline'] } }).then(function (host) {
      theme(host && host.hostContext);
      post({ method: 'ui/notifications/initialized' });
      new ResizeObserver(function () {
        post({ method: 'ui/notifications/size-changed', params: { height: Math.ceil(document.documentElement.getBoundingClientRect().height) } });
      }).observe(document.documentElement);
    }).catch(function () { say('Няма връзка с чата. Поискай от Claude линка към страницата за качване.'); });
  } else {
    document.body.className = 'page';
    drop.disabled = false;
  }

  // ---- Uploading ----
  /** Cloudinary accepts a signature for one hour. */
  var fresh = function () {
    if (Date.now() / 1000 - signed.fields.timestamp < 3300) return Promise.resolve();
    if (!inChat) return Promise.reject(new Error('Линкът изтече. Поискай нов от Claude.'));
    return ask('tools/call', { name: 'upload_media', arguments: {} }).then(take, function () { throw new Error('Полето изтече. Поискай ново от Claude.'); });
  };
  /** The same file in a format that every browser shows. */
  var webUrl = function (url) { return url.replace(/\.(heic|heif)$/i, '.jpg').replace(/\.(mov|avi|mkv)$/i, '.mp4'); };
  var row = function (name) {
    var li = document.createElement('li');
    li.innerHTML = '<i>…</i><div><div class="name"></div><progress max="1" value="0"></progress></div>';
    li.querySelector('.name').textContent = name;
    list.appendChild(li);
    return li;
  };
  var end = function (li, text, bad) {
    var small = document.createElement('small');
    small.textContent = text;
    if (bad) { small.className = 'bad'; li.querySelector('i').textContent = '!'; }
    li.querySelector('progress').replaceWith(small);
  };
  var refresh = function () {
    send.hidden = !done.length || busy > 0;
    send.textContent = inChat ? 'Изпрати на Claude' : 'Копирай за Claude';
  };
  var text = function () {
    return 'Качих за статията:\n' + done.map(function (f) { return '- ' + f.name + ' (' + f.type + '): ' + f.url; }).join('\n');
  };
  var upload = function (file) {
    var li = row(file.name), limit = file.type.indexOf('image/') === 0 ? 10 : 100;
    if (file.size > limit * MB) {
      end(li, 'Файлът е ' + Math.ceil(file.size / MB) + ' MB, а може до ' + limit + ' MB.' + (file.type === 'image/gif' ? ' Запиши го като mp4 и го качи като видео.' : ''), true);
      return Promise.resolve();
    }
    busy++; refresh();
    return fresh().then(function () {
      return new Promise(function (ok, no) {
        var form = new FormData(), xhr = new XMLHttpRequest();
        Object.keys(signed.fields).forEach(function (key) { form.append(key, signed.fields[key]); });
        form.append('file', file);
        xhr.open('POST', signed.url);
        xhr.upload.onprogress = function (e) { if (e.lengthComputable) li.querySelector('progress').value = e.loaded / e.total; };
        xhr.onerror = function () { no(new Error('Качването прекъсна. Опитай пак.')); };
        xhr.onload = function () {
          var answer = null;
          try { answer = JSON.parse(xhr.responseText); } catch (e) { /* the status says enough */ }
          if (xhr.status === 200 && answer && answer.secure_url) ok(answer);
          else no(new Error('Не се качи: ' + (answer && answer.error ? answer.error.message : xhr.status)));
        };
        xhr.send(form);
      });
    }).then(function (answer) {
      var type = answer.resource_type === 'image' ? 'image' : answer.is_audio ? 'audio' : 'video';
      var url = webUrl(answer.secure_url);
      done.push({ name: file.name, url: url, type: type });
      if (type === 'image') {
        var img = new Image();
        img.alt = '';
        img.src = url;
        li.querySelector('i').replaceWith(img);
      } else li.querySelector('i').textContent = type === 'audio' ? '♪' : '▶';
      end(li, 'Качено');
      // Claude learns about the file even if the button is never pressed
      if (inChat) ask('ui/update-model-context', { content: [{ type: 'text', text: text() }] }).catch(function () {});
    }).catch(function (error) { end(li, error.message, true); }).then(function () { busy--; refresh(); });
  };
  /** One after another, so that a phone's connection isn't split between them. */
  var queue = Promise.resolve();
  var add = function (files) {
    say('');
    Array.prototype.forEach.call(files, function (file) { queue = queue.then(function () { return upload(file); }); });
  };
  drop.onclick = function () { pick.click(); };
  pick.onchange = function () { add(pick.files); pick.value = ''; };
  addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
  addEventListener('dragleave', function () { drop.classList.remove('over'); });
  addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); if (!drop.disabled) add(e.dataTransfer.files); });
  addEventListener('paste', function (e) { if (!drop.disabled && e.clipboardData.files.length) add(e.clipboardData.files); });
  send.onclick = function () {
    if (inChat) {
      ask('ui/message', { role: 'user', content: [{ type: 'text', text: text() }] }).then(function (r) {
        say(r && r.isError ? 'Claude не прие съобщението. Напиши му, че файлът е качен.' : 'Продължи в чата.');
      }, function () { say('Напиши на Claude, че файлът е качен.'); });
    } else {
      navigator.clipboard.writeText(text()).then(function () { say('Копирано. Постави го в чата с Claude.'); }, function () { say(text()); });
    }
  };
})();
</script>
</body>
</html>`;

/** The box for the chat. The signed upload reaches it with the tool's answer. */
export const uploadBox = HTML;

/** The same box as a page of its own. */
export const uploadPage = (signed: SignedUpload) =>
  HTML.replace('/*SIGNED*/null', () => JSON.stringify(signed).replace(/</g, '\\u003c'));

export const UPLOAD_BOX_META = {
  ui: { csp: { connectDomains: ['https://api.cloudinary.com'], resourceDomains: ['https://res.cloudinary.com'] }, prefersBorder: true },
};
