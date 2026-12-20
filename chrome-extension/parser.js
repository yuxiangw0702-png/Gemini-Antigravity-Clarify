/**
 * Gemini Clarify — parser.js
 * 负责：
 * 1. 生成注入给 Gemini 的澄清指令后缀，以及拆分/折叠聊天记录中的指令后缀
 * 2. 解析 Gemini 回复中的澄清问题与选项（兼容 JSON 代码块、Markdown 文本、DOM 列表）
 * 3. 将用户勾选的选项和自定义补充整理为回填回复
 */
(function (root) {
  'use strict';

  const DEFAULT_SETTINGS = {
    mode: 'smart', // 'smart' | 'always' | 'off'
    intensity: 'normal', // 'brief' | 'normal' | 'detailed'
    timing: 'before', // 'before' | 'after'
    maxQuestions: 3,
    uiLanguage: 'zh', // 'zh' | 'en'
    language: 'auto', // 'auto' | 'zh' | 'en'
    preset: 'general', // 'general' | 'study' | 'coding' | 'writing' | 'custom'
    customPrompt: '',
    hideSuffix: true,
    autoHideRawList: true
  };

  const SUFFIX_MARKER = '[Gemini Clarify]';
  const ANSWER_MARKER = '[Gemini Clarify Answers]';
  const TRAILING_MARKER = '[Clarify Questions]';

  const INTENSITY_CONFIG = {
    brief: {
      minQ: 1, maxQ: 2, optRange: '2-3',
      zh: '提问强度【简略】：只问 1-2 个最核心的关键问题，每题给 2-3 个极简选项。',
      en: 'Depth [Brief]: Ask only 1-2 essential questions with 2-3 short options each.'
    },
    normal: {
      minQ: 2, maxQ: 3, optRange: '3-4',
      zh: '提问强度【普通】：提 2-3 个平衡覆盖目标与偏好的问题，每题给 3-4 个清晰选项。',
      en: 'Depth [Normal]: Ask 2-3 balanced questions covering goals and preferences, 3-4 options each.'
    },
    detailed: {
      minQ: 3, maxQ: 5, optRange: '4-5',
      zh: '提问强度【细致】：深入拆解需求，提 3-5 个维度全面的问题（目标、背景、约束、风格/格式等），每题给 4-5 个带简短说明的选项（如「选项：简短说明」）。',
      en: 'Depth [Detailed]: Ask 3-5 thorough questions covering goals, context, constraints, and output format, with 4-5 options each (use "Option: short note").'
    }
  };

  const PRESET_HINTS = {
    general: { zh: '', en: '' },
    study: {
      zh: '场景侧重【学习备考】：重点确认当前基础、目标考试/分数、可用时间、薄弱项与期望学习方式。',
      en: 'Focus [Study & Exam]: Focus on current level, target exam/score, available time, weak areas, and study style.'
    },
    coding: {
      zh: '场景侧重【编程技术】：重点确认语言/框架、运行环境、性能或安全约束、以及期望的代码输出形式。',
      en: 'Focus [Coding & Tech]: Focus on language/framework, runtime environment, constraints, and desired code output.'
    },
    writing: {
      zh: '场景侧重【写作润色】：重点确认目标读者、语体/学术风格、篇幅结构与核心表达重点。',
      en: 'Focus [Writing]: Focus on audience, tone/register, structure/length, and key message emphasis.'
    },
    research: {
      zh: '场景侧重【调研分析】：重点确认对比维度、决策标准、信息深度、时效要求与结论呈现格式（如表格/要点）。',
      en: 'Focus [Research & Analysis]: Focus on comparison criteria, decision factors, depth, recency, and output format.'
    },
    planning: {
      zh: '场景侧重【规划方案】：重点确认时间周期、预算或资源约束、核心优先级与执行颗粒度。',
      en: 'Focus [Planning]: Focus on timeline, budget/resource limits, top priorities, and level of actionability.'
    },
    brainstorm: {
      zh: '场景侧重【创意头脑风暴】：重点确认目标受众、风格调性、保守还是激进创新，以及落地限制条件。',
      en: 'Focus [Brainstorm]: Focus on target audience, vibe/tone, conventional vs bold ideas, and practical constraints.'
    }
  };

  function resolveIntensity(intensity, maxQuestions) {
    const cfg = INTENSITY_CONFIG[intensity] || INTENSITY_CONFIG.normal;
    const cap = clampMaxQuestions(maxQuestions);
    const maxQ = Math.min(5, Math.max(cfg.minQ, Math.min(cfg.maxQ, cap)));
    return Object.assign({}, cfg, { maxQ });
  }

  function clampMaxQuestions(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_SETTINGS.maxQuestions;
    return Math.min(5, Math.max(2, Math.round(num)));
  }

  function detectLanguage(userText, langSetting) {
    if (langSetting === 'zh' || langSetting === 'en') return langSetting;
    const text = String(userText || '');
    const cjkCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const latinCount = (text.match(/[A-Za-z]/g) || []).length;
    if (cjkCount > 0 && cjkCount * 2 >= latinCount) return 'zh';
    if (latinCount > 0) return 'en';
    return 'zh';
  }

  function isAnswerSubmission(text) {
    return String(text || '').includes(ANSWER_MARKER);
  }

  function hasInjectedSuffix(text) {
    return String(text || '').includes(SUFFIX_MARKER);
  }

  function buildClarifySuffix(settings, userText) {
    const cfg = Object.assign({}, DEFAULT_SETTINGS, settings || {});
    if (cfg.mode === 'off') return '';

    const depth = resolveIntensity(cfg.intensity, cfg.maxQuestions);
    const lang = detectLanguage(userText, cfg.language);
    const isAlways = cfg.mode === 'always';
    const isAfter = cfg.timing === 'after';

    let focusHint = '';
    if (cfg.preset === 'custom' && String(cfg.customPrompt || '').trim()) {
      const custom = String(cfg.customPrompt).trim().slice(0, 200);
      focusHint = lang === 'en' ? `Custom focus: ${custom}` : `自定义追问重点：${custom}`;
    } else if (PRESET_HINTS[cfg.preset]) {
      focusHint = PRESET_HINTS[cfg.preset][lang] || '';
    }

    if (lang === 'en') {
      const modeRule = isAfter
        ? (isAlways
          ? `First provide a complete, helpful answer directly. Then, at the very end, append ${depth.minQ} to ${depth.maxQ} follow-up clarifying questions to refine or deepen the next step.`
          : `First provide a complete, helpful answer directly. If further customization would significantly help, append ${depth.minQ} to ${depth.maxQ} follow-up clarifying questions at the very end; otherwise skip them.`)
        : (isAlways
          ? `Do NOT provide the final answer yet. Output ONLY ${depth.minQ} to ${depth.maxQ} concise clarifying questions and wait for my choices first.`
          : `If my request is ambiguous, broad, or complex, do NOT give the final answer yet—output ONLY ${depth.minQ} to ${depth.maxQ} concise clarifying questions and wait for my choices. If already simple and specific, answer directly without asking.`);

      const lines = ['', '---', SUFFIX_MARKER, modeRule, depth.en];
      if (focusHint) lines.push(focusHint);
      if (isAfter) {
        lines.push(`Place a standalone line "${TRAILING_MARKER}" right before the follow-up questions at the end.`);
      }
      lines.push(
        'Format each clarifying question strictly as:',
        '1. Question text (Single choice / Multiple choice)',
        'A. Option 1',
        'B. Option 2',
        'C. Option 3',
        isAfter
          ? 'Keep options short and clickable so I can select how to refine the answer next.'
          : 'Keep options short and clickable. Do not give the final answer until I submit my choices.'
      );
      return lines.join('\n');
    }

    const modeRule = isAfter
      ? (isAlways
        ? `请先给出完整、直接可用的正式回答；然后在回答的最末尾，追加 ${depth.minQ} 到 ${depth.maxQ} 个澄清/深化问题，方便我选择下一步优化方向。`
        : `请先给出完整、直接可用的正式回答；如果进一步细化需求能明显提升效果，请在回答最末尾追加 ${depth.minQ} 到 ${depth.maxQ} 个澄清/深化问题，否则无需追问。`)
      : (isAlways
        ? `暂时不要给出正式回答，请先仅输出 ${depth.minQ} 到 ${depth.maxQ} 个澄清问题，等我提交选项后再正式作答。`
        : `如果我的需求比较宽泛、模糊或复杂，请暂时不要给出正式回答，仅先输出 ${depth.minQ} 到 ${depth.maxQ} 个澄清问题并等待我选择；如果问题本身已经很明确简单，请直接回答即可。`);

    const lines = ['', '---', SUFFIX_MARKER, modeRule, depth.zh];
    if (focusHint) lines.push(focusHint);
    if (isAfter) {
      lines.push(`在正式回答结束后，请先单独输出一行 ${TRAILING_MARKER}，再列出末尾的澄清问题。`);
    }
    lines.push(
      '若需要提问，请严格按以下格式输出（方便生成可点击选项卡片）：',
      '1. 问题内容（单选 / 多选）',
      'A. 选项一',
      'B. 选项二',
      'C. 选项三',
      isAfter
        ? '每个选项尽量简短明确，方便我点选后由你继续深化优化。'
        : '每个选项尽量简短明确；等待我提交选择后再给出正式完整回答。'
    );
    return lines.join('\n');
  }

  function splitInjectedSuffix(text) {
    const raw = String(text || '');
    const idx = raw.indexOf(SUFFIX_MARKER);
    if (idx === -1) {
      return { hasSuffix: false, originalText: raw, suffixText: '' };
    }
    let splitIdx = idx;
    const before = raw.slice(0, idx);
    const sepMatch = before.match(/(?:\r?\n)+\s*---\s*(?:\r?\n)*$/);
    if (sepMatch) {
      splitIdx = idx - sepMatch[0].length;
    }
    return {
      hasSuffix: true,
      originalText: raw.slice(0, splitIdx).trimEnd(),
      suffixText: raw.slice(splitIdx).trim()
    };
  }

  // ---------- Part 2: Normalization, Validation & JSON Extractor ----------

  const MULTI_HINT_RE = /(?:多选|可多选|可以多选|可选多个|multiple\s*choice|multi[\s-]*select|select\s+all|choose\s+multiple)/i;
  const SINGLE_HINT_RE = /(?:单选|仅单选|single\s*choice|single[\s-]*select|choose\s+one)/i;
  const TYPE_TAG_STRIP_RE = /[\s]*[(（\[【]\s*(?:多选|可多选|可以多选|单选|仅单选|multiple\s*choice|multi[\s-]*select|single\s*choice|single[\s-]*select|select\s+all|choose\s+one)\s*[)）\]】][\s]*$/i;

  function cleanInlineText(str) {
    return String(str || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function detectQuestionType(promptText, explicitType) {
    if (explicitType) {
      const t = String(explicitType).toLowerCase();
      if (t === 'multi' || t === 'multiple' || t === 'checkbox') return 'multi';
      if (t === 'single' || t === 'radio') return 'single';
    }
    const text = String(promptText || '');
    if (MULTI_HINT_RE.test(text)) return 'multi';
    if (SINGLE_HINT_RE.test(text)) return 'single';
    return 'single';
  }

  function stripTypeTag(promptText) {
    return cleanInlineText(String(promptText || '').replace(TYPE_TAG_STRIP_RE, ''));
  }

  function splitOptionLabelDesc(rawLabel) {
    const cleaned = cleanInlineText(rawLabel);
    const m = cleaned.match(/^([^:：—\-]{2,36})\s*(?:[:：]|—|–|\s-\s)\s*(.{2,})$/);
    if (m) {
      return { label: m[1].trim(), description: m[2].trim() };
    }
    return { label: cleaned, description: '' };
  }

  function normalizeOption(opt, idx) {
    const fallbackKey = String.fromCharCode(65 + idx);
    if (typeof opt === 'string') {
      const { label, description } = splitOptionLabelDesc(opt);
      if (!label) return null;
      return { key: fallbackKey, label, description };
    }
    if (opt && typeof opt === 'object') {
      const rawLabel = opt.label || opt.text || opt.title || opt.value || '';
      const rawDesc = opt.description || opt.desc || '';
      const key = String(opt.key || opt.id || fallbackKey).trim().toUpperCase().slice(0, 4) || fallbackKey;
      if (rawDesc) {
        const label = cleanInlineText(rawLabel);
        if (!label) return null;
        return { key, label, description: cleanInlineText(rawDesc) };
      }
      const parsed = splitOptionLabelDesc(rawLabel);
      if (!parsed.label) return null;
      return { key, label: parsed.label, description: parsed.description };
    }
    return null;
  }

  function normalizeQuestion(raw, index) {
    if (!raw || typeof raw !== 'object') return null;
    const rawPrompt = raw.prompt || raw.question || raw.title || raw.text || '';
    const type = detectQuestionType(rawPrompt, raw.type || (raw.multi ? 'multi' : ''));
    const prompt = stripTypeTag(rawPrompt);
    if (!prompt || prompt.length < 2) return null;

    const rawOptions = Array.isArray(raw.options) ? raw.options : [];
    const seen = new Set();
    const options = [];
    for (let i = 0; i < rawOptions.length; i++) {
      const item = normalizeOption(rawOptions[i], options.length);
      if (!item) continue;
      const dedupKey = (item.label + '|' + item.description).toLowerCase();
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      options.push(item);
    }
    if (options.length < 2) return null;

    return {
      id: raw.id ? String(raw.id) : 'q' + (index + 1),
      prompt,
      type,
      options,
      allowCustom: raw.allowCustom !== false
    };
  }

  function isValidClarification(result, opts) {
    if (!result || !Array.isArray(result.questions)) return false;
    const strict = !opts || opts.strict !== false;
    const qs = result.questions;
    if (qs.length < 1 || qs.length > 6) return false;

    let questionLikeCount = 0;
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      if (!q.prompt || q.prompt.length > 260) return false;
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 8) return false;
      if (/[?？:：]$/.test(q.prompt) || q.type === 'multi' || /(?:哪|什么|是否|如何|选择|偏好|目标|需求|which|what|how|prefer|goal|focus|choose)/i.test(q.prompt)) {
        questionLikeCount++;
      }
      for (let j = 0; j < q.options.length; j++) {
        const fullLen = q.options[j].label.length + q.options[j].description.length;
        if (fullLen === 0 || (strict && fullLen > 200)) return false;
      }
    }

    if (strict && result.source !== 'json' && questionLikeCount === 0) {
      return false;
    }
    return true;
  }

  function parseFromJsonBlock(text) {
    const raw = String(text || '');
    const fenceRe = /```(?:clarify|json)?\s*\r?\n([\s\S]*?)```/gi;
    let match;
    while ((match = fenceRe.exec(raw)) !== null) {
      const body = match[1].trim();
      if (!body || (!body.startsWith('{') && !body.startsWith('['))) continue;
      try {
        const cleanedJson = body.replace(/,\s*([}\]])/g, '$1');
        const parsed = JSON.parse(cleanedJson);
        const list = Array.isArray(parsed)
          ? parsed
          : (parsed && Array.isArray(parsed.questions) ? parsed.questions : null);
        if (!list) continue;
        const questions = list
          .map((item, idx) => normalizeQuestion(item, idx))
          .filter(Boolean);
        if (questions.length > 0) {
          const beforeText = raw.slice(0, match.index).trim();
          const intro = (parsed && typeof parsed.intro === 'string' && parsed.intro.trim())
            ? cleanInlineText(parsed.intro)
            : cleanInlineText(beforeText.slice(0, 240));
          return {
            source: 'json',
            intro,
            questions
          };
        }
      } catch (_err) {
        // 忽略非法 JSON 代码块，继续尝试后续解析器
      }
    }
    return null;
  }

  // ---------- Part 3: Markdown / Plain-Text Multi-Format Parser ----------

  const QUESTION_LINE_RE = /^(?:#{1,4}\s*)?(?:\*\*|__)?(?:(?:Q|问题|Question)\s*)?(\d{1,2})\s*[.、)）:：]\s*(.+?)(?:\*\*|__)?$/i;
  const LETTER_OPTION_RE = /^(?:[-*•]\s*)?(?:\*\*|__)?(?:\(([A-H])\)|([A-H])\s*[.、)）:：])\s*(?:\*\*|__)?\s*(.+)$/i;
  const BULLET_OPTION_RE = /^(?:[-*•▪◦])\s+(.+)$/;
  const INLINE_LETTER_SPLIT_RE = /(?:^|\s{2,}|\s+(?=[A-H][.、)）]\s))([A-H])[.、)）]\s+/g;

  function stripCodeFences(text) {
    return String(text || '').replace(/```[\s\S]*?```/g, '\n');
  }

  function extractInlineOptions(line) {
    const trimmed = String(line || '').trim();
    const matches = [];
    const re = new RegExp(INLINE_LETTER_SPLIT_RE.source, 'g');
    let m;
    while ((m = re.exec(trimmed)) !== null) {
      matches.push({ key: m[1].toUpperCase(), start: m.index, textStart: re.lastIndex });
    }
    if (matches.length < 2) return null;
    const opts = [];
    for (let i = 0; i < matches.length; i++) {
      const end = i + 1 < matches.length ? matches[i + 1].start : trimmed.length;
      const text = trimmed.slice(matches[i].textStart, end).trim();
      if (text) {
        opts.push({ key: matches[i].key, label: text });
      }
    }
    return opts.length >= 2 ? opts : null;
  }

  function looksLikeQuestionHeading(line) {
    const cleaned = cleanInlineText(line);
    if (!cleaned || cleaned.length < 4 || cleaned.length > 220) return false;
    return /[?？]$/.test(cleaned) || MULTI_HINT_RE.test(cleaned) || SINGLE_HINT_RE.test(cleaned);
  }

  function parseFromText(text, opts) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const strict = !opts || opts.strict !== false;

    const nonClarifyCodeBlocks = raw.match(/```(?!(?:clarify|json)\b)[\s\S]*?```/gi) || [];
    if (strict && nonClarifyCodeBlocks.length > 0) {
      return null;
    }

    const lines = stripCodeFences(raw)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const introLines = [];
    const draftQuestions = [];
    let current = null;
    let unmatchedAfterFirst = 0;

    function pushCurrent() {
      if (current) {
        draftQuestions.push(current);
        current = null;
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // 优先检查带字母编号的选项（避免被其他规则吞掉）
      if (current) {
        const inlineOpts = extractInlineOptions(line);
        if (inlineOpts) {
          for (let k = 0; k < inlineOpts.length; k++) {
            current.options.push(inlineOpts[k]);
          }
          continue;
        }
        const optMatch = line.match(LETTER_OPTION_RE);
        if (optMatch) {
          const key = (optMatch[1] || optMatch[2] || '').toUpperCase();
          const label = optMatch[3];
          current.options.push({ key, label });
          continue;
        }
      }

      // 检查带数字编号的新问题
      const qMatch = line.match(QUESTION_LINE_RE);
      if (qMatch) {
        const promptBody = qMatch[2].trim();
        // 防止把 "1. 选项一" 误判为独立问题（当没有字母选项且很短且上题刚有数字选项时不误拆）
        if (promptBody.length >= 2) {
          pushCurrent();
          current = { prompt: promptBody, options: [] };
          continue;
        }
      }

      // 检查无序列表项作为选项（前提是当前问题已开启）
      if (current) {
        const bulletMatch = line.match(BULLET_OPTION_RE);
        if (bulletMatch) {
          const body = bulletMatch[1].trim();
          const nestedLetter = body.match(/^(?:\*\*|__)?(?:\(([A-H])\)|([A-H])\s*[.、)）:：])\s*(?:\*\*|__)?\s*(.+)$/i);
          if (nestedLetter) {
            current.options.push({
              key: (nestedLetter[1] || nestedLetter[2]).toUpperCase(),
              label: nestedLetter[3]
            });
          } else {
            current.options.push(body);
          }
          continue;
        }
      }

      // 无编号但以问号/单多选标记结尾的独立问题标题行（如 "**你的目标是什么？**"）
      if ((!current || current.options.length >= 2) && looksLikeQuestionHeading(line)) {
        const nextLine = lines[i + 1] || '';
        if (LETTER_OPTION_RE.test(nextLine) || BULLET_OPTION_RE.test(nextLine) || extractInlineOptions(nextLine)) {
          pushCurrent();
          current = { prompt: line.replace(/^#{1,4}\s*/, ''), options: [] };
          continue;
        }
      }

      if (!current && draftQuestions.length === 0) {
        introLines.push(line);
      } else {
        unmatchedAfterFirst++;
      }
    }
    pushCurrent();

    if (strict && unmatchedAfterFirst > 6) {
      return null;
    }

    const questions = draftQuestions
      .map((q, idx) => normalizeQuestion(q, idx))
      .filter(Boolean);

    if (questions.length === 0) return null;

    const intro = cleanInlineText(introLines.join(' ').slice(0, 240));
    return {
      source: 'text',
      intro,
      questions
    };
  }

  // ---------- Part 4: DOM Extractor, Unified API, Answer Formatter & Exports ----------

  function getDirectTextWithoutLists(el) {
    if (!el || !el.childNodes) return '';
    const parts = [];
    for (let i = 0; i < el.childNodes.length; i++) {
      const node = el.childNodes[i];
      if (node.nodeType === 3) {
        parts.push(node.nodeValue || '');
      } else if (node.nodeType === 1) {
        const tag = (node.tagName || '').toUpperCase();
        if (tag === 'UL' || tag === 'OL') continue;
        parts.push(node.textContent || '');
      }
    }
    return cleanInlineText(parts.join(' '));
  }

  function extractOptionFromText(rawText, idx) {
    const cleaned = cleanInlineText(rawText);
    if (!cleaned) return null;
    const m = cleaned.match(/^(?:\(([A-H])\)|([A-H])\s*[.、)）:：])\s*(.+)$/i);
    if (m) {
      return { key: (m[1] || m[2]).toUpperCase(), label: m[3] };
    }
    return { key: String.fromCharCode(65 + idx), label: cleaned };
  }

  function parseFromElement(containerEl, opts) {
    if (!containerEl || typeof containerEl.querySelectorAll !== 'function') return null;

    // 1. 优先检查 DOM 内的代码块是否包含 clarify JSON
    const codeBlocks = containerEl.querySelectorAll('pre code, code-block code');
    for (let i = 0; i < codeBlocks.length; i++) {
      const codeText = (codeBlocks[i].textContent || '').trim();
      if (codeText.startsWith('{') || codeText.startsWith('[')) {
        const fromJson = parseFromJsonBlock('```json\n' + codeText + '\n```');
        if (fromJson && isValidClarification(fromJson, opts)) {
          return fromJson;
        }
      }
    }

    const draftQuestions = [];

    // 2. 结构 A: <ol><li>问题文本 <ul>/<ol><li>选项</li></ol></li></ol>
    const topLists = containerEl.querySelectorAll('ol');
    for (let i = 0; i < topLists.length; i++) {
      const ol = topLists[i];
      if (ol.parentElement && ol.parentElement.closest('ol, ul')) continue;
      const items = ol.children || [];
      const found = [];
      for (let j = 0; j < items.length; j++) {
        const li = items[j];
        if ((li.tagName || '').toUpperCase() !== 'LI') continue;
        const subList = li.querySelector('ul, ol');
        if (!subList) continue;
        const promptText = getDirectTextWithoutLists(li);
        const subItems = subList.children || [];
        const options = [];
        for (let k = 0; k < subItems.length; k++) {
          if ((subItems[k].tagName || '').toUpperCase() !== 'LI') continue;
          const opt = extractOptionFromText(subItems[k].textContent || '', options.length);
          if (opt) options.push(opt);
        }
        if (promptText && options.length >= 2) {
          found.push({ prompt: promptText, options });
        }
      }
      if (found.length > 0) {
        draftQuestions.push.apply(draftQuestions, found);
      }
    }

    // 3. 结构 B: <p>/<h3>/<h4> 后紧跟 <ul>/<ol>
    if (draftQuestions.length === 0) {
      const children = Array.from(containerEl.children || []);
      for (let i = 0; i < children.length - 1; i++) {
        const curr = children[i];
        const next = children[i + 1];
        const currTag = (curr.tagName || '').toUpperCase();
        const nextTag = (next.tagName || '').toUpperCase();
        if (!/^(P|H2|H3|H4|DIV)$/.test(currTag)) continue;
        if (nextTag !== 'UL' && nextTag !== 'OL') continue;

        const headingText = cleanInlineText(curr.textContent || '');
        const qMatch = headingText.match(QUESTION_LINE_RE);
        const promptText = qMatch ? qMatch[2] : (looksLikeQuestionHeading(headingText) ? headingText : '');
        if (!promptText) continue;

        const liEls = Array.from(next.children || []).filter((n) => (n.tagName || '').toUpperCase() === 'LI');
        const options = liEls
          .map((li, idx) => extractOptionFromText(li.textContent || '', idx))
          .filter(Boolean);
        if (options.length >= 2) {
          draftQuestions.push({ prompt: promptText, options });
        }
      }
    }

    if (draftQuestions.length > 0) {
      const questions = draftQuestions
        .map((q, idx) => normalizeQuestion(q, idx))
        .filter(Boolean);
      const result = { source: 'dom', intro: '', questions };
      if (isValidClarification(result, opts)) {
        return result;
      }
    }

    // 4. 回退至纯文本解析
    const fallbackText = containerEl.innerText || containerEl.textContent || '';
    return parseClarification(fallbackText, opts);
  }

  function extractTrailingClarifySection(text) {
    const raw = String(text || '');
    const markerIdx = raw.lastIndexOf(TRAILING_MARKER);
    if (markerIdx !== -1) {
      const tail = raw.slice(markerIdx + TRAILING_MARKER.length).trim();
      if (tail) return { tail, hasSubstantialLead: markerIdx > 60 };
    }
    const headingRe = /(?:^|\r?\n)\s*(?:#{1,4}\s*|\*\*)?(?:进一步澄清|澄清问题|深化问题|后续问题|Clarifying\s+Questions|Follow-up\s+Questions)(?:\*\*)?\s*[:：]?\s*(?:\r?\n)/gi;
    let lastMatch = null;
    let m;
    while ((m = headingRe.exec(raw)) !== null) {
      lastMatch = m;
    }
    if (lastMatch && lastMatch.index > 60) {
      const tail = raw.slice(lastMatch.index + lastMatch[0].length).trim();
      if (tail) return { tail, hasSubstantialLead: true };
    }
    return null;
  }

  function buildFingerprint(questions) {
    return (questions || [])
      .map((q) => q.type + ':' + q.prompt + '=' + q.options.map((o) => o.key + '.' + o.label).join('|'))
      .join('##');
  }

  function parseClarification(input, opts) {
    if (!input) return null;

    if (typeof input === 'object' && typeof input.querySelectorAll === 'function') {
      const rawText = input.innerText || input.textContent || '';
      const trailing = extractTrailingClarifySection(rawText);
      if (trailing) {
        const tailRes = parseClarification(trailing.tail, opts);
        if (tailRes) {
          tailRes.isTrailing = trailing.hasSubstantialLead;
          return tailRes;
        }
      }
      const domRes = parseFromElement(input, opts);
      if (domRes) {
        domRes.fingerprint = buildFingerprint(domRes.questions);
        if (typeof domRes.isTrailing === 'undefined') domRes.isTrailing = false;
      }
      return domRes;
    }

    if (typeof input === 'object' && (input.element || input.text)) {
      if (input.element) {
        const domRes = parseClarification(input.element, opts);
        if (domRes) return domRes;
      }
      return parseClarification(input.text || '', opts);
    }

    const text = String(input);
    const trailing = extractTrailingClarifySection(text);
    if (trailing) {
      const tailJson = parseFromJsonBlock(trailing.tail);
      if (tailJson && isValidClarification(tailJson, opts)) {
        tailJson.fingerprint = buildFingerprint(tailJson.questions);
        tailJson.isTrailing = trailing.hasSubstantialLead;
        return tailJson;
      }
      const tailText = parseFromText(trailing.tail, opts);
      if (tailText && isValidClarification(tailText, opts)) {
        tailText.fingerprint = buildFingerprint(tailText.questions);
        tailText.isTrailing = trailing.hasSubstantialLead;
        return tailText;
      }
    }

    const jsonRes = parseFromJsonBlock(text);
    if (jsonRes && isValidClarification(jsonRes, opts)) {
      jsonRes.fingerprint = buildFingerprint(jsonRes.questions);
      jsonRes.isTrailing = false;
      return jsonRes;
    }

    const textRes = parseFromText(text, opts);
    if (textRes && isValidClarification(textRes, opts)) {
      textRes.fingerprint = buildFingerprint(textRes.questions);
      textRes.isTrailing = false;
      return textRes;
    }

    return null;
  }

  function formatAnswers(questions, selections, extraNote, langSetting, timing) {
    const list = Array.isArray(questions) ? questions : [];
    const map = selections || {};
    const samplePrompt = list.map((q) => q.prompt).join(' ');
    const lang = detectLanguage(samplePrompt, langSetting || 'auto');
    const isAfter = timing === 'after';

    const lines = [ANSWER_MARKER];
    lines.push(
      lang === 'en'
        ? (isAfter
          ? 'Here are my follow-up choices. Please refine or expand your previous answer based on these:'
          : 'Here are my selections. Please provide the full tailored answer directly based on these choices:')
        : (isAfter
          ? '以下是我的进一步选择，请基于这些偏好优化或补充刚才的回答：'
          : '以下是我的选择，请直接基于这些信息给出完整、针对性的最终回答：')
    );

    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      const sel = map[q.id] || {};
      const pickedKeys = Array.isArray(sel.selected) ? sel.selected : [];
      const pickedLabels = pickedKeys.map((key) => {
        const found = q.options.find((o) => o.key === key);
        return found ? (found.key + '. ' + found.label) : String(key);
      });
      const customText = cleanInlineText(sel.custom || '');
      if (customText) {
        pickedLabels.push((lang === 'en' ? 'Custom: ' : '补充：') + customText);
      }
      if (pickedLabels.length === 0) {
        pickedLabels.push(lang === 'en' ? 'No preference / decide for me' : '不限 / 由你帮我决定');
      }
      lines.push(`${i + 1}. ${q.prompt} -> ${pickedLabels.join('；')}`);
    }

    const note = cleanInlineText(extraNote || '');
    if (note) {
      lines.push((lang === 'en' ? 'Additional context: ' : '额外补充：') + note);
    }

    return lines.join('\n');
  }

  const GeminiClarifyParser = {
    DEFAULT_SETTINGS,
    SUFFIX_MARKER,
    ANSWER_MARKER,
    TRAILING_MARKER,
    INTENSITY_CONFIG,
    PRESET_HINTS,
    detectLanguage,
    isAnswerSubmission,
    hasInjectedSuffix,
    buildClarifySuffix,
    splitInjectedSuffix,
    extractTrailingClarifySection,
    parseFromJsonBlock,
    parseFromText,
    parseFromElement,
    parseClarification,
    formatAnswers
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GeminiClarifyParser;
  }
  if (root) {
    root.GeminiClarifyParser = GeminiClarifyParser;
  }
})(typeof window !== 'undefined' ? window : globalThis);
