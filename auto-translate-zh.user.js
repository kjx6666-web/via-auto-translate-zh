// ==UserScript==
// @name         Via 自动翻译为中文
// @namespace    https://github.com/kjx6666-web/via-auto-translate-zh
// @version      1.0.0
// @description  自动检测非中文网页并翻译为简体中文，支持一键切换原文/译文
// @author       kjx6666-web
// @homepageURL  https://github.com/kjx6666-web/via-auto-translate-zh
// @supportURL   https://github.com/kjx6666-web/via-auto-translate-zh/issues
// @updateURL    https://raw.githubusercontent.com/kjx6666-web/via-auto-translate-zh/main/auto-translate-zh.user.js
// @downloadURL  https://raw.githubusercontent.com/kjx6666-web/via-auto-translate-zh/main/auto-translate-zh.user.js
// @license      MIT
// @match        *://*/*
// @grant        GM_xmlhttpRequest
// @connect      api.interpreter.caiyunai.com
// @run-at       document-end
// ==/UserScript==

(function () {
  'use strict';

  if (window.__viaAutoTranslateLoaded) return;
  window.__viaAutoTranslateLoaded = true;

  // ================= 配置区（按需修改） =================
  const CONFIG = {
    // 彩云小译批量翻译接口地址（原生支持数组，响应极快）
    API_URL: 'https://api.interpreter.caiyunai.com/v1/translator',
    // 彩云小译 Token：内置为官方公开测试 Key，可能存在公共限流；
    // 建议替换为自己的 Token，获取方式见仓库 README
    TOKEN: '3975l6lr5pcbvidl6jl2',
    // 翻译方向：auto2zh 表示自动检测原文并翻译为简体中文
    TRANS_TYPE: 'auto2zh',
    // 单批最大字符数 / 单批最大文本节点数（控制单次请求体积）
    MAX_CHARS: 1200,
    MAX_ITEMS: 15,
    // 单次请求超时（毫秒）
    TIMEOUT_MS: 8000,
    // 中文占比阈值：中文字符占比超过该值则判定为中文，不翻译
    CHINESE_RATIO: 0.35,
    // 判断整页是否为中文时采样的正文长度
    SAMPLE_LENGTH: 800,
    // 新节点出现后延迟翻译的防抖时间（毫秒，适配瀑布流 / SPA）
    DEBOUNCE_MS: 600,
    // 报错提示（限流 / 超时）自动恢复为「译」的时间（毫秒）
    ERROR_TIP_MS: 3000
  };
  // =====================================================

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT',
    'SELECT', 'OPTION', 'CODE', 'PRE', 'SVG', 'CANVAS', 'IFRAME'
  ]);

  const originalTextMap = new WeakMap();
  const translatedNodes = new WeakSet();
  let isTranslated = false;
  let isTranslating = false;
  let observer = null;
  let debounceTimer = null;
  let errorTipTimer = null;

  // 判断文本是否主要为中文
  function isChineseText(text) {
    const clean = text.replace(/[\s\d\p{P}\p{S}]/gu, '');
    if (!clean) return true;
    const zhMatches = clean.match(/[\u4e00-\u9fff]/g);
    const zhCount = zhMatches ? zhMatches.length : 0;
    return zhCount / clean.length > CONFIG.CHINESE_RATIO;
  }

  // 判断整个页面是否已经是中文
  function isPageChinese() {
    const lang = (document.documentElement.lang || '').toLowerCase();
    if (lang.startsWith('zh')) return true;
    const sample = (document.body ? document.body.innerText : '').slice(0, CONFIG.SAMPLE_LENGTH);
    if (!sample.trim()) return true;
    return isChineseText(sample);
  }

  // 收集需要翻译的文本节点
  function collectTextNodes(root) {
    const nodes = [];
    if (!root) return nodes;

    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
          // 跳过作者声明不翻译的内容：translate="no" 属性或 notranslate 类名
          if (parent.closest && parent.closest('[translate="no"], .notranslate')) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest && parent.closest('#via-translate-btn')) {
            return NodeFilter.FILTER_REJECT;
          }
          const text = node.nodeValue;
          if (!text || !text.trim()) return NodeFilter.FILTER_REJECT;
          // 纯数字或纯符号跳过
          if (!/[a-zA-Z\u00C0-\u024F\u0400-\u04FF\u3040-\u30FF\uAC00-\uD7AF]/.test(text)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (translatedNodes.has(node)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let current;
    while ((current = walker.nextNode())) {
      nodes.push(current);
    }
    return nodes;
  }

  function httpPostJson(url, body, headers, timeoutMs) {
    timeoutMs = timeoutMs || CONFIG.TIMEOUT_MS;
    const payload = JSON.stringify(body);
    const doFetch = () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      return fetch(url, {
        method: 'POST',
        headers: headers,
        body: payload,
        signal: controller.signal
      })
        .then((res) => {
          clearTimeout(timer);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .catch((err) => {
          clearTimeout(timer);
          // fetch 超时（AbortError）统一转为 Timeout，方便上层识别
          if (err && err.name === 'AbortError') throw new Error('Timeout');
          throw err;
        });
    };

    // 优先使用油猴 / Via 的 GM_xmlhttpRequest（可跨域，不受页面 CSP 限制）
    if (typeof GM_xmlhttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'POST',
          url: url,
          headers: headers,
          data: payload,
          timeout: timeoutMs,
          onload: (res) => {
            if (res.status >= 200 && res.status < 300) {
              try {
                resolve(JSON.parse(res.responseText));
              } catch (e) {
                reject(e);
              }
            } else {
              reject(new Error('HTTP ' + res.status));
            }
          },
          onerror: (err) => reject(new Error('GM:' + (err && (err.error || err.statusText || err.status) ? (err.error || err.statusText || err.status) : JSON.stringify(err)))),
          ontimeout: () => reject(new Error('Timeout'))
        });
      });
    }
    // 兜底：原生 fetch
    return doFetch();
  }

  // 调用彩云小译批量接口（原生支持数组，响应极快）
  async function translateBatch(texts) {
    const data = await httpPostJson(
      CONFIG.API_URL,
      {
        source: texts,
        trans_type: CONFIG.TRANS_TYPE,
        request_id: 'via_translate',
        detect: true
      },
      {
        'Content-Type': 'application/json',
        'x-authorization': 'token ' + CONFIG.TOKEN
      },
      CONFIG.TIMEOUT_MS
    );

    if (data && Array.isArray(data.target) && data.target.length === texts.length) {
      return data.target;
    }
    throw new Error('Unexpected response: ' + JSON.stringify(data).slice(0, 80));
  }

  // 报错时悬浮球短暂显示提示，3 秒后自动恢复为「译」，方便点击重试
  function showErrorTip(text) {
    updateButton(text);
    clearTimeout(errorTipTimer);
    errorTipTimer = setTimeout(() => {
      if (!isTranslating && !isTranslated) updateButton('译');
    }, CONFIG.ERROR_TIP_MS);
  }

  async function translateNodes(nodes) {
    if (!nodes.length || isTranslating) return;
    isTranslating = true;
    updateButton('翻译中...');

    try {
      let batch = [];
      let batchLen = 0;

      const flush = async () => {
        if (!batch.length) return;
        const currentBatch = batch;
        batch = [];
        batchLen = 0;

        const texts = currentBatch.map((n) => n.nodeValue.trim());
        const results = await translateBatch(texts);

        currentBatch.forEach((node, idx) => {
          if (!originalTextMap.has(node)) {
            originalTextMap.set(node, node.nodeValue);
          }
          const orig = node.nodeValue;
          const leading = orig.match(/^\s*/)[0];
          const trailing = orig.match(/\s*$/)[0];
          if (results[idx]) {
            node.nodeValue = leading + results[idx].trim() + trailing;
          }
          translatedNodes.add(node);
        });
      };

      for (const node of nodes) {
        const len = node.nodeValue.trim().length;
        if ((batchLen + len > CONFIG.MAX_CHARS || batch.length >= CONFIG.MAX_ITEMS) && batch.length > 0) {
          await flush();
        }
        batch.push(node);
        batchLen += len;
      }
      await flush();

      isTranslated = true;
      updateButton('原文');
    } catch (err) {
      console.error('[Via 自动翻译] 翻译失败:', err);
      const msg = String(err && err.message ? err.message : err);
      if (/429/.test(msg)) {
        showErrorTip('限流'); // 并发限流：稍等片刻再点即可重试
      } else if (/Timeout/i.test(msg)) {
        showErrorTip('超时'); // 网络超时：点击悬浮球重试
      } else {
        showErrorTip('失败');
      }
    } finally {
      isTranslating = false;
    }
  }

  function restoreOriginal() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (originalTextMap.has(node)) {
        node.nodeValue = originalTextMap.get(node);
        translatedNodes.delete(node);
      }
    }
    isTranslated = false;
    updateButton('译');
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(() => {
      if (!isTranslated || isTranslating) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const newNodes = collectTextNodes(document.body);
        if (newNodes.length > 0) {
          translateNodes(newNodes);
        }
      }, CONFIG.DEBOUNCE_MS);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function createButton() {
    if (document.getElementById('via-translate-btn')) return;
    const btn = document.createElement('div');
    btn.id = 'via-translate-btn';
    btn.textContent = '译';
    Object.assign(btn.style, {
      position: 'fixed',
      right: '14px',
      bottom: '72px',
      zIndex: '2147483647',
      padding: '6px 10px',
      borderRadius: '18px',
      background: 'rgba(25, 118, 210, 0.88)',
      color: '#fff',
      fontSize: '13px',
      fontFamily: 'sans-serif',
      lineHeight: '1.2',
      boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      cursor: 'pointer',
      userSelect: 'none',
      backdropFilter: 'blur(4px)'
    });

    btn.addEventListener('click', () => {
      if (isTranslating) return;
      if (isTranslated) {
        restoreOriginal();
      } else {
        const nodes = collectTextNodes(document.body);
        translateNodes(nodes);
        startObserver();
      }
    });

    document.body.appendChild(btn);
  }

  function updateButton(text) {
    const btn = document.getElementById('via-translate-btn');
    if (btn) btn.textContent = text;
  }

  function init() {
    if (!document.body) return;
    createButton();
    if (!isPageChinese()) {
      const nodes = collectTextNodes(document.body);
      translateNodes(nodes);
      startObserver();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
