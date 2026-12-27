/* SURVEY 共享工具：密码哈希 / GitHub API / Token 解密 / 文件上传 */
(function (global) {
  'use strict';

  // 查看器访问密码的 SHA-256（不存明文）
  var ACCESS_HASH = 'bc51f0cac3a0372f52292cb948ba650552acae5deee2cb030860795fc76f0ba0';
  var FIXED_IV = '0123456789abcdef';

  function sha256(input) {
    var K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    var bytes = Array.from(new TextEncoder().encode(String(input)));
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 0x100000000);
    var lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);

    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var w = new Array(64);
    function ror(x, n) { return (x >>> n) | (x << (32 - n)); }

    for (var off = 0; off < bytes.length; off += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) |
               (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (i = 16; i < 64; i++) {
        var s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }

  function checkAccessPassword(pwd) { return sha256(pwd) === ACCESS_HASH; }

  function encodePath(p) {
    return String(p || '').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean).map(function (seg) {
      return encodeURIComponent(seg);
    }).join('/');
  }

  function apiHeaders(token) {
    var h = { 'Accept': 'application/vnd.github+json' };
    if (token) h['Authorization'] = 'Bearer ' + token;
    return h;
  }

  async function apiJSON(url, token, options) {
    var opts = Object.assign({}, options || {});
    opts.headers = Object.assign(apiHeaders(token || ''), opts.headers || {});
    var resp = await fetch(url, opts);
    var text = await resp.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!resp.ok) {
      var err = new Error((data && data.message) || ('HTTP ' + resp.status));
      err.status = resp.status;
      err.body = data;
      throw err;
    }
    return data;
  }

  function utf8ToBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function loadCryptoJS() {
    if (global.CryptoJS && global.CryptoJS.AES) return global.CryptoJS;
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.1.1/crypto-js.min.js';
      s.onload = function () {
        if (global.CryptoJS && global.CryptoJS.AES) resolve(global.CryptoJS);
        else reject(new Error('加密库加载失败'));
      };
      s.onerror = function () { reject(new Error('无法加载加密库，请检查网络')); };
      document.head.appendChild(s);
    });
  }

  // 从同域 GITHUB_COMMIT 页面读取密文（不复制密文到新目录）
  async function getCipherText() {
    if (global.SURVEY_CIPHER && global.SURVEY_CIPHER.length > 100) return global.SURVEY_CIPHER;
    var candidates = [
      '../GITHUB_COMMIT/index.html',
      '../GITHUB_COMMIT_fix/index.html',
      './GITHUB_COMMIT/index.html'
    ];
    for (var i = 0; i < candidates.length; i++) {
      try {
        var resp = await fetch(candidates[i]);
        if (!resp.ok) continue;
        var html = await resp.text();
        var m = html.match(/var\s+CIPHER_TEXT\s*=\s*"([^"]+)"/);
        if (m && m[1].length > 100) return m[1];
      } catch (_) { /* try next */ }
    }
    return '';
  }

  async function decryptToken(password) {
    var cipher = await getCipherText();
    if (!cipher) throw new Error('未找到加密 Token 数据，请手动填写 Token');
    var C = await loadCryptoJS();
    var iv = C.enc.Utf8.parse(FIXED_IV);
    var data = cipher.trim();
    for (var i = 0; i < 10; i++) {
      var out = C.AES.decrypt(data, password, { iv: iv, mode: C.mode.CBC, padding: C.pad.Pkcs7 });
      if (!out.sigBytes) throw new Error('密码不正确');
      data = out.toString(C.enc.Utf8);
    }
    var token = data.trim();
    if (!token.startsWith('github_pat_') || token.length < 40) throw new Error('密码不正确');
    return token;
  }

  async function uploadFile(cfg) {
    var token = cfg.token, owner = cfg.owner, repo = cfg.repo, branch = cfg.branch || 'main';
    var path = cfg.path.replace(/^\/+|\/+$/g, '');
    var url = 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' +
      encodeURIComponent(repo) + '/contents/' + encodePath(path);
    var payload = { message: cfg.message || ('add: ' + path), content: utf8ToBase64(cfg.content), branch: branch };
    // 若文件已存在，自动取 SHA 更新
    try {
      var exist = await apiJSON(url + '?ref=' + encodeURIComponent(branch), token);
      if (exist && exist.sha) payload.sha = exist.sha;
    } catch (_) { /* 不存在即新建 */ }
    var res = await apiJSON(url, token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    return res;
  }

  async function listTree(cfg) {
    var url = 'https://api.github.com/repos/' + encodeURIComponent(cfg.owner) + '/' +
      encodeURIComponent(cfg.repo) + '/git/trees/' + encodeURIComponent(cfg.branch || 'main') + '?recursive=1';
    var data = await apiJSON(url, cfg.token || '');
    return (data && data.tree) || [];
  }

  global.SurveyCommon = {
    ACCESS_HASH: ACCESS_HASH,
    sha256: sha256,
    checkAccessPassword: checkAccessPassword,
    encodePath: encodePath,
    apiHeaders: apiHeaders,
    apiJSON: apiJSON,
    utf8ToBase64: utf8ToBase64,
    decryptToken: decryptToken,
    uploadFile: uploadFile,
    listTree: listTree
  };
})(window);
