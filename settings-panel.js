/* Settings gear icon + panel for Katana Ink.
 *
 * Wallpaper Engine (and compatible hosts) already drive every option in this
 * wallpaper through window.wallpaperPropertyListener.applyUserProperties(),
 * which index.html defines at the bottom of its inline <script>. This file
 * mirrors every real property from project.json (skipping "schemecolor",
 * which is a Wallpaper Engine default color swatch the wallpaper itself never
 * reads) as a small gear icon + slide-up panel, so the wallpaper is fully
 * configurable even on hosts with no property UI at all (double-clicking
 * index.html, most "other" wallpaper players, a plain browser tab).
 *
 * Every control change calls the SAME applyUserProperties() the host calls,
 * so there is exactly one code path that actually changes the wallpaper.
 * Changes are also saved to localStorage so they survive a reload on hosts
 * that have no property system of their own; on first run this script
 * replays whatever was saved. If a real host (Wallpaper Engine) calls
 * applyUserProperties again after us with its own saved values, that simply
 * wins, same as any other property update.
 */
(function () {
  'use strict';

  var STORE_KEY = 'katanaink.settings.v2';

  // Mirrors project.json's "general.properties" (value/min/max/step exactly
  // as stored there). Colors are "r g b" strings with each channel 0..1.
  var FIELDS = [
    { group: 'Background', key: 'bgmode', label: 'Background', type: 'combo', value: '0', options: [
      ['0', 'White paper, red moon'], ['1', 'Bamboo forest'], ['2', 'Dark night with rain'],
      ['3', 'Dark: red moon at night'], ['4', 'Dark: black & red smoke'], ['5', 'Dark: night bamboo'],
      ['8', 'Dark: torii in the mist'], ['10', 'Dark: embers and heat'], ['11', 'Dark: sky lanterns']
    ] },
    { group: 'Background', key: 'rainspeed', label: 'Rain speed, %', type: 'slider', min: 10, max: 300, step: 10, value: 100 },
    { group: 'Background', key: 'autoink', label: 'Auto text color for background', type: 'bool', value: true },
    { group: 'Background', key: 'inkcolor', label: 'Text color (ink)', type: 'color', value: '0.07 0.03 0.03', disableWhen: 'autoink' },
    { group: 'Background', key: 'accentcolor', label: 'Accent (seconds, dots)', type: 'color', value: '1 1 1', disableWhen: 'autoink' },

    { group: 'Character', key: 'charsize', label: 'Character size, %', type: 'slider', min: 60, max: 130, step: 5, value: 100 },
    { group: 'Character', key: 'charx', label: 'Character horizontal position, %', type: 'slider', min: 20, max: 60, step: 1, value: 40 },
    { group: 'Character', key: 'shadow', label: 'Character shadow, %', type: 'slider', min: 0, max: 100, step: 5, value: 50 },

    { group: 'Clock & Date', key: 'side', label: 'Widget side', type: 'combo', value: 'r', options: [['r', 'Right'], ['l', 'Left']] },
    { group: 'Clock & Date', key: 'lang', label: 'Date language', type: 'combo', value: 'en', options: [['jp', '日本語 (vertical)'], ['en', 'English']] },
    { group: 'Clock & Date', key: 'showclock', label: 'Clock', type: 'bool', value: true },
    { group: 'Clock & Date', key: 'use24h', label: '24-hour format', type: 'bool', value: true },
    { group: 'Clock & Date', key: 'showseconds', label: 'Seconds', type: 'bool', value: true },
    { group: 'Clock & Date', key: 'clocksize', label: 'Clock size, %', type: 'slider', min: 50, max: 200, step: 5, value: 100 },
    { group: 'Clock & Date', key: 'showvdate', label: 'Vertical date (日本語)', type: 'bool', value: true },
    { group: 'Clock & Date', key: 'showseal', label: 'Weekday seal stamp', type: 'bool', value: true },

    { group: 'Progress & widgets', key: 'showprogress', label: 'Day / week / month / year progress', type: 'bool', value: true },
    { group: 'Progress & widgets', key: 'widgetsize', label: 'Date & progress size, %', type: 'slider', min: 50, max: 200, step: 5, value: 100 },

    { group: 'Tattoo & katana', key: 'tattoo', label: 'Living tattoo', type: 'bool', value: true },
    { group: 'Tattoo & katana', key: 'tattoocolor', label: 'Tattoo glow color', type: 'color', value: '1 0.72 0.3' },
    { group: 'Tattoo & katana', key: 'glint', label: 'Katana glint every N seconds (0 = click only)', type: 'slider', min: 0, max: 60, step: 1, value: 9 },
    { group: 'Tattoo & katana', key: 'slash', label: 'Katana slash on background click', type: 'bool', value: true },

    { group: 'Particles & image', key: 'particles', label: 'Particles', type: 'combo', value: 'ash', options: [
      ['ash', 'Ash'], ['petals', 'Sakura petals'], ['embers', 'Embers'], ['none', 'None']
    ] },
    { group: 'Particles & image', key: 'particlecount', label: 'Particle count', type: 'slider', min: 0, max: 600, step: 10, value: 140 },
    { group: 'Particles & image', key: 'grain', label: 'Grain, %', type: 'slider', min: 0, max: 100, step: 1, value: 35 },
    { group: 'Particles & image', key: 'vignette', label: 'Vignette, %', type: 'slider', min: 0, max: 100, step: 1, value: 60 },
    { group: 'Particles & image', key: 'fps', label: 'FPS', type: 'combo', value: '60', options: [['30', '30'], ['60', '60']] }
  ];

  function rgbStrToHex(s) {
    var p = String(s).trim().split(/\s+/).map(Number);
    function h(v) { return Math.max(0, Math.min(255, Math.round((v || 0) * 255))).toString(16).padStart(2, '0'); }
    return '#' + h(p[0]) + h(p[1]) + h(p[2]);
  }
  function hexToRgbStr(hex) {
    var v = hex.replace('#', '');
    var r = parseInt(v.substr(0, 2), 16) / 255, g = parseInt(v.substr(2, 2), 16) / 255, b = parseInt(v.substr(4, 2), 16) / 255;
    return r.toFixed(3) + ' ' + g.toFixed(3) + ' ' + b.toFixed(3);
  }

  // ---- load any saved state ----
  var saved = {};
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) saved = JSON.parse(raw) || {};
  } catch (e) { /* localStorage unavailable (sandboxed/private browsing) - just skip persistence */ }

  FIELDS.forEach(function (f) { if (saved[f.key] !== undefined) f.value = saved[f.key]; });

  // Color defaults above are written as "r g b" (0..1 floats, matching
  // project.json) for readability; normalize them to the "#rrggbb" form
  // every color field is kept in from here on (saved values are already hex).
  FIELDS.forEach(function (f) {
    if (f.type === 'color' && typeof f.value === 'string' && f.value.indexOf(' ') !== -1) {
      f.value = rgbStrToHex(f.value);
    }
  });

  function saveAll() {
    try {
      var out = {};
      FIELDS.forEach(function (f) { out[f.key] = f.value; });
      localStorage.setItem(STORE_KEY, JSON.stringify(out));
    } catch (e) { /* ignore */ }
  }

  function applyField(f) {
    var payload = {};
    payload[f.key] = { value: f.type === 'color' ? hexToRgbStr(f.value) : f.value };
    if (window.wallpaperPropertyListener && window.wallpaperPropertyListener.applyUserProperties) {
      window.wallpaperPropertyListener.applyUserProperties(payload);
    }
  }

  function applyAllInitial() {
    var payload = {};
    FIELDS.forEach(function (f) {
      payload[f.key] = { value: f.type === 'color' ? hexToRgbStr(f.value) : f.value };
    });
    if (window.wallpaperPropertyListener && window.wallpaperPropertyListener.applyUserProperties) {
      window.wallpaperPropertyListener.applyUserProperties(payload);
    }
  }

  // ---- CSS ----
  var style = document.createElement('style');
  style.textContent =
    '#ki-gear{position:fixed;right:18px;bottom:18px;width:38px;height:38px;border-radius:50%;' +
    'background:#1a1210;border:1px solid rgba(255,255,255,.28);box-shadow:0 2px 10px rgba(0,0,0,.45);' +
    'display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:99999;transition:transform .15s;}' +
    '#ki-gear:hover{transform:rotate(25deg);}' +
    '#ki-gear svg{width:19px;height:19px;overflow:visible;display:block;}' +
    '#ki-panel{position:fixed;right:18px;bottom:66px;width:300px;max-height:min(78vh,620px);overflow-y:auto;' +
    'background:rgba(18,12,11,.95);border:1px solid rgba(255,255,255,.16);border-radius:12px;' +
    'box-shadow:0 10px 34px rgba(0,0,0,.5);padding:14px;z-index:99999;font:13px/1.4 system-ui,-apple-system,sans-serif;' +
    'color:#f1e9e4;transform:translateY(8px);opacity:0;pointer-events:none;transition:opacity .15s,transform .15s;}' +
    '#ki-panel.open{opacity:1;transform:translateY(0);pointer-events:auto;}' +
    '#ki-panel h4{margin:14px 0 6px;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:#d8a9a0;' +
    'border-bottom:1px solid rgba(255,255,255,.12);padding-bottom:4px;}' +
    '#ki-panel h4:first-child{margin-top:0;}' +
    '#ki-panel .ki-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:7px 0;}' +
    '#ki-panel .ki-row label{flex:1;opacity:.92;}' +
    '#ki-panel input[type=range]{width:120px;accent-color:#d7493b;}' +
    '#ki-panel select{background:#241a18;color:#f1e9e4;border:1px solid rgba(255,255,255,.22);border-radius:6px;' +
    'padding:3px 6px;font-size:12px;max-width:140px;color-scheme:dark;}' +
    '#ki-panel select option{background:#241a18;color:#f1e9e4;}' +
    '#ki-panel input[type=color]{width:34px;height:22px;border:none;border-radius:5px;background:none;padding:0;cursor:pointer;}' +
    '#ki-panel input[type=checkbox]{width:17px;height:17px;accent-color:#d7493b;cursor:pointer;}' +
    '#ki-panel .ki-val{width:34px;text-align:right;font-variant-numeric:tabular-nums;opacity:.75;font-size:11px;}' +
    '#ki-panel .ki-disabled{opacity:.4;pointer-events:none;}';
  document.head.appendChild(style);

  // ---- DOM ----
  var gear = document.createElement('div');
  gear.id = 'ki-gear';
  gear.title = 'Settings';
  gear.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#f1e9e4" stroke-width="1.8">' +
    '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7' +
    'M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"/></svg>';
  document.body.appendChild(gear);

  var panel = document.createElement('div');
  panel.id = 'ki-panel';
  document.body.appendChild(panel);

  var groups = {};
  FIELDS.forEach(function (f) {
    if (!groups[f.group]) groups[f.group] = [];
    groups[f.group].push(f);
  });

  var inputEls = {};

  Object.keys(groups).forEach(function (gName) {
    var h = document.createElement('h4');
    h.textContent = gName;
    panel.appendChild(h);
    groups[gName].forEach(function (f) {
      var row = document.createElement('div');
      row.className = 'ki-row';
      var lbl = document.createElement('label');
      lbl.textContent = f.label;
      row.appendChild(lbl);

      var input;
      if (f.type === 'bool') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!f.value;
        input.addEventListener('change', function () {
          f.value = input.checked;
          applyField(f);
          saveAll();
          refreshDisabled();
        });
        row.appendChild(input);
      } else if (f.type === 'combo') {
        input = document.createElement('select');
        f.options.forEach(function (opt) {
          var o = document.createElement('option');
          o.value = opt[0]; o.textContent = opt[1];
          if (opt[0] === String(f.value)) o.selected = true;
          input.appendChild(o);
        });
        input.addEventListener('change', function () {
          f.value = input.value;
          applyField(f);
          saveAll();
        });
        row.appendChild(input);
      } else if (f.type === 'color') {
        input = document.createElement('input');
        input.type = 'color';
        input.value = rgbStrToHex(f.value);
        input.addEventListener('input', function () {
          f.value = input.value;
          applyField(f);
          saveAll();
        });
        row.appendChild(input);
      } else { // slider
        input = document.createElement('input');
        input.type = 'range';
        input.min = f.min; input.max = f.max; input.step = f.step;
        input.value = f.value;
        var val = document.createElement('span');
        val.className = 'ki-val';
        val.textContent = f.value;
        input.addEventListener('input', function () {
          f.value = Number(input.value);
          val.textContent = f.value;
          applyField(f);
          saveAll();
        });
        row.appendChild(input);
        row.appendChild(val);
      }
      inputEls[f.key] = { row: row, input: input };
      panel.appendChild(row);
    });
  });

  function refreshDisabled() {
    FIELDS.forEach(function (f) {
      if (!f.disableWhen) return;
      var gate = FIELDS.filter(function (x) { return x.key === f.disableWhen; })[0];
      var on = gate && !gate.value;
      inputEls[f.key].row.classList.toggle('ki-disabled', !on);
    });
  }
  refreshDisabled();

  gear.addEventListener('click', function () {
    panel.classList.toggle('open');
  });
  document.addEventListener('click', function (e) {
    if (panel.classList.contains('open') && !panel.contains(e.target) && e.target !== gear && !gear.contains(e.target)) {
      panel.classList.remove('open');
    }
  });

  // If the host (Wallpaper Engine or a compatible player) later pushes its own
  // property update, keep the panel's controls and localStorage in sync with
  // whatever actually changed, the same way the panel's own controls do.
  if (window.wallpaperPropertyListener && window.wallpaperPropertyListener.applyUserProperties) {
    var hostApply = window.wallpaperPropertyListener.applyUserProperties;
    window.wallpaperPropertyListener.applyUserProperties = function (p) {
      hostApply(p);
      FIELDS.forEach(function (f) {
        if (!p[f.key]) return;
        var v = p[f.key].value;
        f.value = f.type === 'color' ? rgbStrToHex(v) : v;
        var el = inputEls[f.key];
        if (!el) return;
        if (f.type === 'bool') el.input.checked = !!f.value;
        else if (f.type === 'color') el.input.value = f.value;
        else if (f.type === 'slider') { el.input.value = f.value; el.row.querySelector('.ki-val').textContent = f.value; }
        else el.input.value = f.value;
      });
      saveAll();
      refreshDisabled();
    };
  }

  // Replay whatever was saved (or the defaults above) once, so a plain
  // browser tab or a host with no property bridge still starts configured.
  // A real host that calls applyUserProperties with its own values right
  // after this simply overrides it, same as any later property push.
  applyAllInitial();
})();
