// Hero artwork: a pixel art room at night, drawn and lit in code.
// Everything is painted at a low resolution into one buffer, then each frame
// adds light from the monitors, the lamp and the window before it is shown.
// Visitors can type into the right monitor, click the lamp and pet the cat.
// The text on both monitors is drawn at full resolution on a second canvas, so it stays readable.
// In the light theme the sun comes up outside, and he gets up to close the curtain.
(function () {
  var hero = document.querySelector('.hero');
  var canvas = document.getElementById('scene');
  var ctx = canvas.getContext('2d');
  var text = document.querySelector('.hero-text');
  if (!ctx) return;
  var screens = document.getElementById('screens'), pen = screens.getContext('2d');
  var still = matchMedia('(prefers-reduced-motion: reduce)');

  // 3x5 pixel font, one octal digit per row.
  var FONT = {
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227',
    J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655',
    S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
    0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757', 7: '71122', 8: '75757', 9: '75716',
    '.': '00002', ',': '00024', ':': '02020', ';': '02024', '(': '12221', ')': '42224', '{': '32623', '}': '62326',
    '[': '64446', ']': '31113', '=': '07070', '+': '02720', '-': '00700', '*': '05250', '/': '11244', '$': '36236',
    '>': '42124', '<': '12421', _: '00007', '!': '22202', '?': '61202', "'": '22000', '"': '55000', '#': '57575', '%': '51245', '@': '75747'
  };
  var CODE = [
    'contract Vault {', '  uint256 public tvl;', '  bool locked;', '', '  modifier once() {', '    require(!locked);', '    locked = true;', '    _;', '    locked = false;', '  }', '',
    '  function pay(address to, uint256 amt)', '    external once', '  {', '    tvl -= amt;', '    token.transfer(to, amt);', '  }', '}', '',
    'func main() {', '  db := open()', '  queue := newQueue(db)', '  for tx := range queue {', '    go settle(tx)', '  }', '}', ''
  ];
  var KEYWORD = /^(contract|uint256|bool|address|modifier|function|public|external|once|func|for|range|go|true|false)$/;

  var W, H, S, D, cx, mon, term, win, lampX, catX, scopeX, rackX, floorRack, board, type, COLS = 30, ROWS = 6, touch = matchMedia('(hover: none)').matches;
  var base, baseMat, buf, mat, image, lightMon, lightLamp, lightWin, lightSun, dayView, skyMask, city, rain;
  var m = 0;                         // material: 0 lit, 1 glowing, 2 in front of the light
  var lampOn = true, lampLevel = 1, flash = 0, blinkUntil = 0, rainOn = true, typing = 0;
  var pointer = [0, 0];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });

  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  function px(x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    var i = y * W + x;
    buf[i * 3] = c >> 16; buf[i * 3 + 1] = (c >> 8) & 255; buf[i * 3 + 2] = c & 255;
    mat[i] = m;
  }
  function rect(x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) px(x + i, y + j, c);
  }
  function round(x, y, w, h, r, c) {
    for (var j = 0; j < h; j++) {
      var e = Math.min(j, h - 1 - j), cut = e < r ? Math.round(r - Math.sqrt(r * r - (r - e - 0.5) * (r - e - 0.5))) : 0;
      rect(x + cut, y + j, w - cut * 2, 1, c);
    }
  }
  function oval(ox, oy, rx, ry, c) {
    for (var j = -ry; j <= ry; j++) {
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry + 0.3) * (ry + 0.3)))));
      rect(ox - w, oy + j, w * 2 + 1, 1, c);
    }
  }
  function sprite(x, y, rows, colours) {
    rows.forEach(function (row, j) {
      for (var i = 0; i < row.length; i++) if (colours[row[i]] !== undefined) px(x + i, y + j, colours[row[i]]);
    });
  }
  function letters(x, y, s, c) {
    for (var k = 0; k < s.length; k++) {
      var g = FONT[s[k]];
      if (g) for (var j = 0; j < 5; j++) for (var i = 0; i < 3; i++) if ((+g[j] >> (2 - i)) & 1) px(x + k * 4 + i, y + j, c);
    }
  }

  /* Layout: sizes are in art pixels, measured from the bottom of the hero. */
  function layout() {
    var w = hero.clientWidth, h = hero.clientHeight, dpr = devicePixelRatio || 1;
    var stacked = w / h < 1.4;
    var bottom = text.offsetTop + text.offsetHeight;
    var size = stacked ? Math.max(1, Math.min(w / 184, (h - bottom) / 146)) : h / 225;
    var block = Math.max(1, stacked ? Math.floor(size * dpr + 0.15) : Math.round(size * dpr));
    S = block / dpr;
    W = Math.ceil(w / S); H = Math.ceil(h / S);
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
    image = ctx.createImageData(W, H);

    // Top of the desk. Under the text, the window and the floor share the height that is left.
    D = H - (stacked ? Math.round(Math.max(30, Math.min(60, ((h - bottom) / S - 82) * 0.4))) : 60);
    var gutter = parseFloat(getComputedStyle(hero).paddingLeft) / S;
    // Beside the text: line up with the page edge, but stay clear of the headline and the board.
    var photo = text.querySelector('.avatar'), title = text.querySelector('h1');
    var from = (text.offsetLeft + photo.offsetWidth) / S + 6;
    var free = Math.max((text.offsetLeft + text.offsetWidth) / S + 90, from + BOARD.w + 82);
    cx = Math.round(stacked ? W / 2 : Math.min(W - 81, Math.max(free, W - Math.max(gutter, 12) - 79)));
    mon = { x: cx - 79, y: D - 57, w: 77, h: 49 };
    term = { x: cx + 2, y: D - 57, w: 77, h: 49 };
    var top = Math.round(stacked ? bottom / S + 16 : Math.max(60 / S + 5, mon.y - 84));
    win = { x: cx - 66, y: top, w: 132, h: mon.y - 9 - top };
    if (win.h < 24) win = null;

    // The framed board hangs above the headline, only where the wall has room for it.
    board = null;
    if (!stacked && win) {
      var to = win.x - 15;
      var high = 60 / S, low = (text.offsetTop + title.offsetTop) / S - 5;
      if (to - from >= BOARD.w && low - high >= BOARD.h + 6) {
        board = { x: Math.round(Math.max(from, Math.min(to, (text.offsetLeft + text.offsetWidth) / S) - BOARD.w)), y: Math.round((high + low + 6 - BOARD.h) / 2) };
      }
    }

    // Things on the desk go in from the monitors outwards, as far as there is room.
    var left = cx - 79, right = W - (cx + 79);
    lampX = left >= 10 ? left - 13 : null;
    scopeX = left > 75 ? left - 60 : null;
    catX = left > 108 ? left - 92 : right >= 18 ? cx + 79 + Math.min(16, right >> 1) : null;
    rackX = left > 60 ? Math.max(6, Math.round(left * 0.22)) : null;
    floorRack = right >= 39 ? cx + 79 + Math.round((right - 36) / 2) : null;
    if (stacked && D - 88 < bottom / S + 16) floorRack = null;   // never behind the text
    if (floorRack && catX > cx) catX = null;
    // sharp text layer over both monitors, in screen pixels
    var wide = term.x + term.w - mon.x;
    screens.width = wide * block; screens.height = mon.h * block;
    screens.style.left = mon.x * S + 'px'; screens.style.top = h - (H - mon.y) * S + 'px';
    screens.style.width = wide * S + 'px'; screens.style.height = mon.h * S + 'px';
    type = { size: Math.max(11, Math.min(15, S * 3.3)), dpr: dpr, block: block };
    type.font = type.size + 'px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    type.line = Math.round(type.size * 1.38); type.pad = 2 * S;
    pen.font = type.font; type.char = pen.measureText('M').width;
    COLS = Math.floor((73 * S - type.pad * 2) / type.char);
    ROWS = Math.max(2, Math.floor((39 * S - 4) / type.line) - 1);
    lines = [].concat.apply([], lines.map(wrap)); queue = [].concat.apply([], queue.map(wrap));   // a turned phone has fewer columns

    // the text field lies exactly over the pixel terminal
    field.style.left = term.x * S + 'px'; field.style.top = h - (H - term.y) * S + 'px';
    field.style.width = term.w * S + 'px'; field.style.height = term.h * S + 'px';
    paint();
  }

  /* Two framed portraits (see portraits.js). Click one and it winks. */
  var BOARD = { w: 73, h: 38 }, wink = { TESLA: 0, EINSTEIN: 0 };
  function paintBoard() {
    [['tesla', 0, 0xb87452, 0xf0b08a, 0x6b3f2c], ['einstein', 39, 0x8d6a5c, 0xc9a090, 0x4d3830]].forEach(function (p) {
      var x = board.x + p[1], y = board.y, art = PORTRAITS[p[0]];
      m = 0;
      rect(x + 2, y + 2, 34, 38, 0x25313b);                               // shadow on the wall
      rect(x, y, 34, 38, p[2]); rect(x, y, 34, 1, p[3]); rect(x, y, 1, 38, p[3]); rect(x, y + 37, 34, 1, p[4]); rect(x + 33, y, 1, 38, p[4]);
      rect(x + 2, y + 2, 30, 34, 0x131b22);
      m = 1;
      for (var j = 0; j < art.rows.length; j++) for (var i = 0; i < art.rows[j].length; i++) {
        var c = art.rows[j].charCodeAt(i);
        px(x + 3 + i, y + 3 + j, art.colours[c > 96 ? c - 71 : c - 65]);
      }
      m = 0;
    });
  }
  function winks() {
    var x = board.x + 3, y = board.y + 3;
    m = 1;
    if (now < wink.TESLA) { rect(x + 16, y + 13, 3, 3, 0xecb796); rect(x + 16, y + 14, 3, 1, 0x5b3346); }
    if (now < wink.EINSTEIN) { rect(x + 52, y + 13, 4, 3, 0xf6c199); rect(x + 52, y + 14, 4, 1, 0x8c4a44); }
    m = 0;
  }

  /* Everything that does not move. */
  function paint() {
    var i, j, x, y;
    seed = 7;
    buf = new Uint8Array(W * H * 3); mat = new Uint8Array(W * H);
    m = 0;
    rect(0, 0, W, D, 0x52697a);
    rect(0, D, W, H - D, 0x2c3946);
    rect(0, H - 7, W, 7, 0x39424c);
    for (x = 0; x < W; x += 23) rect(x, H - 7, 1, 7, 0x2c343d);

    if (win) {                       // the same city twice: by day for later, by night to start with
      skyMask = new Uint8Array(win.w * win.h); dayView = new Uint8Array(win.w * win.h * 3);
      paintWindow(true);
      for (y = 0; y < win.h; y++) for (x = 0; x < win.w * 3; x++) dayView[y * win.w * 3 + x] = buf[((win.y + y) * W + win.x) * 3 + x];
      seed = 7;
      paintWindow(false);
    }

    // desk
    rect(0, D, W, 3, 0x9a7a6c); rect(0, D, W, 1, 0xc7a493);
    rect(0, D + 3, W, 5, 0x5f4840); rect(0, D + 8, W, 2, 0x18202a);
    for (i = 0; i < W / 9; i++) rect(rnd() * W, D + 4 + rnd() * 3, 4 + rnd() * 14, 1, 0x543e38);
    for (i = 0; i < W / 14; i++) rect(rnd() * W, D + 1 + rnd() * 2, 3 + rnd() * 9, 1, 0x8a6c60);
    [cx - 92, cx + 86].forEach(function (lx) { rect(lx, D + 8, 6, H - D - 11, 0x443632); rect(lx + 5, D + 8, 1, H - D - 11, 0x2b2320); });

    if (board) paintBoard();

    // cables hanging under the desk
    for (i = 0; i < 4; i++) for (x = 0; x <= 50; x++) {
      var sag = (7 + i * 4) * (1 - Math.pow((x - 25) / 25, 2));
      px(cx - 72 + i * 25 + x, D + 10 + sag, i % 2 ? 0x141b23 : 0x1b2530);
    }
    if (rackX !== null) rack(rackX, D + 13, 46, H - D - 20);
    if (floorRack !== null) { rack(floorRack, D - 88, 36, 81 + H - D); }
    // paper bin on the right, when the floor is tall enough
    var bin = H - D > 44 ? cx + 58 : W;
    for (j = 0; j < 22; j++) for (x = 0; x < 20; x++) if ((x + j) % 3 && x > j / 8 && x < 20 - j / 8) px(bin + x, H - 27 + j, 0x3c4854);
    round(bin + 3, H - 32, 8, 7, 3, 0x9aa7b0); round(bin + 9, H - 30, 7, 6, 3, 0x7e8b95);

    // monitors
    [mon, term].forEach(function (s) {
      rect(s.x + 32, D - 9, 13, 8, 0x18202a); rect(s.x + 24, D - 2, 29, 3, 0x222c37);
      rect(s.x, s.y, s.w, s.h, 0x141a21); rect(s.x, s.y, s.w, 1, 0x3a4653); rect(s.x + 1, s.y + s.h, s.w - 2, 1, 0x0c1015);
    });
    // second keyboard and mug near the right monitor
    rect(cx + 33, D - 2, 30, 3, 0x2b3642);
    for (x = 0; x < 14; x++) px(cx + 34 + x * 2, D - 2, x % 5 === 2 ? 0x7fd0e0 : 0x8b99a5);
    rect(cx + 67, D - 7, 7, 8, 0xd6e0e6); rect(cx + 67, D - 7, 2, 8, 0x9fb0ba); rect(cx + 74, D - 5, 2, 1, 0xd6e0e6); rect(cx + 75, D - 5, 1, 4, 0xd6e0e6); rect(cx + 74, D - 2, 1, 1, 0xd6e0e6);

    if (lampX !== null) {            // green glass desk lamp
      rect(lampX - 5, D - 2, 11, 3, 0x8d8a62); rect(lampX - 5, D - 2, 11, 1, 0xc9c48e);
      rect(lampX, D - 23, 1, 21, 0xb0ab78);
    }
    if (scopeX !== null) {           // oscilloscope
      var s = scopeX;
      rect(s, D - 25, 36, 24, 0x8497a3); rect(s, D - 25, 36, 1, 0xb9c9d2); rect(s + 34, D - 24, 2, 23, 0x5b6c78);
      rect(s + 2, D - 1, 4, 2, 0x2a343d); rect(s + 29, D - 1, 4, 2, 0x2a343d);
      rect(s + 2, D - 23, 21, 18, 0x27323a);
      [0, 1, 2].forEach(function (k) { oval(s + 28, D - 20 + k * 6, 2, 2, 0x2e3a44); px(s + 28, D - 22 + k * 6, 0xe8eef2); });
      for (i = 0; i < 5; i++) rect(s + 3 + i * 4, D - 4, 2, 1, i === 1 ? 0xd85f7a : 0x44525d);
      rect(s + 10, D - 28, 15, 1, 0x2e3a44); rect(s + 10, D - 28, 1, 3, 0x2e3a44); rect(s + 24, D - 28, 1, 3, 0x2e3a44);
    }
    if (catX !== null) {             // books under the cat
      [[-11, 23, 0x6f5a86], [-9, 20, 0x3f7f8c], [-11, 21, 0x8f4f62]].forEach(function (b, k) {
        rect(catX + b[0], D - 4 - k * 4, b[1], 4, b[2]);
        rect(catX + b[0] + 3, D - 3 - k * 4, 1, 2, 0xd9dfe2); rect(catX + b[0] + 6, D - 3 - k * 4, 7, 1, 0xb9c3c9);
        rect(catX + b[0] + b[1] - 1, D - 4 - k * 4, 1, 4, 0xdfe5e8);
      });
    }
    if (catX !== null && catX < cx && catX > 58) {   // row of books at the far end
      x = catX - 18;
      [0x3f7f8c, 0x465d78, 0x8f4f62, 0xaab7bd, 0x57506f, 0x2f5f6a, 0x6b7c88, 0x3c4d63, 0x7c5266, 0x4d8a86].forEach(function (c, k) {
        var bw = 3 + (k * 7) % 3, bh = 15 + (k * 5) % 8;
        x -= bw;
        if (x < 4) return;
        rect(x, D - bh, bw, bh, c); rect(x, D - bh, 1, bh, 0x1d2731); rect(x + 1, D - bh + 3, bw - 1, 1, 0xc5cfd5); rect(x + 1, D - 4, bw - 1, 1, 0xc5cfd5);
      });
    }
    base = buf; baseMat = mat;
    lights();
    rain = [];
    if (win) for (i = 0; i < win.w * win.h / 150; i++) rain.push([rnd() * (win.w - 8) + 3, rnd() * win.h, 0.6 + rnd()]);
  }

  function rack(x, y, w, h) {
    rect(x, y, w, h, 0x18212a); rect(x, y, w, 1, 0x4a5966); rect(x, y, 1, h, 0x34414c); rect(x + w - 1, y, 1, h, 0x10161c);
    for (var j = 3; j + 7 < h; j += 8) {
      rect(x + 3, y + j, w - 6, 7, 0x3b4855); rect(x + 3, y + j, w - 6, 1, 0x5d6d7b);
      for (var i = 0; i < (w - 22) / 2; i++) rect(x + w - 6 - i * 2, y + j + 2, 1, 4, 0x1b242d);
    }
  }
  function rackLights(x, y, w, h, t) {
    for (var j = 3, k = 0; j + 7 < h; j += 8, k++) for (var i = 0; i < 4; i++) {
      var r = Math.sin(k * 91.7 + i * 37.3 + Math.floor(t * (3 + (k * 3 + i) % 5)) * 12.9) * 43758.5;
      if (r - Math.floor(r) > 0.42) px(x + 5 + i * 2, y + j + 3, i === 3 ? 0xff6f91 : i ? 0x67e8c0 : 0x79c9ff);
    }
  }

  function paintWindow(day) {
    var x, y, i, w = win.w, h = win.h;
    rect(win.x - 4, win.y - 4, w + 8, h + 8, 0x2a3540); rect(win.x - 4, win.y - 4, w + 8, 1, 0x50616e);
    m = 1;
    var sky = day ? [0x4b9aca, 0x62abd6, 0x80c0e0, 0xa2d4e8, 0xc4e5ec, 0xe4f3ee] : [0x0a1524, 0x0d1c2e, 0x11263a, 0x173347, 0x1f4356, 0x2b5566];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var v = y / h * 5.4 + BAYER[(y & 3) * 4 + (x & 3)] * 0.9;
      px(win.x + x, win.y + y, sky[Math.min(5, v | 0)]); skyMask[y * w + x] = 1;
    }
    city = [];
    // far towers, then nearer and darker ones
    (day ? [[0x93bccb, 0.62, 7, 0xbfdde5], [0x557f94, 0.42, 11, 0xcfe8ee]] : [[0x1c3b4d, 0.62, 7, 0x5f94a3], [0x0d1b29, 0.42, 11, 0xe8d9a8]]).forEach(function (layer, l) {
      for (x = -3; x < w;) {
        var bw = layer[2] + (rnd() * 9 | 0), bh = h * layer[1] * (0.45 + rnd() * 0.75) | 0;
        for (i = Math.max(0, x); i < Math.min(w, x + bw); i++) { rect(win.x + i, win.y + h - bh, 1, bh, layer[0]); for (y = h - bh; y < h; y++) skyMask[y * w + i] = 0; }
        for (y = 3; y < bh - 1; y += 3) for (i = 2; i < bw - 1; i += 2) {
          if (x + i > 0 && x + i < w && rnd() < 0.2) {
            var c = l && rnd() < 0.35 ? 0x8fe3ee : layer[3];
            px(win.x + x + i, win.y + h - bh + y, c);
            if (l && rnd() < 0.2) city.push([win.x + x + i, win.y + h - bh + y, layer[0], rnd() * 50]);
          }
        }
        if (l && bh > h * 0.36 && x > 4 && x + bw < w - 4) {
          i = win.x + x + (bw >> 1);
          rect(i, win.y + h - bh - 6, 1, 6, layer[0]);
          city.beacon = [i, win.y + h - bh - 7];
        }
        x += bw + (rnd() * 3 | 0);
      }
    });
    m = 0;
  }
  function windowFrame() {
    m = 0;
    var mid = win.x + (win.w >> 1) - 1;
    rect(mid, win.y, 3, win.h, 0x2a3540); rect(mid, win.y, 1, win.h, 0x50616e);
    if (win.h > 50) { rect(win.x, win.y + (win.h * 0.36 | 0), win.w, 2, 0x2a3540); rect(win.x, win.y + (win.h * 0.36 | 0) + 2, win.w, 1, 0x1a222b); }
  }
  function windowSill() {
    var y = win.y + win.h;
    rect(win.x - 7, y, win.w + 14, 4, 0x64798a); rect(win.x - 7, y, win.w + 14, 1, 0x93a9b7); rect(win.x - 7, y + 4, win.w + 14, 1, 0x1a222b);
    // plants
    var x = win.x + win.w - 18;
    rect(x, y - 6, 9, 6, 0xa9607a); rect(x - 1, y - 7, 11, 2, 0xc47890);
    sprite(x - 3, y - 19, ['...g....g..g...', 'g..gg..gg.gg..g', 'gg..g..g..g..gg', '.gg.gg.g.gg.gg.', '..gg.g.ggg.gg..', '...ggg.gg.gg...', '....ggggggg....', '.gg..ggggg..gg.', '..ggg.ggg.ggg..', '....ggggggg....', '.....ggggg.....', '......ggg......'], { g: 0x4f9a86 });
  }

  /* One brightness map per light, so the lamp can fade without repainting. */
  function lights() {
    lightMon = new Float32Array(W * H); lightLamp = new Float32Array(W * H); lightWin = new Float32Array(W * H); lightSun = new Float32Array(W * H);
    for (var y = 0, i = 0; y < H; y++) for (var x = 0; x < W; x++, i++) {
      var under = y > D + 8 ? 0.5 : 1;
      var dx = Math.max(Math.abs(x - cx) - 60, 0), dy = Math.max(Math.abs(y - (D - 33)) - 16, 0);
      lightMon[i] = under * 1.05 / (1 + (dx * dx + dy * dy * 1.6) / 1500);
      if (lampX !== null) {
        var lx = x - lampX, ly = y - (D - 21);
        var cone = ly > 0 ? Math.max(0, Math.min(1, (ly * 1.5 + 12 - Math.abs(lx)) / 10)) : 0;
        var r = lx * lx + ly * ly;
        lightLamp[i] = (y > D + 8 ? 0.2 : 1) * (cone * 0.95 / (1 + r / 1100) + 0.5 / (1 + r / 1800));
      }
      if (win) {
        dx = Math.max(Math.abs(x - cx) - win.w / 2, 0); dy = Math.max(win.y - y, y - win.y - win.h, 0);
        lightWin[i] = under * 0.5 / (1 + (dx * dx + dy * dy) / 900);
        lightSun[i] = under * 0.9 / (1 + (dx * dx + dy * dy) / 5000);
      }
    }
  }

  /* Left monitor: an editor that writes code. */
  var typed = { line: 5, col: 0, next: 0 };
  function editor(t) {
    if (t > typed.next && act.stand === 0) {
      typed.col++;
      var line = CODE[typed.line % CODE.length];
      typed.next = t + 0.05 + Math.random() * 0.09;
      if (typed.col > line.length) { typed.line++; typed.col = 0; typed.next = t + 0.35 + Math.random() * 0.5; }
      typing = t;
    }
    m = 1;
    var x = mon.x + 2, y = mon.y + 2;
    rect(x, y, 73, 45, 0x12283a); rect(x, y, 73, 5, 0x1d3e55);
    rect(x + 2, y + 1, 14, 4, 0x12283a); rect(x + 4, y + 2, 9, 1, 0xd8eef4); rect(x + 19, y + 2, 10, 1, 0x5f8fa5); rect(x + 32, y + 2, 7, 1, 0x5f8fa5);
  }
  function write(s, x, y, c) { pen.fillStyle = c; pen.fillText(s, x, y); }
  function code() {
    var left = 2 * S, top = 7 * S + 4, gutter = type.char * 3, rows = ROWS + 1, colsLeft = COLS - 2;
    pen.save();
    pen.beginPath(); pen.rect(left, 0, 73 * S, 47 * S); pen.clip();
    for (var r = 0; r < rows; r++) {
      var n = typed.line - rows + 1 + r, at = ((n % CODE.length) + CODE.length) % CODE.length, s = CODE[at];
      var x = left + type.pad + gutter, y = top + r * type.line;
      if (r === rows - 1) {
        s = s.slice(0, typed.col);
        pen.fillStyle = '#1a3a50'; pen.fillRect(left, y - 1, 73 * S, type.line);
      }
      write(('  ' + (at + 1)).slice(-2), left + type.pad, y, '#4d7c92');
      (s.match(/\w+|\W/g) || []).reduce(function (i, w) {
        write(w, x + i * type.char, y, KEYWORD.test(w) ? '#ff9dba' : /^\w/.test(w) ? (s[i + w.length] === '(' ? '#8fe3ee' : '#e3f3f7') : '#8fbccb');
        return i + w.length;
      }, 0);
      if (r === rows - 1) { pen.fillStyle = '#fff'; pen.fillRect(x + s.length * type.char, y, 2, type.size * 1.15); }
    }
    pen.restore();
  }
  // Text on both monitors, with everything that stands in front of them cut out.
  function sharpText(t) {
    pen.setTransform(type.dpr, 0, 0, type.dpr, 0, 0);
    pen.clearRect(0, 0, screens.width, screens.height);
    pen.font = type.font; pen.textBaseline = 'top';
    code(); shell(t);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    for (var y = 0; y < mon.h; y++) for (var x = 0; x < term.x + term.w - mon.x; x++) {
      var front = mat[(mon.y + y) * W + mon.x + x];
      if (front === 2 || front === 4) pen.clearRect(x * type.block, y * type.block, type.block, type.block);
    }
  }

  /* Right monitor: a small terminal that really takes input. A see-through text field
     lies over it, so phones open their keyboard and screen readers can use it too. */
  var field = document.getElementById('terminal'), log = document.getElementById('terminal-log');
  var DATA = JSON.parse(document.getElementById('terminal-data').textContent);
  var lines = [], queue = [], page = 0, past = [], at = 0;

  function clean(s) { return String(s).toUpperCase().replace(/&/g, 'AND').replace(/[^A-Z0-9 .,:;(){}\[\]=+\-*\/$><_!?'"#%@]/g, ''); }
  function wrap(s) {
    var rows = [], row = '';
    String(s).split(' ').forEach(function (word) {
      while (word.length > COLS) { if (row) rows.push(row); rows.push(word.slice(0, COLS)); word = word.slice(COLS); row = ''; }
      if (!row) row = word; else if ((row + ' ' + word).length <= COLS) row += ' ' + word; else { rows.push(row); row = word; }
    });
    return rows.concat(row);
  }
  function say() {
    for (var i = 0; i < arguments.length; i++) {
      queue = queue.concat(wrap(arguments[i]));
      var p = document.createElement('p'); p.textContent = arguments[i]; log.appendChild(p);
    }
    while (log.children.length > 30) log.firstChild.remove();
    if (still.matches) print(1e4);
  }
  function print(chars) {            // types the waiting lines out, one screen at a time
    while (queue.length && chars > 0 && page < ROWS) {
      if (!print.open) { lines.push(''); print.open = true; }
      var last = lines.length - 1, whole = queue[0];
      var more = Math.min(chars, whole.length - lines[last].length);
      lines[last] = whole.slice(0, lines[last].length + more); chars -= more + 1;
      if (lines[last] === whole) { queue.shift(); print.open = false; page++; }
    }
    lines = lines.slice(-40);
  }
  function next() { page = 0; if (still.matches) print(1e4); }

  function go(id) { return function () { field.blur(); document.getElementById(id).scrollIntoView(); }; }
  function visit(url) { return function () { say('Opening ' + url.replace(/^https:\/\//, '')); window.open(url, '_blank', 'noopener'); }; }
  function theme(to) { return function () { if (isLight() !== (to === 'light')) document.querySelector('.theme-toggle').click(); else say('Already ' + to + '.'); }; }
  function post(n) {
    var p = DATA.posts[n - 1];
    if (!p) { say('Pick 1 to ' + DATA.posts.length + '.'); return; }
    say('Opening ' + p.title); setTimeout(function () { location.href = '/' + p.url; }, 500);
  }
  var SECTIONS = { ABOUT: 'about', WORK: 'work', SKILLS: 'skills', BLOG: 'writing', CONTACT: 'contact' };
  var ABOUT = "Parsa Amini, blockchain and backend engineer. Writing code for 6 years, since I was 15. Now building Wisp.";
  var WISP = 'Wisp: a private off-ramp payment gateway with fiat coverage and a privacy layer.';
  var COMMANDS = {
    HELP: function () { say('about, work, skills, blog, wisp', 'contact, github, x, telegram', 'open 1: read an article', 'cd work: jump to a section', 'theme, lamp, rain, cat, clear'); },
    ABOUT: function () { say(ABOUT); },
    WORK: function () { DATA.jobs.forEach(function (j) { say(j.name + ': ' + j.status); }); say('Type cd work for more.'); },
    SKILLS: function (arg) {
      var found = DATA.skills.filter(function (g) { return clean(g.group) === arg; });
      (found.length ? found : DATA.skills).forEach(function (g) { say(g.group + ': ' + g.items.join(', ')); });
    },
    BLOG: function (arg) {
      if (arg) return post(parseInt(arg, 10));
      DATA.posts.forEach(function (p, i) { say(i + 1 + ' ' + p.title.split(/: | \(/)[0]); });
      say('Type open 1 to read.');
    },
    CONTACT: function () { say("Want to chat? DM me on X and I'll get back to you.", 'Type x, telegram, github or medium.'); },
    WISP: function () { say(WISP); },
    GITHUB: visit('https://github.com/ParsaAminpour'), X: visit('https://x.com/megaparsa'),
    TELEGRAM: visit('https://t.me/antonyjnr'), MEDIUM: visit('https://medium.com/@parsaamini'),
    OPEN: function (arg) {
      var name = resolve(arg);
      if (/^\d+$/.test(arg)) post(+arg);
      else if (SECTIONS[name]) go(SECTIONS[name])();
      else if (/^(GITHUB|X|TELEGRAM|MEDIUM)$/.test(name)) COMMANDS[name]('');
      else say('Try open 1 or open github.');
    },
    CD: function (arg) {
      var name = resolve(arg.replace(/^[.\/]+|\/$/g, ''));
      if (SECTIONS[name]) go(SECTIONS[name])(); else say(/^[.\/~]*$/.test(arg) ? 'You are home.' : 'No such place.');
    },
    LS: function () { say('about/ work/ skills/ blog/ contact/', 'wisp.md Vault.sol main.go'); },
    CAT: function (arg) {
      var file = arg.replace(/\.\w+$/, '').replace(/\/$/, '');
      if (!arg) { blinkUntil = now + 0.7; say('Meow.'); }
      else if (file === 'VAULT' || file === 'MAIN') say('Look left. I am still writing it.');
      else if (SECTIONS[file] || file === 'WISP') COMMANDS[file]('');
      else say('No such file.');
    },
    THEME: function () { document.querySelector('.theme-toggle').click(); },
    LIGHT: theme('light'), DARK: theme('dark'),
    LAMP: function () { lampOn = !lampOn; },
    RAIN: function () { rainOn = !rainOn; say(act.day > 0.5 ? 'Not in the morning.' : rainOn ? 'Rain is back.' : 'Rain stopped.'); },
    CLEAR: function () { lines = []; queue = []; log.textContent = ''; },
    HISTORY: function () { say.apply(null, past.slice(-8)); },
    WHOAMI: function () { say('A guest. Welcome.'); },
    PWD: function () { say('/home/guest'); },
    DATE: function () { var d = new Date(); say(d.toDateString() + ', ' + d.toTimeString().slice(0, 5)); },
    ECHO: function (arg, raw) { say(raw || '...'); },
    NEOFETCH: function () { say('os: night shift', 'shell: parsash', 'lang: go, solidity', 'cat: 1', 'sunlight: 0%'); },
    PING: function () { say('pong'); },
    HI: function () { say("Hey! I'm Parsa. Type help to look around."); },
    GM: function () { say(act.light ? 'gm. Sadly.' : 'gm'); },
    TESLA: function () {             // the lamp dips for a moment
      wink.TESLA = now + 0.7; say('High voltage. Do not touch.');
      if (!still.matches) lampLevel = 0;
    },
    EINSTEIN: function () { wink.EINSTEIN = now + 0.7; say('Relatively serious infrastructure.'); },
    THANKS: function () { say('Any time.'); },
    HIRE: function () { say("Let's talk. DM me on X: type x."); },
    EMAIL: function () { say('The inbox is on X. Type x or telegram.'); },
    COFFEE: function () { say('The mug is empty. Again.'); },
    GIT: function () { say('Nothing to commit. Try github.'); },
    GO: function (arg) { if (SECTIONS[resolve(arg)]) COMMANDS.CD(arg); else say('go build: ok'); },
    FORGE: function () { say('Compiling... no warnings. Suspicious.'); },
    SUDO: function () { say('Nice try.'); },
    RM: function () { say('Not on my machine.'); },
    VIM: function () { say('No way out.'); },
    EXIT: function () { say('Stay a while.'); }
  };
  // Other words people try, and whole questions.
  var ALIAS = {
    NIKOLA: 'TESLA', ALBERT: 'EINSTEIN', '?': 'HELP', MAN: 'HELP', COMMANDS: 'HELP', MENU: 'HELP', START: 'HELP', BIO: 'ABOUT', ME: 'ABOUT', PARSA: 'ABOUT', JOBS: 'WORK', EXPERIENCE: 'WORK', PROJECTS: 'WORK',
    RESUME: 'WORK', CV: 'WORK', STACK: 'SKILLS', TECH: 'SKILLS', POSTS: 'BLOG', ARTICLES: 'BLOG', WRITING: 'BLOG', PUBLICATIONS: 'BLOG', SOCIALS: 'CONTACT', SOCIAL: 'CONTACT',
    TWITTER: 'X', DM: 'CONTACT', MAIL: 'EMAIL', READ: 'OPEN', DIR: 'LS', LL: 'LS', CLS: 'CLEAR', HELLO: 'HI', HEY: 'HI', YO: 'HI', SUP: 'HI', SALAM: 'HI', MORNING: 'GM',
    THX: 'THANKS', TIME: 'DATE', QUIT: 'EXIT', LOGOUT: 'EXIT', NANO: 'VIM', VI: 'VIM', EMACS: 'VIM', SU: 'SUDO', MEOW: 'CAT', TEA: 'COFFEE', CARGO: 'FORGE', NPM: 'FORGE', MAKE: 'FORGE'
  };
  var QUESTIONS = [
    [/WHO ?AM ?I/, 'WHOAMI'], [/\b(HIRE|HIRING|FREELANCE|AVAILABLE|OFFER)\b/, 'HIRE'], [/WISP|BUILDING/, 'WISP'], [/\bE?MAIL\b/, 'EMAIL'],
    [/\b(CONTACT|REACH|TALK|CHAT|MESSAGE)\b/, 'CONTACT'], [/\b(SKILLS?|STACK|LANGUAGES?|TECH|SOLIDITY|RUST|GOLANG)\b/, 'SKILLS'],
    [/\b(WORK|WORKED|JOBS?|EXPERIENCE|PROJECTS?|COMPAN(Y|IES))\b/, 'WORK'], [/\b(BLOG|ARTICLES?|POSTS?|READ|WRITE)\b/, 'BLOG'],
    [/WHO|ABOUT|YOURSELF|\bOLD\b|\bNAME\b/, 'ABOUT'], [/WHAT TIME|WHAT DAY/, 'DATE'], [/\b(HOW ARE|HELLO|HI|HEY)\b/, 'HI'], [/THANK/, 'THANKS'], [/HELP|WHAT CAN|HOW (DO|TO)/, 'HELP']
  ];
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function resolve(word) { return has(ALIAS, word) ? ALIAS[word] : has(COMMANDS, word) ? word : ''; }
  function distance(a, b) {          // how many letters differ, for typos
    var row = [], i, j;
    for (j = 0; j <= b.length; j++) row[j] = j;
    for (i = 1; i <= a.length; i++) {
      var corner = row[0]; row[0] = i;
      for (j = 1; j <= b.length; j++) { var up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, corner + (a[i - 1] === b[j - 1] ? 0 : 1)); corner = up; }
    }
    return row[b.length];
  }
  function run(text) {
    queue = []; print.open = false; page = 0;
    var raw = text.trim().replace(/\s+/g, ' ');
    lines.push('$ ' + raw.slice(-(COLS - 2)));
    if (!raw) return;
    if (past[past.length - 1] !== raw) past.push(raw);
    text = clean(raw).trim() || '?';
    at = past.length;
    var words = text.replace(/^\//, '').split(' '), name = resolve(words[0]), arg = words.slice(1).join(' ');
    var asks = words.length > 2 || /\?$/.test(text) ? QUESTIONS.filter(function (q) { return q[0].test(text); })[0] : null;
    if (asks && !/^(ECHO|CAT|CD|OPEN|SUDO|RM|GIT)$/.test(name)) { COMMANDS[asks[1]](''); return; }
    if (name) { COMMANDS[name](arg, raw.split(' ').slice(1).join(' ')); return; }
    if (/^\d+$/.test(text)) { if (text === '42') say('The answer.'); else post(+text); return; }
    asks = QUESTIONS.filter(function (q) { return q[0].test(text); })[0];
    if (asks) { COMMANDS[asks[1]](''); return; }
    var close = Object.keys(COMMANDS).map(function (c) { return [distance(words[0], c), c]; }).sort(function (a, b) { return a[0] - b[0]; })[0];
    if (words[0].length > 2 && close[0] <= 2) say('Did you mean ' + close[1].toLowerCase() + '?'); else say('Not found: ' + raw.split(' ')[0].slice(0, 24), 'Type help.');
  }
  function set(text) { field.value = text; field.setSelectionRange(text.length, text.length); }
  field.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    var ctrl = e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'Enter') { if (queue.length && !field.value) next(); else { run(field.value); set(''); } }
    else if (e.key === 'Tab' && field.value && !e.shiftKey) {
      var typed = clean(field.value), word = typed.split(' ').pop();
      var fits = Object.keys(typed === word ? COMMANDS : SECTIONS).filter(function (c) { return c.indexOf(word) === 0; });
      if (fits.length === 1) set(field.value.slice(0, field.value.length - word.length) + fits[0].toLowerCase() + ' '); else if (fits.length) { page = 0; say(fits.join(' ').toLowerCase()); }
    }
    else if (e.key === 'ArrowUp' && past.length) { at = Math.max(0, at - 1); set(past[at]); }
    else if (e.key === 'ArrowDown' && past.length) { at = Math.min(past.length, at + 1); set(past[at] || ''); }
    else if (ctrl && e.key === 'l') COMMANDS.CLEAR();
    else if (ctrl && e.key === 'c' && field.selectionStart === field.selectionEnd) { queue = []; print.open = false; set(''); }
    else if (e.key === 'Escape') field.blur();
    else return;
    e.preventDefault();
    if (still.matches) show();
  });
  ['input', 'focus', 'blur', 'click'].forEach(function (type) {
    field.addEventListener(type, function () {
      if (type === 'click' && queue.length && page >= ROWS) next();
      if (still.matches) show();
    });
  });
  // Typing anywhere on the first screen goes to the terminal.
  addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !visible || e.key === ' ' || e.key.length !== 1) return;
    var a = document.activeElement;
    if (a && a.matches('input, textarea, select')) return;
    field.focus({ preventScroll: true });
  });

  function terminal(t) {
    m = 1;
    var x = term.x + 2, y = term.y + 2, active = document.activeElement === field;
    rect(x, y, 73, 45, 0x0d2129); rect(x, y, 73, 5, active ? 0x2c6470 : 0x1b3d47);
    rect(x + 2, y + 2, 1, 1, 0xff8fb0); rect(x + 4, y + 2, 1, 1, 0xe8d9a8); rect(x + 6, y + 2, 1, 1, 0x67e8c0);
  }
  function shell(t) {
    var active = document.activeElement === field, shown = lines.slice(-ROWS);
    var x = (term.x - mon.x + 2) * S + type.pad, top = 7 * S + 4, y = top + shown.length * type.line;
    shown.forEach(function (s, i) { write(s, x, top + i * type.line, s.slice(0, 2) === '$ ' ? '#ffffff' : '#7df0cd'); });
    if (queue.length && !field.value) {
      if (page >= ROWS) {
        var more = touch ? 'Tap for more' : 'Enter for more';
        pen.fillStyle = '#67e8c0'; pen.fillRect(x - 4, y - 1, more.length * type.char + 8, type.line);
        write(more, x, y + 1, '#0d2129');
      }
      return;
    }
    var line = '$ ' + field.value.slice(-(COLS - 3));
    write(line, x, y, '#ffffff');
    if (t % 1 < 0.6) { pen.fillStyle = active ? '#ffffff' : '#67e8c0'; pen.fillRect(x + line.length * type.char, y - 1, type.char, type.size * 1.2); }
  }

  function cat(t) {
    var x = catX, y = D - 12, fur = 0x2c3742, lit = 0x50606e;
    m = 0;
    var sway = Math.sin(t * 1.1) * 2.4;
    for (var k = 0; k < 13; k++) rect(x + 6 + Math.sin(k / 4) * 3 + sway * k * k / 150, y - 2 + k, 2, 1, k > 10 ? 0xdfe6ea : fur);
    sprite(x - 7, y - 17, [
      '.f.......f.....', '.ff.....ff.....', '.fpf...fpf.....', '.fffffffff.....', 'lffffffffff....', 'lffffffffff....',
      'lffffffffff....', '.fffffffff.....', '..fffffff......', '..lfffffff.....', '.lfffwfffff....', '.lffwwwffffff..',
      '.lffwwwfffffff.', '.lfffwffffffff.', '.lffffffffffff.', '..fffffffffff..', '..wwffwwfffff..'
    ], { f: fur, l: lit, p: 0x9c6478, w: 0xdfe6ea });
    m = 1;
    if (now > blinkUntil && t % 5.3 > 0.16) {
      var look = Math.max(-1, Math.min(1, Math.round(((act.stand ? cx - 39 + act.x : pointer[0]) - x) / 40)));
      [-4, 1].forEach(function (o) { rect(x - 1 + o, y - 12, 3, 2, 0xbff2c8); rect(x + o + look, y - 12, 1, 2, 0x10202a); });
    }
    m = 0;
    px(x - 2, y - 9, 0xc47890);
  }

  /* Sun and curtain. Nothing here is a fixed timeline: each frame he only looks at
     what is left to do and moves towards it at a limited speed. So the theme can be
     switched at any moment, as often as you like, and he just turns around. */
  var HOME = -39, GRIP = 15;         // where he sits, and how far his hand is from his body
  var act = { light: false, since: 0, goal: 0, day: 0, shut: 0, x: 0, v: 0, stand: 0, reach: 0, holding: false, phase: 0 };
  function ease(v) { return v * v * (3 - 2 * v); }
  function toward(v, to, step) { return v < to ? Math.min(to, v + step) : Math.max(to, v - step); }
  function isLight() {
    var set = document.documentElement.dataset.theme;
    return set ? set === 'light' : matchMedia('(prefers-color-scheme: light)').matches;
  }
  function handX(shut) { return -60 + (win.w + 1) * shut - GRIP - HOME; }   // his position when holding the curtain there
  function settle(light) {           // jump to the end result
    act.light = light; act.goal = act.day = act.shut = light ? 1 : 0;
    act.x = act.v = act.stand = act.reach = 0; act.holding = false;
  }
  function walk(to, dt) {
    var want = Math.max(-105, Math.min(105, (to - act.x) * 7));
    act.v += Math.max(-520 * dt, Math.min(520 * dt, want - act.v));
    act.x += act.v * dt; act.phase += Math.abs(act.v) * dt * 0.16;
    if (Math.abs(to - act.x) < 0.8 && Math.abs(act.v) < 14) { act.x = to; act.v = 0; return true; }
    return false;
  }
  function live(dt) {
    act.day = toward(act.day, act.light ? 1 : 0, dt / 1.5);
    // He reacts once the theme has stayed the same for a moment.
    var goal = act.light ? 1 : 0;
    if (goal !== act.goal && now - act.since > (goal ? 1.5 : 0.7)) {
      act.goal = goal;
      if (goal && act.shut < 1) { page = 0; say('My eyes!'); }
    }
    if (!win) { act.shut = act.goal; act.x = act.v = act.stand = act.reach = 0; act.holding = false; return; }
    if (act.shut !== act.goal) {
      act.stand = toward(act.stand, 1, dt / 0.45);
      if (act.holding) {
        var there = walk(handX(act.goal), dt);
        act.shut = there ? act.goal : Math.max(0, Math.min(1, (act.x - handX(0)) / (handX(1) - handX(0))));
        if (there) act.holding = false; else if (act.shut === act.goal) act.shut += act.goal ? -0.001 : 0.001;
      } else if (act.stand === 1) {
        var near = walk(handX(act.shut), dt);
        act.reach = toward(act.reach, near || Math.abs(handX(act.shut) - act.x) < 14 ? 1 : 0, dt / 0.2);
        if (near && act.reach === 1) act.holding = true;
      }
    } else {
      act.holding = false;
      act.reach = toward(act.reach, 0, dt / 0.2);
      if (act.x === 0 && act.v === 0 || walk(0, dt)) act.stand = toward(act.stand, 0, dt / 0.45);
    }
  }
  var switches = [];
  function themeChanged() {
    var light = isLight();
    if (light === act.light) return;
    act.light = light; act.since = now;
    try { sessionStorage.setItem('scene', light ? 'light' : 'dark'); } catch (e) {}
    switches = switches.filter(function (t) { return Date.now() - t < 4000; }).concat(Date.now());
    if (switches.length > 5) { page = 0; say('Make up your mind.'); switches = []; }
    if (still.matches) { settle(light); show(); }
  }

  /* Morning over the night view: colours, sun, clouds. */
  function morning() {
    var k = ease(act.day), dawn = Math.sin(Math.PI * act.day), w = win.w, h = win.h;
    if (k === 0) return;
    var sx = w * 0.33, sy = h * (0.85 - 0.57 * k), clouds = [[0.1, 0.2, 13], [0.62, 0.13, 17], [0.9, 0.36, 11]];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = y * w + x, o = ((win.y + y) * W + win.x + x) * 3, r = dayView[i * 3], g = dayView[i * 3 + 1], b = dayView[i * 3 + 2];
      var dither = BAYER[(y & 3) * 4 + (x & 3)];
      if (skyMask[i]) {
        var d = Math.sqrt((x - sx) * (x - sx) + (y - sy) * (y - sy));
        if (d < 8.5) { r = 255; g = 250; b = 222; }
        else {
          var halo = Math.floor(Math.max(0, 1 - d / 34) * 5 + dither) / 5 * 0.6;
          r += (255 - r) * halo; g += (246 - g) * halo; b += (214 - b) * halo;
        }
        for (var c = 0; c < 3; c++) {
          var q = clouds[c], px0 = ((q[0] * w + now * 1.3) % (w + 50)) - 25, dx = (x - px0) / q[2], dy = (y - q[1] * h) / 4;
          if (dy < 0.5 && dx * dx + dy * dy < 0.75 + 0.35 * Math.sin(dx * 6 + c)) { r = 246; g = 251; b = 253; if (dy > 0.1) { r = 214; g = 232; b = 241; } }
        }
      }
      var warm = dawn * y / h;       // a little pink while the sun comes up
      buf[o] = Math.min(255, buf[o] + (r - buf[o]) * k + 70 * warm);
      buf[o + 1] = Math.min(255, buf[o + 1] + (g - buf[o + 1]) * k + 12 * warm);
      buf[o + 2] = Math.min(255, buf[o + 2] + (b - buf[o + 2]) * k + 26 * warm);
    }
  }

  function curtain() {
    var x0 = win.x - 7, top = win.y - 7, bottom = win.y + win.h, hand = bottom - 20, open = 13, full = win.w + 14;
    m = 0;
    rect(x0 - 3, top - 2, full + 6, 2, 0x8b99a5); rect(x0 - 5, top - 3, 2, 4, 0xb9c9d2); rect(x0 + full + 3, top - 3, 2, 4, 0xb9c9d2);
    var w = open + (full - open) * act.shut, pull = act.holding ? act.v : 0;
    for (var y = top; y < bottom; y++) {
      // the cloth trails behind the hand that pulls it
      var edge = Math.max(9, Math.min(full, w - pull * 0.11 * Math.abs(y - hand) / 50));
      for (var x = 0; x < edge; x++) {
        var fold = Math.sin(x / edge * Math.PI * 18 + Math.sin(y * 0.07) * 0.5);
        m = 3;
        px(x0 + x, y, y > bottom - 3 ? 0x4a3f61 : fold > 0.45 ? 0x8676a6 : fold > -0.4 ? 0x6b5c88 : 0x4d4268);
      }
    }
    m = 0;
    for (x = 1; x < w; x += Math.max(2, w / 9)) rect(x0 + x, top - 2, 1, 3, 0xd6e0e6);
  }

  function limb(x0, y0, x1, y1, bend, c) {
    var mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2 + 2;
    for (var k = 0; k <= 24; k++) {
      var t = k / 24, u = 1 - t, w = t > 0.6 ? 5 : 6;
      rect(Math.round(u * u * x0 + 2 * u * t * mx + t * t * x1 - w / 2), Math.round(u * u * y0 + 2 * u * t * my + t * t * y1 - w / 2), w, w, c);
    }
    rect(Math.round(x1) - 2, Math.round(y1) - 2, 5, 5, 0x9a7466);
  }
  function person(t) {
    var s = ease(act.stand), moving = Math.min(1, Math.abs(act.v) / 60);
    var x = cx + HOME + Math.round(act.x), beat = act.stand === 0 && Math.sin(t * 5.2) > 0.2 ? 1 : 0;
    var busy = t - typing < 0.25 ? Math.floor(t * 12) % 2 : 0, step = Math.sin(act.phase);
    var top = D - 18 - Math.round(40 * s - Math.abs(step) * moving), y = top - 21 + beat, half = 27 - Math.round(8 * s), i, j;
    m = 2;
    if (act.stand > 0) {             // legs
      var hip = top + 44 + Math.round(6 * s);
      [-1, 1].forEach(function (side) {
        var lift = Math.max(0, side * step) * 3 * moving, swing = side * step * 6 * moving;
        for (j = hip; j < H - 5 - lift; j++) rect(Math.round(x + side * 6 - 5 + swing * (j - hip) / (H - hip)), j, 10, 1, 0x33435a);
        rect(Math.round(x + side * 6 - 6 + swing), Math.round(H - 8 - lift), 12, 5, 0xb9c9d2);
      });
    }
    // shoulders and hoodie
    for (j = 0; j < 46 + 6 * s; j++) {
      var wide = Math.min(half, 9 + Math.sqrt(j) * 5.4) | 0;
      rect(x - wide, top + j, wide * 2 + 1, 1, 0x3b5568);
      if (j > 4) { rect(x - wide + 7, top + j, 1, 1, 0x2a3e4e); rect(x + wide - 7, top + j, 1, 1, 0x2a3e4e); }
    }
    if (act.stand < 0.12) { rect(x - 33, D + 2 - busy, 9, 6, 0x3b5568); rect(x + 25, D + 1 + busy, 9, 6, 0x3b5568); }
    else {
      var swingArm = step * 5 * moving, sy = top + 8, hy = top + 8 + 33 * s + 14 * (1 - s), r = ease(act.reach);
      var gx = x + GRIP + 2, gy = win ? win.y + win.h - 20 : hy;
      limb(x - half + 3, sy, x - half - 1 - swingArm, hy, -3, 0x46627a);
      limb(x + half - 3, sy, x + half + 1 + swingArm + (gx - x - half - 1 - swingArm) * r, hy + (gy - hy) * r, 3 + 5 * r, 0x46627a);
    }
    oval(x, top + 3, 13, 5, 0x2f4658); oval(x, top + 1, 10, 4, 0x243646);
    rect(x - 4, top - 6, 9, 7, 0x9a7466);
    // head
    oval(x, y + 10, 10, 11, 0x1f1a22);
    rect(x - 8, y + 17, 17, 3, 0x1f1a22);
    [[-6, 4, 5], [-3, 2, 7], [1, 3, 8], [5, 5, 6], [-1, 11, 6], [4, 12, 5], [-7, 11, 4]].forEach(function (h) { rect(x + h[0], y + h[1], 1, h[2], 0x3a3140); });
    rect(x + 2, y - 3, 3, 2, 0x1f1a22); rect(x - 4, y - 2, 4, 2, 0x1f1a22);
    // headphones
    for (i = -11; i <= 11; i++) {
      var arc = y + 8 - Math.round(Math.sqrt(1 - i * i / 132) * 11.5);
      rect(x + i, arc, 1, Math.abs(i) > 8 ? 4 : 2, 0xc8d4db);
    }
    [-14, 10].forEach(function (o) { round(x + o, y + 7, 5, 10, 2, 0xc8d4db); rect(x + o + (o < 0 ? 3 : 0), y + 8, 2, 8, 0x52626e); });
    m = 4; rect(x - 13, y + 11, 1, 2, 0x67e8c0); rect(x + 13, y + 11, 1, 2, 0x67e8c0);
    m = 0;
  }
  function chair() {
    var x = cx + HOME, i, j;
    m = 2;
    rect(x - 3, D + 34, 7, 30, 0x121920);
    round(x - 22, D - 4, 45, 42, 7, 0x1d2832);
    round(x - 19, D - 1, 39, 36, 5, 0x2d3c49);
    for (j = 0; j < 34; j++) for (i = -17; i <= 17; i++) if ((i + j * 2) % 4 === 0) px(x + i, D + j, 0x1f2b35);
    rect(x - 1, D + 3, 3, 33, 0x1d2832); rect(x - 14, D + 20, 29, 2, 0x1d2832);
    rect(x - 33, D + 14, 10, 3, 0x1a242d); rect(x + 24, D + 14, 10, 3, 0x1a242d);
    rect(x - 27, D + 17, 3, 19, 0x1a242d); rect(x + 25, D + 17, 3, 19, 0x1a242d);
    round(x - 27, D + 34, 55, 9, 4, 0x232f3a);
    m = 0;
  }

  var now = 0;
  function show() {
    var t = now, i, j, x, y;
    buf = new Uint8Array(base); mat = new Uint8Array(baseMat);

    if (win) {
      m = 1;
      morning();
      if (act.day < 0.25) city.forEach(function (l) { if (Math.sin(t * 0.13 + l[3]) > 0.5) px(l[0], l[1], l[2]); });
      if (city.beacon && act.day < 0.6 && t % 2 < 1) px(city.beacon[0], city.beacon[1], 0xff6f91);
      if (flash > 0.02) for (i = 0; i < win.h * 0.55; i++) for (x = (i & 1); x < win.w; x += 2) {
        if (flash > BAYER[(i & 3) * 4 + (x & 3)]) px(win.x + x, win.y + i, 0x4f7f95);
      }
      if (rainOn) rain.forEach(function (r, n) {
        if (n >= rain.length * (1 - act.day * 1.6)) return;   // the rain thins out as the sun rises
        var ry = Math.floor((r[1] + t * 95 * r[2]) % (win.h + 8)) - 4, rx = r[0] - ry * 0.1 + 4;
        for (j = 0; j < 4 * r[2]; j++) if (ry + j >= 0 && ry + j < win.h) px(win.x + rx, win.y + ry + j, r[2] > 1.3 ? 0x5f95a6 : 0x31586a);
      });
      windowFrame(); curtain(); windowSill();
      // Clock on the sill: the visitor's own time, PM by night and AM by day.
      // The hours spin forward while the sun rises and back while it sets.
      var d = new Date(), mins = Math.floor((d.getHours() % 12 + 12) * 60 + d.getMinutes() + ease(act.day) * 720) % 1440;
      var hour = Math.floor(mins / 60), two = function (n) { return ('0' + n).slice(-2); };
      var time = two(hour % 12 || 12) + (t % 2 < 1 || act.day % 1 ? ':' : ' ') + two(mins % 60);
      rect(win.x + 5, win.y + win.h - 10, 36, 10, 0x1c252e); rect(win.x + 5, win.y + win.h - 10, 36, 1, 0x566673);
      m = 1; letters(win.x + 8, win.y + win.h - 7, time, 0xff8fb0); letters(win.x + 31, win.y + win.h - 7, hour < 12 ? 'AM' : 'PM', hour < 12 ? 0xffe3a0 : 0x8fb4ff); m = 0;
    }
    editor(t); terminal(t);
    m = 1;
    px(mon.x + 72, mon.y + 47, 0x67e8c0); px(term.x + 72, term.y + 47, 0x67e8c0);
    if (rackX !== null) rackLights(rackX, D + 13, 46, H - D - 20, t);
    if (floorRack !== null) rackLights(floorRack, D - 88, 36, 81 + H - D, t + 9);
    if (scopeX !== null) {
      rect(scopeX + 3, D - 22, 19, 16, 0x0c2a28);
      for (i = 0; i < 19; i += 6) rect(scopeX + 3 + i, D - 22, 1, 16, 0x15403b);
      rect(scopeX + 3, D - 14, 19, 1, 0x15403b);
      for (i = 0; i < 19; i++) px(scopeX + 3 + i, D - 14 + Math.sin(i * 0.62 + t * 4) * 5 * (0.6 + 0.4 * Math.sin(t * 0.7)), 0x86ffc9);
    }
    if (lampX !== null) {
      for (j = 0; j < 7; j++) { x = 6 + j * 0.75 | 0; rect(lampX - x, D - 28 + j, x * 2 + 1, 1, lampLevel > 0.4 ? [0x2f8f74, 0x3aa585, 0x49bd97, 0x5ed0a9, 0x7de2bd, 0xa4f1d2, 0xe9fff5][j] : [0x1c4a41, 0x1f5248, 0x1f5248, 0x235b50, 0x235b50, 0x1c4a41, 0x163a34][j]); }
      m = 0; rect(lampX - 1, D - 30, 3, 2, 0xc9c48e);
    }
    if (board) winks();
    m = 0;
    if (catX !== null) cat(t);
    person(t); chair();

    // light everything, in dithered steps
    var out = image.data, lamp = lampLevel * 0.95, steps = 22;
    var sun = ease(act.day) * (1 - 0.94 * act.shut), gap = 1 - 0.85 * act.shut, behind = ease(act.day);
    for (y = 0, i = 0; y < H; y++) for (x = 0; x < W; x++, i++) {
      var k = i * 3, o = i * 4, r = buf[k], g = buf[k + 1], b = buf[k + 2], mt = mat[i];
      if (mt !== 1 && mt !== 4) {
        var a = lightMon[i], l = lightLamp[i] * lamp, s = lightWin[i] * (0.35 + flash * 1.5) * gap, u = lightSun[i] * sun;
        if (mt === 2) {              // seen from behind: dark, with a bright edge
          var edge = (mat[i - 1] !== 2 || mat[i + 1] !== 2 || mat[i - W] !== 2) && y < D + 12;
          a = edge ? 1.25 : y < D ? 0.48 : 0.42; l *= 0.5; u *= edge ? 1 : 0.45;
        }
        var dither = BAYER[(y & 3) * 4 + (x & 3)];
        a = Math.floor(a * steps + dither) / steps; l = Math.floor(l * steps + dither) / steps; s = Math.floor(s * steps + dither) / steps; u = Math.floor(u * steps + dither) / steps;
        r *= 0.24 + a * 0.40 + l * 0.50 + s * 0.45 + u * 0.78;
        g *= 0.27 + a * 0.64 + l * 0.78 + s * 0.65 + u * 0.74;
        b *= 0.34 + a * 0.78 + l * 0.62 + s * 0.80 + u * 0.64;
        if (mt === 3 && y >= win.y && x >= win.x && x < win.x + win.w) {   // sunlight through the cloth
          r += buf[k] * 0.42 * behind; g += buf[k + 1] * 0.30 * behind; b += buf[k + 2] * 0.24 * behind;
        }
      }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    sharpText(t);
  }

  var visible = true, raf = 0, last = 0, storm = 14;
  function frame(ms) {
    raf = requestAnimationFrame(frame);
    // about 20 frames a second, like the old machines, and more while he moves
    if (ms - last < (act.stand || act.day % 1 ? 30 : 48)) return;
    var dt = Math.min(ms - last, 100) / 1000;
    last = ms; now += dt;
    lampLevel += ((lampOn ? 1 : 0) - lampLevel) * 0.35;
    flash *= 0.86;
    live(dt); print(9);
    if (rainOn && act.day === 0 && now > storm) { flash = 0.7; storm = now + 18 + Math.random() * 22; }   // a single soft flash, far apart
    show();
  }
  function update() {
    cancelAnimationFrame(raf);
    if (visible && !still.matches) raf = requestAnimationFrame(frame);
  }

  function target(e) {
    var r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / S, y = (e.clientY - r.top) / S;
    pointer = [x, y];
    if (lampX !== null && Math.abs(x - lampX) < 13 && y > D - 34 && y < D + 3) return 'LAMP';
    if (catX !== null && Math.abs(x - catX) < 12 && y > D - 32 && y < D + 3) return 'CAT';
    if (board && x > board.x && x < board.x + BOARD.w && y > board.y && y < board.y + BOARD.h) return x < board.x + 36 ? 'TESLA' : 'EINSTEIN';
  }
  hero.addEventListener('pointermove', function (e) { hero.style.cursor = target(e) ? 'pointer' : ''; }, { passive: true });
  hero.addEventListener('click', function (e) {
    var hit = target(e);
    if (!hit) return;
    page = 0; COMMANDS[hit]('');
    if (still.matches) { lampLevel = lampOn ? 1 : 0; show(); }
  });

  layout();
  say('Hello, friend.', touch ? 'Tap here and type help.' : 'Type help to look around.');

  // Start where this visit last left the room, so the scene only plays when the theme changed.
  var before = null;
  try { before = sessionStorage.getItem('scene'); } catch (e) {}
  if (still.matches || before === null && !isLight()) settle(isLight());
  else { settle(before === 'light'); if (before === null) act.day = 1; themeChanged(); switches = []; }
  try { sessionStorage.setItem('scene', isLight() ? 'light' : 'dark'); } catch (e) {}
  new MutationObserver(themeChanged).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', themeChanged);
  addEventListener('pageshow', function (e) { if (e.persisted) themeChanged(); });

  new ResizeObserver(function () { layout(); show(); }).observe(hero);
  if (document.fonts) document.fonts.ready.then(function () { layout(); show(); });
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (!visible && document.activeElement === field) field.blur(); update(); }).observe(hero);
  still.addEventListener('change', update);
})();
