/**
 * Gemini Clarify — content.js
 * 注入于 https://gemini.google.com/*
 * 依赖先加载的 parser.js (window.GeminiClarifyParser)
 */
(function () {
  'use strict';

  const P = window.GeminiClarifyParser;
  if (!P) {
    console.warn('[Gemini Clarify] GeminiClarifyParser 未加载，跳过初始化。');
    return;
  }

  const MODE_ORDER = ['smart', 'always', 'off'];
  const PRESET_ORDER = ['general', 'study', 'coding', 'writing', 'research', 'planning', 'brainstorm'];
  const UI_TEXT = {
    zh: {
      mode: { smart: '智能追问', always: '每次追问', off: '已关闭' },
      timing: { before: '回答前', after: '回答后' },
      intensity: { brief: '简略', normal: '普通', detailed: '细致' },
      preset: {
        general: '通用', study: '备考', coding: '编程', writing: '写作',
        research: '调研', planning: '规划', brainstorm: '脑暴', custom: '自定义'
      },
      toastMode: (m) => `追问模式：${m}`,
      toastTiming: (v) => `提问时机：${v}提问`,
      toastPreset: (p) => `场景预设：${p}`,
      fabPresetTitle: '点击切换追问场景预设',
      toastNoInput: '未找到 Gemini 输入框，请手动粘贴发送',
      toastFilled: '已填入输入框，可修改后手动发送',
      toastParsed: '已生成选项卡片',
      toastNoOptions: '最新回复中未识别到可点击选项',
      single: '单选',
      multi: '多选',
      customPlaceholder: '自定义补充（可选）',
      extraPlaceholder: '还有其他补充说明吗？（可选，⌘/Ctrl + Enter 提交）',
      cardCount: (n, isAfter) => (isAfter ? `${n} 个后续优化问题` : `${n} 个澄清问题`),
      showRaw: '查看原文',
      hideRaw: '隐藏原文',
      dismiss: '收起',
      progress: (d, total) => `已选 ${d} / ${total} 题（未选题将由 Gemini 自动决定）`,
      skipBtn: '跳过直接回答',
      fillBtn: '仅填入输入框',
      submitBefore: '提交并发送',
      submitAfter: '提交并优化',
      submittedSkip: '已跳过澄清，等待回答',
      submittedDone: '已提交选择',
      skipPrompt: '不用追问了，请直接按默认最佳方式给出完整回答。',
      foldClosed: '已附带澄清指令 ▾',
      foldOpen: '收起澄清指令 ▴',
      fabModeTitle: '点击切换追问模式（快捷键 Alt + Q）',
      fabTimingTitle: '点击切换：回答前提问 / 回答后提问',
      fabParse: '解析选项',
      fabParseTitle: '手动解析最新一条回复中的选项'
    },
    en: {
      mode: { smart: 'Smart', always: 'Always', off: 'Off' },
      timing: { before: 'Before', after: 'After' },
      intensity: { brief: 'Brief', normal: 'Normal', detailed: 'Detailed' },
      preset: {
        general: 'General', study: 'Study', coding: 'Coding', writing: 'Writing',
        research: 'Research', planning: 'Plan', brainstorm: 'Ideas', custom: 'Custom'
      },
      toastMode: (m) => `Clarify mode: ${m}`,
      toastTiming: (v) => `Timing: Ask ${v} Answering`,
      toastPreset: (p) => `Preset: ${p}`,
      fabPresetTitle: 'Click to cycle focus preset',
      toastNoInput: 'Gemini input box not found',
      toastFilled: 'Filled into input box — edit and send when ready',
      toastParsed: 'Clarification card rendered',
      toastNoOptions: 'No clickable options found in the latest reply',
      single: 'Single',
      multi: 'Multi',
      customPlaceholder: 'Custom note (optional)',
      extraPlaceholder: 'Anything else to add? (optional, ⌘/Ctrl + Enter to submit)',
      cardCount: (n, isAfter) => (isAfter ? `${n} follow-up Qs` : `${n} clarifying Qs`),
      showRaw: 'Show Raw',
      hideRaw: 'Hide Raw',
      dismiss: 'Dismiss',
      progress: (d, total) => `${d} / ${total} answered (unselected auto-decided)`,
      skipBtn: 'Skip & Answer',
      fillBtn: 'Fill Input',
      submitBefore: 'Submit & Send',
      submitAfter: 'Refine Answer',
      submittedSkip: 'Skipped — awaiting answer',
      submittedDone: 'Submitted',
      skipPrompt: 'Please skip clarifying questions and provide the full answer directly.',
      foldClosed: 'Clarify prompt attached ▾',
      foldOpen: 'Hide clarify prompt ▴',
      fabModeTitle: 'Click to cycle mode (Shortcut: Alt + Q)',
      fabTimingTitle: 'Click to toggle Ask Before / Ask After',
      fabParse: 'Parse',
      fabParseTitle: 'Manually parse options from the latest reply'
    }
  };

  let settings = Object.assign({}, P.DEFAULT_SETTINGS);
  let bypassNextIntercept = false;
  let toastEl = null;
  let toastTimer = null;

  function ui() {
    return UI_TEXT[settings.uiLanguage === 'en' ? 'en' : 'zh'];
  }

  // ---------- Settings Sync ----------

  function loadSettings(cb) {
    if (!chrome || !chrome.storage || !chrome.storage.sync) {
      if (cb) cb(settings);
      return;
    }
    chrome.storage.sync.get(P.DEFAULT_SETTINGS, (stored) => {
      settings = Object.assign({}, P.DEFAULT_SETTINGS, stored || {});
      if (cb) cb(settings);
    });
  }

  function saveSettingPatch(patch) {
    Object.assign(settings, patch);
    if (chrome && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set(patch);
    }
  }

  function saveMode(nextMode) {
    saveSettingPatch({ mode: nextMode });
    showToast(ui().toastMode(ui().mode[nextMode] || nextMode));
  }

  function cycleMode() {
    const idx = MODE_ORDER.indexOf(settings.mode);
    saveMode(MODE_ORDER[(idx + 1) % MODE_ORDER.length]);
  }

  if (chrome && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      let changed = false;
      Object.keys(changes).forEach((k) => {
        if (k in P.DEFAULT_SETTINGS) {
          settings[k] = changes[k].newValue;
          changed = true;
        }
      });
      if (changed) {
        scheduleScan(120);
      }
    });
  }

  // ---------- Theme & Toast Helpers ----------

  function isDarkTheme() {
    const root = document.documentElement;
    const body = document.body;
    if (
      (root && (root.classList.contains('dark-theme') || root.getAttribute('data-theme') === 'dark')) ||
      (body && (body.classList.contains('dark-theme') || body.classList.contains('dark')))
    ) {
      return true;
    }
    try {
      const bg = body ? window.getComputedStyle(body).backgroundColor : '';
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (m) {
        const lum = (Number(m[1]) * 299 + Number(m[2]) * 587 + Number(m[3]) * 114) / 1000;
        return lum < 128;
      }
    } catch (_err) {
      // ignore
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function syncThemeClasses() {
    const dark = isDarkTheme();
    document.querySelectorAll('.gc-card, .gc-toast, .gc-suffix-fold').forEach((el) => {
      el.classList.toggle('gc-dark', dark);
    });
  }

  function showToast(message) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'gc-toast';
      document.body.appendChild(toastEl);
    }
    toastEl.classList.toggle('gc-dark', isDarkTheme());
    toastEl.textContent = message;
    toastEl.classList.add('gc-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('gc-show');
    }, 1800);
  }

  // ---------- Gemini DOM Adapters ----------

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findInputBox() {
    const selectors = [
      'rich-textarea .ql-editor[contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      '[role="textbox"][contenteditable="true"]',
      'textarea[aria-label]',
      'textarea'
    ];
    for (let i = 0; i < selectors.length; i++) {
      const list = document.querySelectorAll(selectors[i]);
      for (let j = list.length - 1; j >= 0; j--) {
        if (isVisible(list[j])) return list[j];
      }
    }
    return null;
  }

  function findSendButton() {
    const selectors = [
      'button.send-button',
      'button[data-test-id="send-button"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="发送"]',
      'button[mattooltip*="Send"]',
      'button[mattooltip*="发送"]'
    ];
    for (let i = 0; i < selectors.length; i++) {
      const list = document.querySelectorAll(selectors[i]);
      for (let j = list.length - 1; j >= 0; j--) {
        if (isVisible(list[j])) return list[j];
      }
    }
    return null;
  }

  function isGeminiStreaming() {
    const stopSelectors = [
      'button[aria-label*="Stop"]',
      'button[aria-label*="停止"]',
      'button.stop-button',
      '.stop-icon'
    ];
    for (let i = 0; i < stopSelectors.length; i++) {
      const el = document.querySelector(stopSelectors[i]);
      if (isVisible(el)) return true;
    }
    return false;
  }

  function getInputText(inputEl) {
    if (!inputEl) return '';
    if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
      return inputEl.value || '';
    }
    return (inputEl.innerText || inputEl.textContent || '').replace(/\u00a0/g, ' ');
  }

  function setInputText(inputEl, text) {
    if (!inputEl) return;
    inputEl.focus();
    if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
      inputEl.value = text;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    // Quill / contenteditable 编辑器：按行重建 <p> 节点，兼容 Angular 变更检测
    inputEl.textContent = '';
    const lines = String(text || '').split('\n');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < lines.length; i++) {
      const p = document.createElement('p');
      if (lines[i].length > 0) {
        p.textContent = lines[i];
      } else {
        p.appendChild(document.createElement('br'));
      }
      frag.appendChild(p);
    }
    inputEl.appendChild(frag);
    inputEl.classList.remove('ql-blank');
    inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  }

  function triggerNativeSend(inputEl) {
    bypassNextIntercept = true;
    setTimeout(() => {
      const btn = findSendButton();
      if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
        btn.click();
      } else if (inputEl) {
        inputEl.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        }));
      }
      setTimeout(() => {
        bypassNextIntercept = false;
      }, 200);
    }, 50);
  }

  function fillPromptOnly(text) {
    const inputEl = findInputBox();
    if (!inputEl) {
      showToast(ui().toastNoInput);
      return false;
    }
    setInputText(inputEl, text);
    showToast(ui().toastFilled);
    return true;
  }

  function sendPromptToGemini(text) {
    const inputEl = findInputBox();
    if (!inputEl) {
      showToast(ui().toastNoInput);
      return false;
    }
    setInputText(inputEl, text);
    triggerNativeSend(inputEl);
    return true;
  }

  // ---------- Send Interception ----------

  function shouldInjectForPrompt(rawText) {
    if (settings.mode === 'off') return false;
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return false;
    if (P.hasInjectedSuffix(trimmed) || P.isAnswerSubmission(trimmed)) return false;
    return true;
  }

  function interceptAndInject(event, inputEl) {
    if (bypassNextIntercept || !inputEl) return false;
    const raw = getInputText(inputEl);
    if (!shouldInjectForPrompt(raw)) return false;

    const suffix = P.buildClarifySuffix(settings, raw);
    if (!suffix) return false;

    event.preventDefault();
    event.stopImmediatePropagation();
    setInputText(inputEl, raw.trimEnd() + suffix);
    triggerNativeSend(inputEl);
    return true;
  }

  function setupSendInterceptors() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) {
        return;
      }
      const inputEl = findInputBox();
      if (!inputEl || !inputEl.contains(e.target)) return;
      interceptAndInject(e, inputEl);
    }, true);

    document.addEventListener('click', (e) => {
      if (bypassNextIntercept) return;
      const btn = findSendButton();
      if (!btn || !btn.contains(e.target)) return;
      const inputEl = findInputBox();
      if (!inputEl) return;
      interceptAndInject(e, inputEl);
    }, true);
  }

  // ---------- Clarification Card UI (Part 2A) ----------

  function createOptionButton(q, opt, state, onChange) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gc-option-btn';
    btn.dataset.key = opt.key;

    const keyEl = document.createElement('span');
    keyEl.className = 'gc-option-key';
    keyEl.textContent = opt.key;

    const textWrap = document.createElement('span');
    textWrap.className = 'gc-option-text';

    const labelEl = document.createElement('span');
    labelEl.className = 'gc-option-label';
    labelEl.textContent = opt.label;
    textWrap.appendChild(labelEl);

    if (opt.description) {
      const descEl = document.createElement('span');
      descEl.className = 'gc-option-desc';
      descEl.textContent = opt.description;
      textWrap.appendChild(descEl);
    }

    btn.appendChild(keyEl);
    btn.appendChild(textWrap);

    btn.addEventListener('click', () => {
      const sel = state[q.id];
      if (q.type === 'multi') {
        const i = sel.selected.indexOf(opt.key);
        if (i >= 0) sel.selected.splice(i, 1);
        else sel.selected.push(opt.key);
      } else {
        sel.selected = sel.selected[0] === opt.key ? [] : [opt.key];
      }
      onChange();
    });

    return btn;
  }

  function createQuestionBlock(q, idx, state, onChange) {
    state[q.id] = { selected: [], custom: '' };

    const block = document.createElement('div');
    block.className = 'gc-question';
    block.dataset.qid = q.id;

    const head = document.createElement('div');
    head.className = 'gc-question-head';

    const promptEl = document.createElement('div');
    promptEl.className = 'gc-question-prompt';
    promptEl.textContent = `${idx + 1}. ${q.prompt}`;

    const typeEl = document.createElement('span');
    typeEl.className = 'gc-question-type';
    typeEl.textContent = q.type === 'multi' ? ui().multi : ui().single;

    head.appendChild(promptEl);
    head.appendChild(typeEl);
    block.appendChild(head);

    const optList = document.createElement('div');
    optList.className = 'gc-options';
    const buttons = q.options.map((opt) => {
      const btn = createOptionButton(q, opt, state, () => {
        syncButtons();
        onChange();
      });
      optList.appendChild(btn);
      return btn;
    });
    block.appendChild(optList);

    function syncButtons() {
      const picked = state[q.id].selected;
      buttons.forEach((b) => {
        b.classList.toggle('gc-selected', picked.indexOf(b.dataset.key) >= 0);
      });
    }

    if (q.allowCustom !== false) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'gc-custom-input';
      input.placeholder = ui().customPlaceholder;
      input.addEventListener('input', () => {
        state[q.id].custom = input.value;
        onChange();
      });
      block.appendChild(input);
    }

    return block;
  }

  // ---------- Clarification Card Assembly & Answer Submit (Part 2B) ----------

  function countAnswered(questions, state) {
    let done = 0;
    for (let i = 0; i < questions.length; i++) {
      const s = state[questions[i].id];
      if (s && (s.selected.length > 0 || (s.custom && s.custom.trim()))) done++;
    }
    return done;
  }

  function renderClarifyCard(responseEl, parsed) {
    if (!responseEl || !parsed || !parsed.questions || !parsed.questions.length) return;
    if (responseEl.dataset.gcDismissed === '1') return;

    const existing = responseEl.nextElementSibling;
    const isExistingCard = existing && existing.classList && existing.classList.contains('gc-card');
    if (isExistingCard && existing.dataset.gcSubmitted === '1') return;
    if (responseEl.dataset.gcFingerprint === parsed.fingerprint && isExistingCard) return;
    if (isExistingCard) existing.remove();

    responseEl.dataset.gcFingerprint = parsed.fingerprint || '';
    const isAfter = Boolean(parsed.isTrailing);
    const shouldHideRaw = Boolean(settings.autoHideRawList && !isAfter);
    responseEl.classList.toggle('gc-raw-collapsed', shouldHideRaw);

    const state = {};
    const card = document.createElement('div');
    card.className = 'gc-card' + (isDarkTheme() ? ' gc-dark' : '');

    const header = document.createElement('div');
    header.className = 'gc-card-header';
    const title = document.createElement('div');
    title.className = 'gc-card-title';
    title.textContent = 'Gemini Clarify ';
    const badge = document.createElement('span');
    badge.className = 'gc-card-badge';
    badge.textContent = ui().cardCount(parsed.questions.length, isAfter);
    title.appendChild(badge);

    const headerActions = document.createElement('div');
    headerActions.className = 'gc-card-header-actions';

    if (!isAfter) {
      const rawBtn = document.createElement('button');
      rawBtn.type = 'button';
      rawBtn.className = 'gc-card-dismiss';
      rawBtn.textContent = shouldHideRaw ? ui().showRaw : ui().hideRaw;
      rawBtn.addEventListener('click', () => {
        const collapsed = responseEl.classList.toggle('gc-raw-collapsed');
        rawBtn.textContent = collapsed ? ui().showRaw : ui().hideRaw;
      });
      headerActions.appendChild(rawBtn);
    }

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'gc-card-dismiss';
    dismissBtn.textContent = ui().dismiss;
    dismissBtn.addEventListener('click', () => {
      responseEl.dataset.gcDismissed = '1';
      responseEl.classList.remove('gc-raw-collapsed');
      card.remove();
    });
    headerActions.appendChild(dismissBtn);
    header.appendChild(title);
    header.appendChild(headerActions);
    card.appendChild(header);

    const hintEl = document.createElement('span');
    hintEl.className = 'gc-footer-hint';
    function updateHint() {
      hintEl.textContent = ui().progress(countAnswered(parsed.questions, state), parsed.questions.length);
    }

    parsed.questions.forEach((q, idx) => {
      card.appendChild(createQuestionBlock(q, idx, state, updateHint));
    });
    updateHint();

    const extraInput = document.createElement('input');
    extraInput.type = 'text';
    extraInput.className = 'gc-extra-input';
    extraInput.placeholder = ui().extraPlaceholder;
    card.appendChild(extraInput);

    const footer = document.createElement('div');
    footer.className = 'gc-card-footer';
    const actions = document.createElement('div');
    actions.className = 'gc-footer-actions';

    const timingArg = isAfter ? 'after' : settings.timing;
    const buildReply = () => P.formatAnswers(parsed.questions, state, extraInput.value, settings.language, timingArg);

    const skipBtn = !isAfter ? document.createElement('button') : null;
    if (skipBtn) {
      skipBtn.type = 'button';
      skipBtn.className = 'gc-btn';
      skipBtn.textContent = ui().skipBtn;
      skipBtn.addEventListener('click', () => {
        if (sendPromptToGemini(`${P.ANSWER_MARKER}\n${ui().skipPrompt}`)) {
          markSubmitted(ui().submittedSkip);
        }
      });
      actions.appendChild(skipBtn);
    }

    const fillBtn = document.createElement('button');
    fillBtn.type = 'button';
    fillBtn.className = 'gc-btn';
    fillBtn.textContent = ui().fillBtn;
    fillBtn.addEventListener('click', () => fillPromptOnly(buildReply()));

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gc-btn gc-btn-primary';
    submitBtn.textContent = isAfter ? ui().submitAfter : ui().submitBefore;
    submitBtn.addEventListener('click', () => {
      if (sendPromptToGemini(buildReply())) markSubmitted(ui().submittedDone);
    });

    card.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !submitBtn.disabled) {
        e.preventDefault();
        submitBtn.click();
      }
    });

    function markSubmitted(label) {
      card.dataset.gcSubmitted = '1';
      card.classList.add('gc-submitted');
      submitBtn.disabled = true;
      fillBtn.disabled = true;
      if (skipBtn) skipBtn.disabled = true;
      submitBtn.textContent = label;
    }

    actions.appendChild(fillBtn);
    actions.appendChild(submitBtn);
    footer.appendChild(hintEl);
    footer.appendChild(actions);
    card.appendChild(footer);
    responseEl.insertAdjacentElement('afterend', card);
  }

  // ---------- History Suffix Folding & Response Observer (Part 3A) ----------

  let scanTimer = null;

  function findUserQueries() {
    const selectors = [
      'user-query .query-text',
      'user-query-content .query-text',
      '.query-text'
    ];
    const found = [];
    const seen = new Set();
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (!seen.has(el)) {
          seen.add(el);
          found.push(el);
        }
      });
    });
    return found;
  }

  function foldInjectedSuffixInQueries() {
    if (!settings.hideSuffix) return;
    const queries = findUserQueries();
    queries.forEach((el) => {
      if (el.dataset.gcFolded === '1') return;
      const raw = el.innerText || el.textContent || '';
      if (!P.hasInjectedSuffix(raw)) return;

      const parts = P.splitInjectedSuffix(raw);
      if (!parts.hasSuffix) return;

      el.dataset.gcFolded = '1';
      el.textContent = parts.originalText;

      const fold = document.createElement('div');
      fold.className = 'gc-suffix-fold' + (isDarkTheme() ? ' gc-dark' : '');

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'gc-suffix-toggle';
      toggle.textContent = ui().foldClosed;

      const body = document.createElement('div');
      body.className = 'gc-suffix-body';
      body.textContent = parts.suffixText;

      toggle.addEventListener('click', () => {
        const opened = fold.classList.toggle('gc-open');
        toggle.textContent = opened ? ui().foldOpen : ui().foldClosed;
      });

      fold.appendChild(toggle);
      fold.appendChild(body);
      el.appendChild(fold);
    });
  }

  function findModelResponses() {
    const selectors = [
      'model-response message-content',
      'message-content.model-response-text',
      '.model-response-text'
    ];
    const result = [];
    const seen = new Set();
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (!seen.has(el) && isVisible(el)) {
          seen.add(el);
          result.push(el);
        }
      });
    });
    return result;
  }

  function scanPage(forceManual) {
    syncThemeClasses();
    foldInjectedSuffixInQueries();

    if (!forceManual && isGeminiStreaming()) return 0;

    const responses = findModelResponses();
    if (!responses.length) return 0;

    const targets = forceManual ? [responses[responses.length - 1]] : responses.slice(-3);
    let rendered = 0;
    targets.forEach((el) => {
      if (forceManual) delete el.dataset.gcDismissed;
      const parsed = P.parseClarification(el, { strict: !forceManual });
      if (parsed) {
        renderClarifyCard(el, parsed);
        rendered++;
      }
    });
    return rendered;
  }

  function scheduleScan(delay) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => scanPage(false), delay || 450);
  }

  // ---------- Runtime Message, Shortcut & Init ----------

  function setupMessageListener() {
    if (!chrome || !chrome.runtime || !chrome.runtime.onMessage) return;
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === 'GC_MANUAL_PARSE') {
        const count = scanPage(true);
        showToast(count > 0 ? ui().toastParsed : ui().toastNoOptions);
        sendResponse({ ok: true, count });
      }
    });
  }

  function setupShortcut() {
    document.addEventListener('keydown', (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        cycleMode();
      }
    });
  }

  function isOwnExtensionNode(node) {
    if (!node || node.nodeType !== 1) return false;
    return Boolean(node.closest && node.closest('.gc-card, .gc-toast, .gc-suffix-fold'));
  }

  function setupObserver() {
    if (!document.body || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        if (!isOwnExtensionNode(mutations[i].target)) {
          scheduleScan(500);
          return;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function init() {
    loadSettings(() => {
      setupSendInterceptors();
      setupMessageListener();
      setupShortcut();
      setupObserver();
      scheduleScan(800);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
