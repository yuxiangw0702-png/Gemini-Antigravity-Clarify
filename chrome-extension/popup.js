const DEFAULT_SETTINGS = {
  mode: 'smart',
  intensity: 'normal',
  timing: 'before',
  maxQuestions: 3,
  uiLanguage: 'zh',
  language: 'auto',
  preset: 'general',
  customPrompt: '',
  hideSuffix: true,
  autoHideRawList: true
};

const I18N = {
  zh: {
    subtitle: '先澄清需求，再精准回答',
    modeTitle: '追问模式',
    modeSmart: '智能追问',
    recommended: '推荐',
    modeSmartDesc: '需求模糊或复杂时提问，简单明确的问题直接回答',
    modeAlways: '每次都追问',
    modeAlwaysDesc: '每次发送提问都触发选项澄清（提交选项后不再循环）',
    modeOff: '不追问（已关闭）',
    modeOffDesc: '暂停自动追问，仍可手动点击解析页面里的选项',
    timingTitle: '提问时机',
    timingBefore: '回答前提问',
    timingBeforeSub: '先给选项，提交后再作答',
    timingAfter: '回答后提问',
    timingAfterSub: '先完整回答，末尾附追问',
    intensityTitle: '提问强度',
    intensityBrief: '简略',
    intensityBriefSub: '1-2 题',
    intensityNormal: '普通',
    intensityNormalSub: '2-3 题',
    intensityDetailed: '细致',
    intensityDetailedSub: '3-5 题',
    presetTitle: '场景预设',
    presetGeneral: '通用澄清',
    presetStudy: '学习备考',
    presetCoding: '编程技术',
    presetWriting: '写作润色',
    presetResearch: '调研分析',
    presetPlanning: '规划方案',
    presetBrainstorm: '创意脑暴',
    presetCustom: '自定义重点',
    presetHintGeneral: '通用模式：自动围绕目标、背景与输出偏好提问',
    presetHintStudy: '侧重：当前基础、目标考试/分数、可用时间与薄弱项',
    presetHintCoding: '侧重：语言框架、运行环境、约束条件与代码输出形式',
    presetHintWriting: '侧重：目标读者、语体/学术风格、篇幅结构与重点',
    presetHintResearch: '侧重：对比维度、决策标准、信息深度与呈现格式',
    presetHintPlanning: '侧重：时间周期、预算资源、优先级与执行颗粒度',
    presetHintBrainstorm: '侧重：受众定位、风格调性、创新尺度与落地限制',
    presetHintCustom: '使用下方自定义的追问侧重点引导 Gemini 提问',
    questionLangTitle: '追问语言',
    langAuto: '跟随提问语言',
    langZh: '始终简体中文',
    langEn: 'Always English',
    customPromptTitle: '自定义追问侧重点',
    customPromptPlaceholder: '例如：优先确认我的预算、时间限制和输出格式',
    hideSuffix: '在聊天记录中自动折叠注入的澄清指令',
    autoHideRaw: '回答前模式渲染卡片时自动收起原文本列表',
    manualParse: '手动解析最新回复',
    saved: '已保存',
    badgeSmart: '智能追问',
    badgeAlways: '每次追问',
    badgeOff: '已关闭',
    langSwitchBtn: 'EN'
  },
  en: {
    subtitle: 'Clarify intent, get sharper answers',
    modeTitle: 'Clarify Mode',
    modeSmart: 'Smart Clarify',
    recommended: 'Recommended',
    modeSmartDesc: 'Ask when ambiguous or complex; answer simple prompts directly',
    modeAlways: 'Always Clarify',
    modeAlwaysDesc: 'Ask clarifying options on every prompt (never loops on answers)',
    modeOff: 'Off (No Questions)',
    modeOffDesc: 'Pause auto-injection; manual option parsing stays available',
    timingTitle: 'Question Timing',
    timingBefore: 'Ask Before',
    timingBeforeSub: 'Questions only, answer after submit',
    timingAfter: 'Ask After',
    timingAfterSub: 'Full answer first, questions at end',
    intensityTitle: 'Question Depth',
    intensityBrief: 'Brief',
    intensityBriefSub: '1-2 Qs',
    intensityNormal: 'Normal',
    intensityNormalSub: '2-3 Qs',
    intensityDetailed: 'Detailed',
    intensityDetailedSub: '3-5 Qs',
    presetTitle: 'Focus Preset',
    presetGeneral: 'General',
    presetStudy: 'Study & Exam',
    presetCoding: 'Coding & Tech',
    presetWriting: 'Writing',
    presetResearch: 'Research & Analysis',
    presetPlanning: 'Planning',
    presetBrainstorm: 'Brainstorm',
    presetCustom: 'Custom Focus',
    presetHintGeneral: 'Balanced questions on goals, context, and preferences',
    presetHintStudy: 'Focuses on current level, target score, time, and weak areas',
    presetHintCoding: 'Focuses on stack, environment, constraints, and code format',
    presetHintWriting: 'Focuses on audience, tone/register, length, and emphasis',
    presetHintResearch: 'Focuses on criteria, decision factors, depth, and format',
    presetHintPlanning: 'Focuses on timeline, budget/resources, and priorities',
    presetHintBrainstorm: 'Focuses on audience, vibe, boldness, and constraints',
    presetHintCustom: 'Uses your custom clarification focus below',
    questionLangTitle: 'Question Language',
    langAuto: 'Match Prompt',
    langZh: 'Simplified Chinese',
    langEn: 'Always English',
    customPromptTitle: 'Custom Clarification Focus',
    customPromptPlaceholder: 'e.g. Always confirm budget, timeline, and desired output format',
    hideSuffix: 'Auto-fold injected clarify prompt in chat history',
    autoHideRaw: 'Auto-collapse raw text list when pre-answer card renders',
    manualParse: 'Parse Latest Reply',
    saved: 'Saved',
    badgeSmart: 'Smart',
    badgeAlways: 'Always',
    badgeOff: 'Off',
    langSwitchBtn: '中文'
  }
};

let currentUiLang = 'zh';
let customSaveTimer = null;

function t(key) {
  const dict = I18N[currentUiLang] || I18N.zh;
  return dict[key] || I18N.zh[key] || key;
}

function applyI18n(lang) {
  currentUiLang = lang === 'en' ? 'en' : 'zh';
  document.documentElement.lang = currentUiLang === 'en' ? 'en' : 'zh-CN';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  document.getElementById('custom-prompt').placeholder = t('customPromptPlaceholder');
  document.getElementById('ui-lang-btn').textContent = t('langSwitchBtn');
}

function updateBadge(mode) {
  const badge = document.getElementById('status-badge');
  const map = { smart: t('badgeSmart'), always: t('badgeAlways'), off: t('badgeOff') };
  badge.textContent = map[mode] || map.smart;
  badge.className = 'badge ' + mode;
  document.getElementById('active-options').classList.toggle('disabled', mode === 'off');
}

function toggleCustomPromptVisibility(preset) {
  const keyMap = {
    general: 'presetHintGeneral',
    study: 'presetHintStudy',
    coding: 'presetHintCoding',
    writing: 'presetHintWriting',
    research: 'presetHintResearch',
    planning: 'presetHintPlanning',
    brainstorm: 'presetHintBrainstorm',
    custom: 'presetHintCustom'
  };
  document.getElementById('preset-hint').textContent = t(keyMap[preset] || 'presetHintGeneral');
  document.getElementById('custom-prompt-wrap').classList.toggle('hidden', preset !== 'custom');
}

function showSaved() {
  const toast = document.getElementById('save-toast');
  toast.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.remove('show'), 1200);
}

function setRadio(name, value) {
  const el = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (el) el.checked = true;
}

function getRadio(name, fallback) {
  const el = document.querySelector(`input[name="${name}"]:checked`);
  return el ? el.value : fallback;
}

function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (s) => {
    applyI18n(s.uiLanguage);
    setRadio('mode', s.mode);
    setRadio('timing', s.timing);
    setRadio('intensity', s.intensity);
    document.getElementById('preset').value = s.preset || 'general';
    document.getElementById('language').value = s.language || 'auto';
    document.getElementById('custom-prompt').value = s.customPrompt || '';
    document.getElementById('hide-suffix').checked = Boolean(s.hideSuffix);
    document.getElementById('auto-hide-raw').checked = s.autoHideRawList !== false;
    toggleCustomPromptVisibility(s.preset);
    updateBadge(s.mode);
  });
}

function saveSettings() {
  const mode = getRadio('mode', DEFAULT_SETTINGS.mode);
  const intensity = getRadio('intensity', DEFAULT_SETTINGS.intensity);
  const maxMap = { brief: 2, normal: 3, detailed: 5 };
  const next = {
    mode,
    intensity,
    timing: getRadio('timing', DEFAULT_SETTINGS.timing),
    maxQuestions: maxMap[intensity] || 3,
    uiLanguage: currentUiLang,
    language: document.getElementById('language').value || 'auto',
    preset: document.getElementById('preset').value || 'general',
    customPrompt: document.getElementById('custom-prompt').value.trim(),
    hideSuffix: document.getElementById('hide-suffix').checked,
    autoHideRawList: document.getElementById('auto-hide-raw').checked
  };
  toggleCustomPromptVisibility(next.preset);
  updateBadge(next.mode);
  chrome.storage.sync.set(next, showSaved);
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();

  document.getElementById('ui-lang-btn').addEventListener('click', () => {
    const nextLang = currentUiLang === 'zh' ? 'en' : 'zh';
    applyI18n(nextLang);
    toggleCustomPromptVisibility(document.getElementById('preset').value);
    updateBadge(getRadio('mode', DEFAULT_SETTINGS.mode));
    saveSettings();
  });

  ['mode', 'timing', 'intensity'].forEach((name) => {
    document.querySelectorAll(`input[name="${name}"]`).forEach((el) => {
      el.addEventListener('change', saveSettings);
    });
  });

  ['preset', 'language', 'hide-suffix', 'auto-hide-raw'].forEach((id) => {
    document.getElementById(id).addEventListener('change', saveSettings);
  });

  document.getElementById('custom-prompt').addEventListener('input', () => {
    clearTimeout(customSaveTimer);
    customSaveTimer = setTimeout(saveSettings, 350);
  });

  document.getElementById('manual-parse-btn').addEventListener('click', () => {
    if (!chrome.tabs) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'GC_MANUAL_PARSE' }, () => {
          void chrome.runtime.lastError;
        });
      }
    });
  });
});
