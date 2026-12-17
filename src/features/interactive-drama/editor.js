import { bindLinkInput, renderBranches } from './panel-controls.js';
import { snapAxis } from './canvas-layout.js';
import { bindWorkspace, bindZipExport } from './workspace-tools.js';
import { cloneGroup, matchesMedia } from './story-tools.js';
import { bindStudioMenu } from './studio-menu.js';
import { bindMediaImport } from './media-import.js';
import { createInlinePlayer } from './inline-player.js';
import { buildStandalonePlayerHtml } from './player-html.js';
import { escapeHtml, applyCustomButtonStyle } from './player-style.js';
import { bindStageDeliveries } from './stage-deliveries.js';
import { bindTimeline } from './timeline.js';
import { bindStageTransport, shouldOpenInteraction } from './stage-transport.js';
import { standalone, finishInteraction, hasPendingInteraction, choiceIsDue, pausesOnReveal } from './choice-timing.js';
import './gesture.css';
import { bindDelivery, deliveryZone, bindGesture, renderGestureMarker, coordinateLabel } from './gesture.js';
import { editInteractions } from './interaction-editor.js';
import './interaction-editor.css';
import { createDialogue } from './dialogue.js';
import { editDialogue } from './dialogue-editor.js';
import './dialogue.css';
import { createPanorama, bindPanoramaChoice, startPanoramaWhenReady } from './panorama.js';
import './panorama.css';
import { createOpeningCover } from './opening.js';
import './opening.css';
import { showEnding } from './ending.js';
import './ending.css';
import { createLoadingProgress } from "./loading-progress";
import { createSegmentIndicator } from "./segment-indicator.js";
import { createDramaPreloader } from './preloader-runtime';
import { referenceFromLibraryKey } from '../../../sdk/drama-media-recovery';
import { parseStoryBlueprint } from './story-import';

    'use strict';

    export function initializeEditor(snapshot, mediaServices, publicStory = null, shares = null) {
      // ==================== 常量与预设 ====================
      const DEFAULT_NODE_W = 188;
      const DEFAULT_NODE_H = 128;
      const MIN_NODE_W = 140;
      const MIN_NODE_H = 96;
      const PANEL_MIN_W = 280;
      const PANEL_MIN_H = 220;

      const BUTTON_PRESETS = [
        { id: 'glass',   name: '毛玻璃电影风', desc: '半透明磨砂，适合写实/悬疑', sampleText: '推开左边的门' },
        { id: 'cyber',   name: '赛博霓虹',     desc: '切角发光边框，适合科幻赛博', sampleText: '接入神经终端' },
        { id: 'gold',    name: '鎏金影游',     desc: '暗黑鎏金质感，适合古装影游', sampleText: '接受这份契约' },
        { id: 'danger',  name: '悬疑警告',     desc: '猩红呼吸脉冲，适合危机抉择', sampleText: '立刻转身逃跑！' },
        { id: 'pill',    name: '简约胶囊',     desc: '高对比度纯白胶囊，现代清爽', sampleText: '继续向前探索' },
        { id: 'anime',   name: '二次元弹幕',   desc: '撞色粗描边硬阴影，适合漫剧', sampleText: '当然是原谅她！' },
        { id: 'hotspot', name: '画面热区',     desc: '半透明虚线热区，叠在物体上', sampleText: '点击调查此处' },
      ];

      const DEMO_MEDIA_ASSETS = [
        { id: 'demo_1', name: '01_开场走廊.mp4', kind: 'demo', gradient: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)', desc: '昏暗的走廊尽头有两扇门，远处传来脚步声。' },
        { id: 'demo_2', name: '02_推开左门.mp4', kind: 'demo', gradient: 'linear-gradient(135deg, #7c2d12 0%, #ea580c 100%)', desc: '门后是一间布满屏幕的监控室，警报突然响起。' },
        { id: 'demo_3', name: '03_转身逃跑.mp4', kind: 'demo', gradient: 'linear-gradient(135deg, #4c1d95 0%, #9333ea 100%)', desc: '你冲向安全通道，发现出口被电子锁封死。' },
        { id: 'demo_4', name: '04_隐藏结局.mp4', kind: 'demo', gradient: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)', desc: '真相浮出水面，新的故事才刚刚开始。' },
      ];

      // ==================== 全局状态 ====================
      const state = {
        nodes: [],
        assets: [],
        selectedNodeId: null,
        selectedChoiceId: null,
        selectedEdge: null,
        activeContext: 'canvas', // 'canvas' | 'edge' | 'stage'
        clipboard: null,         // { type: 'node' | 'button', data: Object }
        activeLeftTab: 'media',
        mediaSort: 'default',    // 'default' | 'name-asc' | 'name-desc' | 'newest' | 'oldest' | 'type'
        mediaView: 'list',       // 'list' | 'grid'
        assetOrderCounter: 0,
        viewport: { x: 120, y: 40, scale: 1 },
        idCounter: 100,
        history: [],
        historyIndex: -1,
        topZIndex: 32,
      };

      const panelStates = {
        media: { minimized: false, savedHeight: 560 },
        inspector: { minimized: false, savedHeight: 560 },
      };

      const interact = {
        mode: null,
        startX: 0,
        startY: 0,
        origVx: 0,
        origVy: 0,
        nodeId: null,
        origNx: 0,
        origNy: 0,
        origNw: 0,
        origNh: 0,
        moved: false,
        panelEl: null,
        resizeDir: null,
        origLeft: 0,
        origTop: 0,
        origWidth: 0,
        origHeight: 0,
        choiceId: null,
        stageContainerEl: null,
        guideXEl: null,
        guideYEl: null,
        origCx: 50,
        origCy: 75,
        origCw: 40,
        connectSourceId: null,
        connectPort: 'bottom',
        connectChoiceId: null,
        hoveredTargetId: null,
        clickConnect: false,
      };

      const playerState = {
        historyPath: [],
        simTimer: null,
        last3sTimer: null,
        revealedChoiceIds: new Set(),
        hlsInstance: null,
        inspectorHls: null,
        largeStageHls: null,
      };

      let activeInspector = null;
      const inspectors = new Map();
      const savedPanels = new Map((snapshot?.panels || []).map(panel => [panel.nodeId, panel]));
      const closedInspectors = new Set();
      function editorElement(id) {
        return activeInspector?.controls.get(id) || document.getElementById(id);
      }
      // ==================== DOM 元素引用 ====================
      const selection = new Set();
      const durations = new Map();
      let tools;
      const workspaceEl = document.getElementById('workspace');
      const canvasViewportEl = document.getElementById('canvas-viewport');
      const canvasWorldEl = document.getElementById('canvas-world');
      const nodesLayerEl = document.getElementById('nodes-layer');
      const arrowsGroupEl = document.getElementById('arrows-group');
      const tempConnectionGroupEl = document.getElementById('temp-connection-group');
      const mediaPanelEl = document.getElementById('media-panel');
      let inspectorPanelEl = document.getElementById('inspector-panel');
      const inspectorTemplate = inspectorPanelEl.cloneNode(true);
      inspectorPanelEl.remove();

      const contextMenuEl = document.getElementById('context-menu');

      const playerModal = document.getElementById('player-modal');
      let playerVideo = document.getElementById('player-video');
      const playerImage = document.getElementById('player-image');
      const playerSimStage = document.getElementById('player-sim-stage');
      const playerSimBar = document.getElementById('player-sim-bar');
      const playerStageOverlay = document.getElementById('player-stage-overlay');
      const previewPanorama = createPanorama(playerStageOverlay.parentElement);
      const previewDialogue = createDialogue(playerStageOverlay.parentElement, () => playerVideo);
      const previewDecisions = [];
      const playerEndOverlay = document.getElementById('player-end-overlay');

      const exportModal = document.getElementById('export-modal');
      const jsonOutput = document.getElementById('json-output');

      const panelViewportObserver = new ResizeObserver(() => {
        clampPanelIntoWorkspace(mediaPanelEl);
        for (const record of inspectors.values()) clampPanelIntoWorkspace(record.el);
      });
      panelViewportObserver.observe(workspaceEl);

      let playerCaching = false;
      let previewStartRequest = 0;
      let previewStartNodeId = null;
      const playerPreloader = createDramaPreloader({
        resolve: media => media.reference && mediaServices ? mediaServices.resolve(media.reference, true) : Promise.resolve(media.url),
        onProgress: () => {
          if (playerCaching && !playerModal.classList.contains('hidden')) setPlayerLoading('加载中…');
        },
      });
      window.__dramaPreviewCache = playerPreloader;
      window.addEventListener('pagehide', event => { if (!event.persisted) playerPreloader.dispose(); else playerPreloader.pause(); });

      // ==================== 基础工具函数 ====================
      function notifyChange() { window.dispatchEvent(new Event('drama-change')); }
      function getSnapshot() {
        return deepClone({
          version: 1,
          state: Object.fromEntries(Object.entries(state).filter(([key]) => !['history', 'historyIndex', 'clipboard'].includes(key))),
          closed: [...closedInspectors],
          panels: [...savedPanels.values(), ...[...inspectors.values()].map(record => ({
            nodeId: record.nodeId, style: record.el.style.cssText, ui: record.ui,
            choiceId: record.choiceId, scrollTop: record.controls.get('inspector-panel-body').scrollTop,
          }))],
          mediaPanel: { style: mediaPanelEl.style.cssText, hidden: mediaPanelEl.classList.contains('hidden'), ui: panelStates.media, scrollTop: document.getElementById('media-list').scrollTop },
        });
      }

      function uid(prefix) {
        state.idCounter += 1;
        return `${prefix}_${state.idCounter}`;
      }

      function clamp(val, min, max) {
        return Math.min(max, Math.max(min, val));
      }

      function deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
      }

      function getNodeW(n) { return n.width || DEFAULT_NODE_W; }
      function getNodeH(n) { return n.height || DEFAULT_NODE_H; }

      function isEditableTarget(el) {
        if (!el) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
      }

      function ensureChoiceStyle(choice, idx = 0) {
        if (!choice.style || !BUTTON_PRESETS.some(p => p.id === choice.style)) {
          choice.style = 'glass';
        }
        if (typeof choice.x !== 'number') choice.x = 50;
        if (typeof choice.y !== 'number') choice.y = clamp(64 + idx * 14, 16, 88);
        if (typeof choice.widthPct !== 'number') choice.widthPct = 42;
        if (typeof choice.fontScale !== 'number') choice.fontScale = 1;
        if (typeof choice.opacity !== 'number') choice.opacity = 1;
        if (typeof choice.accentColor !== 'string') choice.accentColor = '';
        for (const [key, fallback, min, max] of [['heightPct', 0, 0, 100], ['rotation', 0, -180, 180], ['radius', 0, 0, 200]]) {
          choice[key] = Number.isFinite(choice[key]) ? clamp(choice[key], min, max) : fallback;
        }
        for (const key of ['backgroundColor', 'textColor']) {
          if (!/^#[0-9a-f]{6}$/i.test(choice[key] || '')) choice[key] = '';
        }
        if (!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(choice.buttonImage || '') || choice.buttonImage.length > 3000000) choice.buttonImage = '';
        if (!choice.timing) choice.timing = 'ended';
        return choice;
      }

      function buildStyledButtonInnerHtml(choice, idx) {
        const label = choice.label ?? `选项 ${idx + 1}`;
        if (!label.trim()) return '';
        const text = escapeHtml(label);
        if (choice.buttonImage) return `<span class="truncate">${text}</span>`;
        if (choice.style === 'hotspot') {
          return `<span class="inline-block w-2 h-2 rounded-full bg-sky-300 shrink-0"></span><span class="truncate">${text}</span>`;
        }
        if (choice.style === 'danger') {
          return `<span class="shrink-0">⚠</span><span class="truncate">${text}</span>`;
        }
        return `<span class="truncate">${text}</span>`;
      }

      function applyAccentColorOverride(btnEl, choice) {
        if (!choice.accentColor) { applyCustomButtonStyle(btnEl, choice); return; }
        const color = choice.accentColor;
        btnEl.style.borderColor = color;
        if (choice.style === 'pill' || choice.style === 'anime') {
          btnEl.style.background = color;
          btnEl.style.color = '#ffffff';
        } else if (choice.style === 'cyber' || choice.style === 'gold' || choice.style === 'danger') {
          btnEl.style.boxShadow = `0 0 18px ${color}88, inset 0 0 10px ${color}44`;
        } else if (choice.style === 'hotspot') {
          btnEl.style.background = `${color}33`;
          btnEl.style.color = '#ffffff';
        } else {
          btnEl.style.background = `${color}aa`;
        }
        applyCustomButtonStyle(btnEl, choice);
      }

      function showToast(msg, type = 'info') {
        const container = document.getElementById('toast-container');
        const el = document.createElement('div');
        const colors = {
          info: 'bg-slate-800 text-white',
          success: 'bg-emerald-600 text-white',
          warn: 'bg-amber-500 text-white',
          danger: 'bg-rose-600 text-white',
        };
        el.className = `px-3.5 py-1.5 rounded-full text-xs font-medium shadow-lg transition-all duration-300 ${colors[type] || colors.info}`;
        el.textContent = msg;
        container.appendChild(el);
        setTimeout(() => {
          el.style.opacity = '0';
          el.style.transform = 'translateY(-6px)';
          setTimeout(() => el.remove(), 300);
        }, 2200);
      }

      function copyTextToClipboard(text, successMsg = '已复制到剪贴板') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showToast(successMsg, 'success');
        } catch (_) {
          showToast('复制失败，请手动全选复制', 'warn');
        }
        ta.remove();
      }

      // UTF-8 安全的 Base64URL 编解码（用于 #play=... 分享链接）
      function encodeStoryToBase64(obj) {
        const jsonStr = JSON.stringify(obj);
        const bytes = new TextEncoder().encode(jsonStr);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      }

      function decodeStoryFromBase64(b64url) {
        const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
        const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
        const binary = atob(b64 + pad);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const jsonStr = new TextDecoder().decode(bytes);
        return JSON.parse(jsonStr);
      }

      // 构建导出用的标准剧情数据结构
      function buildStoryExportPayload(useRelativeForLocal = false, stableReferences = false) {
        const startNode = state.nodes.find(n => n.isStart) || state.nodes[0];
        return {
          meta: {
            formatVersion: 2,
            app: '互动剧蓝图编辑器',
            title: startNode?.title || '互动剧体验',
            exportedAt: new Date().toISOString(),
            startNodeId: startNode?.id || null,
          },
          passages: state.nodes.map(n => {
            let exportedMedia = null;
            if (n.media) {
              const isBlob = typeof n.media.url === 'string' && n.media.url.startsWith('blob:');
              exportedMedia = {
                reference: n.media.reference || null,
                name: n.media.name,
                kind: n.media.kind,
                url: stableReferences && n.media.reference ? null : isBlob && useRelativeForLocal ? `./videos/${n.media.name}` : (n.media.url || null),
                gradient: n.media.gradient || null,
                desc: n.media.desc || null,
              };
            }
            return {
              id: n.id,
              title: n.title,
              isStart: Boolean(n.isStart),
              position: { x: n.x, y: n.y },
              size: { width: getNodeW(n), height: getNodeH(n) },
              media: exportedMedia,
              dialogue: n.dialogue,
              choices: n.choices.map((c, idx) => {
                ensureChoiceStyle(c, idx);
                return {
                  id: c.id,
                  label: c.label,
                  requiresClue: c.requiresClue,
                  periodMs:c.periodMs, prompt:c.prompt, answers:c.answers, correctIndex:c.correctIndex, code:c.code, timeLimit:c.timeLimit, readout:c.readout, guide:c.guide, direction:c.direction, swipeAngle:c.swipeAngle, videoMode:c.videoMode, failTarget:c.failTarget, deliveryArea:c.deliveryArea, deliveryImage:c.deliveryImage, panoramaPosition:c.panoramaPosition, coveragePercent:c.coveragePercent, requiredViews:c.requiredViews, panoramaImage:c.panoramaImage, gesture: c.gesture, clickCount: c.clickCount, holdMs: c.holdMs,
                  targetNodeId: c.targetNodeId,
                  style: c.style,
                  position: { x: c.x, y: c.y },
                  widthPct: c.widthPct,
                  heightPct: c.heightPct, rotation: c.rotation, radius: c.radius,
                  backgroundColor: c.backgroundColor, textColor: c.textColor, buttonImage: c.buttonImage,
                  fontScale: c.fontScale,
                  opacity: c.opacity,
                  accentColor: c.accentColor || null,
                  timing: c.timing, atSeconds:c.atSeconds, pauseOnAppear:c.pauseOnAppear,
                };
              }),
            };
          }),
        };
      }

      // 刷新「导出 / 分享」弹窗内容
      function refreshExportShareModal() {
        const localNodes = state.nodes.filter(n => n.media && typeof n.media.url === 'string' && n.media.url.startsWith('blob:'));
        const warnBox = document.getElementById('export-local-warning');
        const warnList = document.getElementById('export-local-node-list');

        if (localNodes.length > 0) {
          warnBox.classList.remove('hidden');
          warnList.textContent = localNodes.map(n => `「${n.title || '未命名片段'}」(${n.media.name})`).join('、');
        } else {
          warnBox.classList.add('hidden');
          warnList.textContent = '';
        }

        const payload = buildStoryExportPayload(!mediaServices, true);
        jsonOutput.textContent = JSON.stringify(payload, null, 2);

        document.getElementById('export-share-url-input').value = state.shareCode && shares ? shares.link(state.shareCode) : '';
        document.getElementById('export-share-url-input').placeholder = '点击创建分享，获取固定短链接';
        document.getElementById('btn-revoke-drama-share').disabled = !state.shareCode;
        document.getElementById('export-share-env-note').classList.add('hidden');
      }

      function openExportShareModal() {
        const issues = tools.check();
        const errors = issues.filter(i => !i.warning).length;
        document.getElementById('export-check').textContent = '剧情检查 · ' + errors + ' 个错误，' + (issues.length-errors) + ' 个提醒 · 查看详情';
        const hasLocal = state.nodes.some(n => n.media && typeof n.media.url === 'string' && n.media.url.startsWith('blob:'));
        document.getElementById('chk-export-relative').checked = hasLocal;
        document.getElementById('chk-export-relative').closest('label').classList.toggle('hidden', !hasLocal);
        refreshExportShareModal();
        exportModal.classList.remove('hidden');
        exportModal.classList.add('flex');
        if (!state.shareDraftId) { state.shareDraftId = crypto.randomUUID(); notifyChange(); }

        const requestedDraftId = state.shareDraftId;
        if (shares) void shares.owned(requestedDraftId).then(receipt => {
          if (state.shareDraftId !== requestedDraftId || receipt.revision < (state.shareRevision || 0)) return;
          state.shareRevision = receipt.revision;
          state.shareCode = receipt.revoked ? null : receipt.code;
          refreshExportShareModal(); notifyChange();
        }).catch(error => { if (error?.status !== 404) showToast('分享状态读取失败，可重试或重新打开窗口', 'warn'); });
      }

      // ==================== 纯净全屏播放模式 (#play=...) ====================
      function bootPurePlayMode(storyData) {
        document.querySelector('header').classList.add('hidden');
        workspaceEl.classList.add('hidden');
        const root = document.getElementById('pure-player-root');
        root.classList.remove('hidden');
        root.classList.add('flex');

        const passages = Array.isArray(storyData.passages) ? storyData.passages : [];
        const startId = storyData.meta?.startNodeId || passages.find(p => p.isStart)?.id || passages[0]?.id;
        document.getElementById('pure-cover-title').textContent = storyData.meta?.title || passages[0]?.title || '互动剧体验';

        const pVid = document.getElementById('pure-video');
        const pImg = document.getElementById('pure-image');
        const pSim = document.getElementById('pure-sim-stage');
        const pSimBar = document.getElementById('pure-sim-bar');
        const pOverlay = document.getElementById('pure-stage-overlay');
        const decisions = [];
        const dialogue = createDialogue(pOverlay.parentElement, () => pVid);
        const panorama = createPanorama(pOverlay.parentElement);
        const pEnd = document.getElementById('pure-end-overlay');
        const pTop = document.getElementById('pure-top-controls');
        const pBadge = document.getElementById('pure-node-badge');
        const pCover = document.getElementById('pure-start-cover');

        const pureCacheStatus = document.createElement('p');
        pureCacheStatus.id = 'pure-cache-status';
        pureCacheStatus.className = 'text-sm text-slate-300 mb-4';
        const pureStartButton = document.getElementById('btn-pure-start');
        pureStartButton.before(pureCacheStatus);
        const progress = createLoadingProgress(pureCacheStatus);
        let pureCacheReady = false;
        const pureCache = createDramaPreloader({
          retryDownload: Boolean(mediaServices?.retryDownload),
          resolve: media => media.reference && mediaServices ? mediaServices.resolve(media.reference, true) : Promise.resolve(media.url),
          onProgress: progress.update,
        });
        const opening = createOpeningCover(pCover, document.getElementById('pure-cover-title'), pureCacheStatus, pureStartButton, passages, startId, pureCache);
        async function warmPureStory() {
          void opening.show();
          pureStartButton.disabled = true;
          progress.update({ ready: 0, total: 0 });
          try {
            await pureCache.warmAll(passages, startId);
            pureCacheReady = true;
            pureCacheStatus.textContent = '加载完成，可以开始';
            pureStartButton.textContent = '▶ 开始游玩';
          } catch (_) {
            pureCacheReady = false;
            pureCacheStatus.textContent = '加载失败，请检查网络或媒体访问权限后重试';
            pureStartButton.textContent = '重新加载';
          } finally { progress.hide(); pureStartButton.disabled = false; }
        }
        window.addEventListener('pagehide', event => { if (!event.persisted) { opening.dispose(); pureCache.dispose(); } });

        let pureHls = null;
        let pureSimTimer = null;
        let pureLast3Timer = null;
        let currentPureId = null;
        const revealedIds = new Set();

        function findP(id) { return passages.find(p => p.id === id); }

        function attachPureVideo(url) {
          if (pureHls) { try { pureHls.destroy(); } catch (_) {} pureHls = null; }
          if (!url) { pVid.removeAttribute('src'); pVid.load(); return; }
          if (url.toLowerCase().includes('.m3u8') && typeof window.Hls !== 'undefined' && window.Hls.isSupported()) {
            pureHls = new window.Hls();
            pureHls.loadSource(url);
            pureHls.attachMedia(pVid);
          } else {
            pVid.src = url;
          }
        }

        function revealPureChoices(node, allowedTimings, isEnded) {
          if (dialogue.hold(() => revealPureChoices(node, allowedTimings, isEnded))) return;
          const valid = (node.choices || []).filter(c => standalone(c) && !c.targetNodeId ? !revealedIds.has("done:" + c.id) : c.gesture === "delivery" ? !revealedIds.has("delivery:" + c.id) : c.gesture === "panorama" ? c.panoramaImage && !revealedIds.has("panorama:" + c.id) : c.targetNodeId && findP(c.targetNodeId));
          if (valid.length === 0) {
            if (isEnded) {
              if (dialogue.terminal(() => revealPureChoices(node, allowedTimings, true))) return;
              if (panorama.deferEnd(() => revealPureChoices(node, allowedTimings, true))) return;
              panorama.reset();
              showEnding(pEnd, passages, node, decisions, id => playPureNode(id), () => {
                dialogue.restart(); decisions.length = 0;
                pEnd.classList.add('hidden');
                pEnd.classList.remove('flex');
                pTop.classList.add('hidden');
                pTop.classList.remove('flex');
                pCover.classList.remove('hidden');
                void opening.show();
              }, restartPure);
              pEnd.classList.remove('hidden');
              pEnd.classList.add('flex');
            }
            return;
          }
          valid.forEach((c, idx) => {
            if (!choiceIsDue(c,allowedTimings,pVid.currentTime,isEnded) || revealedIds.has(c.id)) return;
            revealedIds.add(c.id);
            if (!isEnded && pausesOnReveal(c)) pVid.pause();
            const pos = c.position || { x: c.x ?? 50, y: c.y ?? 75 };
            const normalized = ensureChoiceStyle({ ...c, x: pos.x, y: pos.y }, idx);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.setAttribute('aria-label', normalized.label || `选项 ${idx + 1}`);
            btn.className = `drama-btn btn-style-${normalized.style} animate-btn-pop pointer-events-auto cursor-pointer`;
            btn.style.position = 'absolute';
            btn.style.left = `${normalized.x}%`;
            btn.style.top = `${normalized.y}%`;
            btn.style.width = `${normalized.widthPct}%`;
            btn.style.opacity = String(normalized.opacity);
            btn.style.fontSize = `${Math.round(16 * normalized.fontScale)}px`;
            btn.innerHTML = buildStyledButtonInnerHtml(normalized, idx);
            applyAccentColorOverride(btn, normalized);
            if (standalone(c) && !c.targetNodeId) btn.onclick = () => finishInteraction(btn,c,revealedIds,pVid,node,revealPureChoices,isEnded); else if (c.gesture === "delivery") bindDelivery(btn,c,pOverlay,() => { if (c.targetNodeId) playPureNode(c.targetNodeId); else { revealedIds.add("delivery:" + c.id); btn.remove(); if (pausesOnReveal(c) && !isEnded && !pVid.ended) pVid.play().catch(() => {}); revealPureChoices(node,[],isEnded || pVid.ended); } }); else if (c.gesture === "panorama") bindPanoramaChoice(btn,c,pVid,() => { if (c.targetNodeId && !c.panoramaPosition) playPureNode(c.targetNodeId); else { revealedIds.add("panorama:" + c.id); btn.remove(); if (pausesOnReveal(c) && !isEnded && !pVid.ended) pVid.play().catch(() => {}); revealPureChoices(node,[], isEnded || pVid.ended); } }); else btn.addEventListener('click', () => { decisions.push({ id: node.id, title: node.title, label: normalized.label || `选项 ${idx + 1}` }); playPureNode(normalized.targetNodeId); });
            if (c.gesture !== "delivery" && c.gesture !== "panorama") bindGesture(btn,c,pVid,id => { if (findP(id)) playPureNode(id); }); dialogue.gate(btn,c.requiresClue);
            pOverlay.appendChild(btn);
            if (c.gesture === "panorama") startPanoramaWhenReady(btn);
          });
        }

        const segmentIndicator = createSegmentIndicator(pVid, pImg);
        let purePlayVersion = 0;
        async function playPureNode(id) {
          const node = findP(id);
          if (!node) return;
          panorama.reset();
          dialogue.mount(node, decisions.length);
          const version = ++purePlayVersion;
          currentPureId = node.id;
          clearTimeout(pureSimTimer);
          clearTimeout(pureLast3Timer);
          revealedIds.clear();

          pVid.pause();
          pVid.ontimeupdate = null;
          pVid.onended = null;
          pVid.classList.add('hidden');
          pImg.classList.add('hidden');
          pSim.classList.add('hidden');
          pSim.classList.remove('flex');
          pEnd.classList.add('hidden');
          pEnd.classList.remove('flex');
          pOverlay.innerHTML = '';

          pBadge.textContent = node.title || '未命名片段';
          pTop.classList.remove('hidden');
          pTop.classList.add('flex');

          revealPureChoices(node, ['always'], false);
          const m = node.media;
          segmentIndicator.begin(m?.kind);
          let cachedSource;
          try { cachedSource = m && m.kind !== 'demo' ? await pureCache.get(m) : null; }
          catch (_) { if (version === purePlayVersion) segmentIndicator.failed(); return; }
          if (version !== purePlayVersion) return;
          if (cachedSource) segmentIndicator.bind(); else segmentIndicator.ready();
          if (m && m.kind === 'video' && cachedSource) {
            pVid.classList.remove('hidden');
            attachPureVideo(cachedSource);
            panorama.bind(pVid);
            if (!hasPendingInteraction(node,revealedIds)) pVid.play().catch(() => {});
            pVid.ontimeupdate = () => {
              revealPureChoices(node,['at'],false);
              if (pVid.duration && !isNaN(pVid.duration) && pVid.duration - pVid.currentTime <= 3) {
                revealPureChoices(node, ['last3s'], false);
              }
            };
            pVid.onended = () => revealPureChoices(node, ['always', 'last3s', 'ended'], true);
          } else if (m && m.kind === 'image' && cachedSource) {
            pImg.src = cachedSource;
            panorama.bind(pImg);
            pImg.classList.remove('hidden');
            pureLast3Timer = setTimeout(() => revealPureChoices(node, ['last3s'], false), 1000);
            pureSimTimer = setTimeout(() => revealPureChoices(node, ['always', 'last3s', 'ended'], true), 2000);
          } else {
            pSim.style.background = (m && m.gradient) || 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)';
            document.getElementById('pure-sim-badge').textContent = (m && m.name) ? `🎬 ${m.name}` : '剧情播放中';
            document.getElementById('pure-sim-title').textContent = node.title || '未命名片段';
            document.getElementById('pure-sim-subtitle').textContent = (m && m.desc) || '2 秒后自动弹出分支选项';
            pSim.classList.remove('hidden');
            pSim.classList.add('flex');
            pSimBar.classList.remove('animate-sim-bar');
            void pSimBar.offsetWidth;
            pSimBar.classList.add('animate-sim-bar');
            pureLast3Timer = setTimeout(() => revealPureChoices(node, ['last3s'], false), 1000);
            pureSimTimer = setTimeout(() => revealPureChoices(node, ['always', 'last3s', 'ended'], true), 2000);
          }
        }

        document.getElementById('btn-pure-start').addEventListener('click', () => {
          if (!pureCacheReady) { void warmPureStory(); return; }
          opening.hide();
          pCover.classList.add('hidden');
          playPureNode(startId);
        });
        void warmPureStory();
        document.getElementById('btn-pure-replay').addEventListener('click', () => { if (currentPureId) playPureNode(currentPureId); });
        function restartPure() { dialogue.restart(); decisions.length = 0; playPureNode(startId); }
        document.getElementById('btn-pure-restart').addEventListener('click', restartPure);
      }

      // ==================== 历史记录 (撤销 / 恢复) ====================
      function pushHistory() {
        const snapshot = JSON.stringify({
          nodes: state.nodes,
          assets: state.assets,
          selectedNodeId: state.selectedNodeId,
          selectedChoiceId: state.selectedChoiceId,
          selectedEdge: state.selectedEdge,
        });
        if (state.historyIndex < state.history.length - 1) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(snapshot);
        notifyChange();
        if (state.history.length > 50) state.history.shift();
        state.historyIndex = state.history.length - 1;
        updateHistoryButtons();
      }

      function updateHistoryButtons() {
        document.getElementById('btn-undo').disabled = state.historyIndex <= 0;
        document.getElementById('btn-redo').disabled = state.historyIndex >= state.history.length - 1;
      }

      function applyHistoryIndex(idx) {
        if (idx < 0 || idx >= state.history.length) return;
        selection.clear();
        state.historyIndex = idx;
        const parsed = JSON.parse(state.history[idx]);
        state.nodes = parsed.nodes;
        if (parsed.assets) state.assets = parsed.assets;
        state.assetOrderCounter = Math.max(0, ...state.assets.map(asset => asset.orderIndex || 0));
        renderMediaBin();
        state.selectedNodeId = parsed.selectedNodeId;
        state.selectedChoiceId = parsed.selectedChoiceId;
        state.selectedEdge = parsed.selectedEdge || null;
        updateHistoryButtons();
        renderAll();
      }

      // ==================== 视口变换与适配 ====================
      function applyViewportTransform() {
        tools?.refresh();
        notifyChange();
        canvasWorldEl.style.transform = `translate(${state.viewport.x}px, ${state.viewport.y}px) scale(${state.viewport.scale})`;
        document.getElementById('zoom-label').textContent = `${Math.round(state.viewport.scale * 100)}%`;
      }

      function screenToWorld(clientX, clientY) {
        const rect = canvasViewportEl.getBoundingClientRect();
        return {
          x: (clientX - rect.left - state.viewport.x) / state.viewport.scale,
          y: (clientY - rect.top - state.viewport.y) / state.viewport.scale,
        };
      }

      function fitViewToNodes() {
        if (state.nodes.length === 0) {
          state.viewport = { x: 120, y: 40, scale: 1 };
          applyViewportTransform();
          return;
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        state.nodes.forEach(n => {
          minX = Math.min(minX, n.x);
          minY = Math.min(minY, n.y);
          maxX = Math.max(maxX, n.x + getNodeW(n));
          maxY = Math.max(maxY, n.y + getNodeH(n));
        });

        const wsW = canvasViewportEl.clientWidth || 1280;
        const wsH = workspaceEl.clientHeight || 700;
        const floating = workspaceEl.dataset.layout === 'free' && wsW > 1000;
        const leftPad = floating && !mediaPanelEl.classList.contains('hidden') ? 350 : 12;
        const rightPad = floating && activeInspector ? 390 : 12;
        const availW = Math.max(240, wsW - leftPad - rightPad);
        const availH = Math.max(240, wsH - 96);

        const contentW = Math.max(200, maxX - minX + 100);
        const contentH = Math.max(200, maxY - minY + 100);
        const scale = clamp(Math.min(availW / contentW, availH / contentH, 1.0), 0.35, 1.15);

        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        state.viewport.scale = scale;
        state.viewport.x = Math.round(leftPad + availW / 2 - cx * scale);
        state.viewport.y = Math.round(48 + availH / 2 - cy * scale);
        applyViewportTransform();
      }

      // ==================== 悬浮面板拖拽与 8 方向缩放 ====================
      function bringPanelToFront(panelEl) {
        state.topZIndex += 1;
        panelEl.style.zIndex = String(state.topZIndex);
      }

      function clampPanelIntoWorkspace(panelEl) {
        if (workspaceEl.dataset.layout !== 'free') return;
        const wsW = workspaceEl.clientWidth || 1200;
        const wsH = workspaceEl.clientHeight || 600;
        const rect = panelEl.getBoundingClientRect();
        const wsRect = workspaceEl.getBoundingClientRect();
        let left = rect.left - wsRect.left;
        let top = rect.top - wsRect.top;
        const w = Math.min(rect.width || 340, wsW - 16);
        const headerHeight = panelEl.querySelector('[id^="inspector-panel-header"], #media-panel-header')?.getBoundingClientRect().height || 40;
        left = clamp(left, 8, Math.max(8, wsW - w - 8));
        top = clamp(top, 8, Math.max(8, wsH - headerHeight - 4));
        panelEl.style.right = 'auto';
        panelEl.style.bottom = 'auto';
        panelEl.style.left = `${Math.round(left)}px`;
        panelEl.style.top = `${Math.round(top)}px`;
      }

      function resetMediaPanelDock() {
        const wsH = workspaceEl.clientHeight || 600;
        panelStates.media.minimized = false;
        document.getElementById('media-panel-body').classList.remove('hidden');
        document.getElementById('btn-media-collapse').textContent = '收起';
        mediaPanelEl.style.right = 'auto';
        mediaPanelEl.style.bottom = 'auto';
        mediaPanelEl.style.left = '14px';
        mediaPanelEl.style.top = '14px';
        mediaPanelEl.style.width = '320px';
        mediaPanelEl.style.height = `${Math.max(PANEL_MIN_H, wsH - 28)}px`;
      }

      function resetInspectorPanelDock() {
        const wsW = workspaceEl.clientWidth || 1200;
        const wsH = workspaceEl.clientHeight || 600;
        panelStates.inspector.minimized = false;
        editorElement('inspector-panel-body').classList.remove('hidden');
        editorElement('btn-inspector-collapse').textContent = '收起';
        const w = 360;
        inspectorPanelEl.style.right = 'auto';
        inspectorPanelEl.style.bottom = 'auto';
        inspectorPanelEl.style.left = `${Math.max(14, wsW - w - 14)}px`;
        inspectorPanelEl.style.top = '14px';
        inspectorPanelEl.style.width = `${w}px`;
        inspectorPanelEl.style.height = `${Math.max(PANEL_MIN_H, wsH - 28)}px`;
      }

      function setupFloatingPanel(panelEl, headerEl) {
        panelEl.addEventListener('pointerdown', () => bringPanelToFront(panelEl));

        headerEl.addEventListener('pointerdown', e => {
          if (workspaceEl.dataset.layout !== 'free' || e.target.closest('button, input, label') || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          hideContextMenu();
          bringPanelToFront(panelEl);
          const rect = panelEl.getBoundingClientRect();
          const wsRect = workspaceEl.getBoundingClientRect();
          const left = rect.left - wsRect.left;
          const top = rect.top - wsRect.top;
          panelEl.style.right = 'auto';
          panelEl.style.bottom = 'auto';
          panelEl.style.left = `${left}px`;
          panelEl.style.top = `${top}px`;

          panelEl.setPointerCapture(e.pointerId);
          interact.panelHeaderHeight = headerEl.getBoundingClientRect().height || 40;
          interact.mode = 'move-panel';
          interact.panelEl = panelEl;
          interact.startX = e.clientX;
          interact.startY = e.clientY;
          interact.origLeft = left;
          interact.origTop = top;
          panelEl.classList.add('is-interacting-panel');
          document.body.classList.add('is-interacting');
        });

        panelEl.querySelectorAll('.panel-resizer').forEach(resizer => {
          resizer.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            hideContextMenu();
            bringPanelToFront(panelEl);
            const rect = panelEl.getBoundingClientRect();
            const wsRect = workspaceEl.getBoundingClientRect();
            const left = rect.left - wsRect.left;
            const top = rect.top - wsRect.top;
            panelEl.style.right = 'auto';
            panelEl.style.bottom = 'auto';
            panelEl.style.left = `${left}px`;
            panelEl.style.top = `${top}px`;
            panelEl.style.width = `${rect.width}px`;
            panelEl.style.height = `${rect.height}px`;

            interact.mode = 'resize-panel';
            interact.panelEl = panelEl;
            interact.resizeDir = resizer.dataset.dir;
            interact.startX = e.clientX;
            interact.startY = e.clientY;
            interact.origLeft = left;
            interact.origTop = top;
            interact.origWidth = rect.width;
            interact.origHeight = rect.height;
            panelEl.classList.add('is-interacting-panel');
            document.body.classList.add('is-interacting');
          });
        });
      }

      function switchLeftTab(tab) {
        state.activeLeftTab = tab;
        const btnMedia = document.getElementById('tab-btn-media');
        const btnButtons = document.getElementById('tab-btn-buttons');
        const panelMedia = document.getElementById('tab-panel-media');
        const panelButtons = document.getElementById('tab-panel-buttons');

        btnMedia.ariaPressed = String(tab === 'media');
        btnButtons.ariaPressed = String(tab !== 'media');
        if (tab === 'media') {
          btnMedia.className = 'py-1.5 rounded-md text-xs font-semibold bg-white text-blue-700 shadow-sm transition cursor-pointer';
          btnButtons.className = 'py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-800 transition cursor-pointer';
          panelMedia.classList.remove('hidden');
          panelMedia.classList.add('flex');
          panelButtons.classList.add('hidden');
          panelButtons.classList.remove('flex');
        } else {
          btnButtons.className = 'py-1.5 rounded-md text-xs font-semibold bg-white text-blue-700 shadow-sm transition cursor-pointer';
          btnMedia.className = 'py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-800 transition cursor-pointer';
          panelButtons.classList.remove('hidden');
          panelButtons.classList.add('flex');
          panelMedia.classList.add('hidden');
          panelMedia.classList.remove('flex');
        }
      }

      // ==================== 资料库排序 / 视图 / 按键样式库 ====================
      const uploadingMedia = new Map();
      function updateMedia(asset, fields) {
        Object.assign(asset, fields);
        for (const node of state.nodes) if (node.media?.id === asset.id) Object.assign(node.media, asset, fields);
        renderMediaBin();
        renderAll();
      }
      async function ensureStoredMedia(asset, file, force = false) {
        const source = state.assets.find(item => item.id === asset.id);
        const recovered = asset.reference || source?.reference || referenceFromLibraryKey(asset.libraryKey || source?.libraryKey);
        if (recovered && !asset.reference) updateMedia(asset, { reference: recovered });
        if (uploadingMedia.has(asset.id)) return uploadingMedia.get(asset.id);
        const task = (async () => {
          if (!mediaServices) throw new Error('请登录后上传素材');
          updateMedia(asset, { uploadState: asset.reference ? 'resolving' : 'uploading' });
          try {
            if (!asset.reference) {
              if (!file) {
                if (!asset.url?.startsWith('blob:')) throw new Error('请重新绑定本地素材');
                const response = await fetch(asset.url);
                if (!response.ok) throw new Error('本地素材已失效');
                const blob = await response.blob();
                file = new File([blob], asset.name, { type: asset.mimeType || blob.type });
              }
              asset.uploadKey ||= crypto.randomUUID();
              const reference = await mediaServices.upload(file, asset.uploadKey);
              updateMedia(asset, { reference });
            }
            const url = await mediaServices.resolve(asset.reference, force);
            updateMedia(asset, { url, uploadState: 'succeeded', missingLocalMedia: false });
          } catch (error) {
            updateMedia(asset, { uploadState: 'failed' });
            throw error;
          }
        })();
        uploadingMedia.set(asset.id, task);
        try { await task; } finally { uploadingMedia.delete(asset.id); }
      }
      function mediaFailureMessage(asset, error) {
        const node = state.nodes.find(node => node.media?.id === asset.id);
        const name = String(node?.title || asset.name || '未命名片段').slice(0, 45);
        if (error?.status === 401) return '登录已过期，请重新登录后再试';
        if (asset.reference) {
          if (error?.status === 403) return `分支「${name}」的作品无访问权限，请确认当前账号`;
          if ([404, 409, 410].includes(error?.status)) return `分支「${name}」的作品已删除或不可用，请从作品库重新选择`;
          return `分支「${name}」的作品地址读取失败，请稍后重试`;
        }
        if (asset.url?.startsWith('blob:')) return `分支「${name}」的本地素材上传失败，请在资料库重试`;
        return `分支「${name}」缺少原作品关联，请从作品库重新拖入视频`;
      }
      async function prepareMedia(includeLibrary = false, requireAddresses = true) {
        const seen = new Set();
        let failure;
        for (const asset of [...(includeLibrary ? state.assets : []), ...state.nodes.map(node => node.media).filter(Boolean)]) {
          if (asset.kind === 'demo' || seen.has(asset.id)) continue;
          seen.add(asset.id);
          const source = state.assets.find(item => item.id === asset.id);
          const recovered = asset.reference || source?.reference || referenceFromLibraryKey(asset.libraryKey || source?.libraryKey);
          if (recovered && !asset.reference) updateMedia(asset, { reference: recovered });
          try {
            if (!mediaServices && !asset.reference && asset.url?.startsWith('blob:')) continue;
            if (asset.reference && !requireAddresses) continue;
            if (asset.reference || asset.url?.startsWith('blob:')) await ensureStoredMedia(asset, undefined, true);
            else if (asset.url?.startsWith('./') || asset.url?.startsWith('../') || !asset.url) throw new Error('missing source');
          } catch (error) {
            if (!requireAddresses && asset.reference) continue;
            failure ||= Object.assign(new Error('media not ready'), { userMessage: mediaFailureMessage(asset, error) });
          }
        }
        if (failure) throw failure;
      }
      let preparingMedia = false;
      async function withStoredMedia(action, requireAddresses = true) {
        if (preparingMedia) return;
        preparingMedia = true;
        document.getElementById('btn-export-share').disabled = true;
        try { await prepareMedia(false, requireAddresses); action(); }
        catch (error) { showToast(error?.userMessage || '作品暂时无法读取，请稍后重试', 'warn'); }
        finally { preparingMedia = false; document.getElementById('btn-export-share').disabled = false; }
      }

      let importingBlueprint = false;
      async function importStoryFile(file) {
        if (importingBlueprint) return;
        importingBlueprint = true;
        try {
          if (file.size > 10 * 1024 * 1024) throw new Error('too large');
          const story = parseStoryBlueprint(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
          const resolvedReferences = new Map();
          for (const passage of story.passages) if (passage.media?.reference) {
            if (!mediaServices) throw new Error('需要登录');
            const reference = passage.media.reference;
            const key = `${reference.type}:${reference.id}`;
            if (!resolvedReferences.has(key)) {
              try { resolvedReferences.set(key, await mediaServices.resolve(reference, true)); }
              catch (_) { throw Object.assign(new Error('media access denied'), { code: 'media-access' }); }
            }
            passage.media.url = resolvedReferences.get(key);
          }
          const nodeIds = new Map(story.passages.map(node => [node.id, uid('n')]));
          const startId = story.meta?.startNodeId || story.passages.find(node => node.isStart)?.id || story.passages[0]?.id;
          const assets = [];
          const nodes = story.passages.map((node, index) => {
            let media = null;
            if (node.media) {
              media = assets.find(asset => asset.name === node.media.name && asset.url === node.media.url && asset.kind === node.media.kind && JSON.stringify(asset.reference || null) === JSON.stringify(node.media.reference || null));
              if (!media) {
                media = { ...node.media, id: uid('asset'), addedAt: Date.now(), orderIndex: assets.length + 1 };
                assets.push(media);
              }
            }
            return {
              id: nodeIds.get(node.id), title: node.title, isStart: node.id === startId,
              x: node.position?.x ?? (index % 4) * 240, y: node.position?.y ?? Math.floor(index / 4) * 200,
              width: node.size?.width || DEFAULT_NODE_W, height: node.size?.height || DEFAULT_NODE_H,
              media: media ? { ...media } : null,
              dialogue: node.dialogue,
              choices: node.choices.map((choice, choiceIndex) => ensureChoiceStyle({
                ...choice, failTarget:nodeIds.get(choice.failTarget) || undefined, id: uid('ch'), targetNodeId: nodeIds.get(choice.targetNodeId) || null,
                x: choice.position?.x, y: choice.position?.y,
              }, choiceIndex)),
            };
          });
          state.shareDraftId = crypto.randomUUID(); state.shareCode = null; state.shareRevision = 0; state.sharePending = null;
          state.nodes = nodes;
          state.assets = assets;
          state.assetOrderCounter = assets.length;
          state.selectedNodeId = nodeIds.get(startId) || null;
          state.selectedChoiceId = nodes.find(node => node.isStart)?.choices[0]?.id || null;
          state.selectedEdge = null;
          state.activeContext = 'canvas';
          closedInspectors.clear();
          pushHistory();
          renderMediaBin();
          renderAll();
          requestAnimationFrame(fitViewToNodes);
          showToast(`已恢复全部 ${nodes.length} 个分支及连线，可撤销导入`, 'success');
          if (assets.some(asset => asset.url?.startsWith('blob:') || asset.url?.startsWith('./'))) {
            showToast('JSON 不包含视频文件，本地或相对路径素材不可用时请重新绑定', 'warn');
          }
        } catch (error) {
          showToast(error?.code === 'media-access' ? '无法导入：部分素材不可用或无权访问，当前剧情未修改' : '无法导入：请选择有效的互动剧蓝图 JSON（不超过 10MB），当前剧情未修改', 'warn');
        } finally {
          importingBlueprint = false;
        }
      }

      function createAssetFromFile(file, offsetMs = 0, reference = null) {
        if (!file.type.startsWith('video/') && !file.type.startsWith('image/')) {
          showToast('请选择视频、图片或互动剧蓝图 JSON', 'warn');
          return null;
        }
        const isImg = file.type.startsWith('image/');
        const url = URL.createObjectURL(file);
        state.assetOrderCounter += 1;
        const asset = {
          id: uid('asset'),
          name: file.name,
          mimeType: file.type,
          uploadKey: crypto.randomUUID(),
          reference,
          kind: isImg ? 'image' : 'video',
          url,
          addedAt: Date.now() + offsetMs,
          orderIndex: state.assetOrderCounter,
        };
        state.assets.unshift(asset);
        if (reference) asset.uploadState = 'succeeded';
        else if (mediaServices) void ensureStoredMedia(asset, file).catch(() => showToast('素材上传失败，可在资料库重试上传', 'warn'));
        renderMediaBin();
        showToast(`已导入素材「${file.name}」`, 'success');
        return asset;
      }

      function getSortedAssets() {
        const list = [...state.assets];
        const naturalCompare = (a, b) =>
          (a.name || '').localeCompare(b.name || '', 'zh-CN', { numeric: true, sensitivity: 'base' });
        const typeRank = (kind) => (kind === 'video' ? 0 : kind === 'image' ? 1 : 2);

        switch (state.mediaSort) {
          case 'name-asc':
            return list.sort(naturalCompare);
          case 'name-desc':
            return list.sort((a, b) => naturalCompare(b, a));
          case 'newest':
            return list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0) || (b.orderIndex || 0) - (a.orderIndex || 0));
          case 'oldest':
            return list.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0) || (a.orderIndex || 0) - (b.orderIndex || 0));
          case 'type':
            return list.sort((a, b) => {
              const diff = typeRank(a.kind) - typeRank(b.kind);
              return diff !== 0 ? diff : naturalCompare(a, b);
            });
          case 'default':
          default:
            return list;
        }
      }

      function removeAssetFromBin(assetId) {
        const target = state.assets.find(a => a.id === assetId);
        if (!target) return;
        state.assets = state.assets.filter(a => a.id !== assetId);
        renderMediaBin();
        showToast(`已从资料库移除「${target.name}」`, 'info');
      }

      function updateMediaViewToggleUI() {
        const btnList = document.getElementById('btn-media-view-list');
        const btnGrid = document.getElementById('btn-media-view-grid');
        const activeCls = 'w-6 h-5 rounded flex items-center justify-center bg-white text-blue-600 shadow-sm transition cursor-pointer';
        const idleCls = 'w-6 h-5 rounded flex items-center justify-center text-slate-500 hover:text-slate-800 transition cursor-pointer';
        btnList.className = state.mediaView === 'list' ? activeCls : idleCls;
        btnGrid.className = state.mediaView === 'grid' ? activeCls : idleCls;
        btnList.setAttribute('aria-pressed', String(state.mediaView === 'list'));
        btnGrid.setAttribute('aria-pressed', String(state.mediaView === 'grid'));
      }

      const inlinePlayer = createInlinePlayer(attachVideoWithHls);
      window.addEventListener('pagehide', () => inlinePlayer.stop());

      let lastRefs = '';
      function renderMediaBin(persist = true) {
        if (persist) notifyChange();
        const listEl = document.getElementById('media-list');
        updateMediaViewToggleUI();
        inlinePlayer.stop(listEl);
        listEl.innerHTML = '';

        const isGrid = state.mediaView === 'grid';
        listEl.className = isGrid
          ? 'flex-1 overflow-y-auto p-3 pt-2.5 media-grid-layout min-h-0'
          : 'flex-1 overflow-y-auto p-3 pt-2.5 space-y-2 min-h-0';

        const query = document.getElementById('asset-query').value;
        const kind = document.getElementById('asset-kind').value;
        const counts = new Map();
        for (const n of state.nodes) {
          if (n.media) counts.set(n.media.id, (counts.get(n.media.id) || 0) + 1);
        }
        const sortedAssets = getSortedAssets().filter(asset =>
          matchesMedia(asset, query, kind === 'all' ? '' : kind, counts.has(asset.id)));
        document.getElementById('asset-count-badge').textContent =
          (sortedAssets.length === state.assets.length ? '' : sortedAssets.length + '/') + state.assets.length + ' 个素材';
        if (!sortedAssets.length && state.assets.length) {
          listEl.textContent = '没有匹配的素材';
          return;
        }
        if (sortedAssets.length === 0) {
          listEl.innerHTML = '<div class="col-span-full py-8 text-center text-xs text-slate-400">暂无素材，请点击上方或直接拖入 MP4 / 图片</div>';
          return;
        }

        sortedAssets.forEach(asset => {
          const card = document.createElement('div');
          card.draggable = true;
          const originalKindLabel = asset.kind === 'demo' ? '示例素材' : asset.kind === 'image' ? '图片素材' : '视频素材';
          const kindLabel = asset.uploadState === 'resolving' ? '正在获取作品地址…' : asset.uploadState === 'uploading' ? '正在上传到服务器…' : asset.uploadState === 'failed' ? (asset.reference ? '作品读取失败' : '素材上传失败') : asset.reference ? '服务器素材' : originalKindLabel;

          if (isGrid) {
            card.className = 'group relative flex flex-col rounded-lg border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 cursor-grab active:cursor-grabbing transition overflow-hidden p-1.5 gap-1.5';
            let thumbHtml = '';
            if (asset.kind === 'demo') {
              thumbHtml = `<div class="w-full aspect-video rounded-md flex items-center justify-center text-white text-sm font-bold" style="background:${escapeHtml(asset.gradient)}">▶</div>`;
            } else if (asset.kind === 'image') {
              thumbHtml = `<div class="w-full aspect-video rounded-md overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center"><img src="${escapeHtml(asset.url)}" class="w-full h-full object-contain pointer-events-none" alt=""/></div>`;
            } else {
              thumbHtml = '<div class="inline-player w-full aspect-video"></div>';
            }

            card.innerHTML = `
              ${thumbHtml}
              <div class="asset-info min-w-0 px-0.5">
                <div class="text-[11px] font-semibold text-slate-700 truncate" title="${escapeHtml(asset.name)}">${escapeHtml(asset.name)}</div>
                <div class="text-[10px] text-slate-400">${kindLabel}</div>
              </div>
              <button type="button" class="btn-del-asset opacity-0 group-hover:opacity-100 absolute top-2 right-2 w-5 h-5 rounded-full bg-slate-900/75 hover:bg-rose-600 text-white text-xs leading-none flex items-center justify-center transition cursor-pointer" title="从资料库移除">×</button>
            `;
          } else {
            card.className = 'group relative flex items-center gap-2.5 p-2 pr-7 rounded-lg border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 cursor-grab active:cursor-grabbing transition';
            let thumbHtml = '';
            if (asset.kind === 'demo') {
              thumbHtml = `<div class="w-11 h-8 rounded-md shrink-0 flex items-center justify-center text-white text-[10px] font-bold" style="background:${escapeHtml(asset.gradient)}">▶</div>`;
            } else if (asset.kind === 'image') {
              thumbHtml = `<div class="w-11 h-8 rounded-md shrink-0 overflow-hidden bg-slate-900 border border-slate-200"><img src="${escapeHtml(asset.url)}" class="w-full h-full object-cover pointer-events-none" alt=""/></div>`;
            } else {
              card.style.flexWrap = 'wrap';
              thumbHtml = '<div class="inline-player inline-player-list"></div>';
            }

            card.innerHTML = `
              ${thumbHtml}
              <div class="asset-info min-w-0 flex-1">
                <div class="text-xs font-semibold text-slate-700 truncate" title="${escapeHtml(asset.name)}">${escapeHtml(asset.name)}</div>
                <div class="text-[10px] text-slate-400">${kindLabel}</div>
              </div>
              <button type="button" class="btn-del-asset opacity-0 group-hover:opacity-100 absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 text-sm leading-none flex items-center justify-center transition cursor-pointer" title="从资料库移除">×</button>
            `;
          }

          inlinePlayer.bind(card.querySelector('.inline-player'), asset);
          if (asset.uploadState === 'failed') {
            const retry = document.createElement('button');
            retry.type = 'button'; retry.className = 'text-[11px] text-blue-600 px-1'; retry.textContent = asset.reference ? '重试读取' : '重试上传';
            retry.addEventListener('click', e => { e.stopPropagation(); void ensureStoredMedia(asset).catch(() => showToast(asset.reference ? '作品读取失败，请确认权限后重试或重新选择' : '素材上传失败，请重试或重新绑定', 'warn')); });
            card.appendChild(retry);
          }
          const actions = document.createElement('div');
          actions.className = 'asset-actions';
          const refs = document.createElement('button');
          refs.textContent = (counts.get(asset.id) || 0) + ' 处引用';
          refs.onclick = () => tools.find('素材引用 · ' + asset.name,
            state.nodes.filter(n => n.media?.id === asset.id).map(node => ({node})));
          const replace = document.createElement('button');
          replace.textContent = '替换';
          replace.title = '替换所有引用此素材的片段，保留互动';
          replace.onclick = () => {
            const file = document.createElement('input');
            file.type = 'file';
            file.accept = 'video/*,image/*';
            file.onchange = () => {
              const input = file.files[0];
              const affected = state.nodes.filter(n => n.media?.id === asset.id);
              if (!input || !state.assets.includes(asset)) return;
              if (!window.confirm('替换「' + asset.name + '」及其 ' + affected.length + ' 处引用？可撤销此操作。')) return;
              const next = createAssetFromFile(input);
              if (!next) return;
              for (const node of affected) node.media = {...next};
              state.assets = state.assets.filter(a => a.id !== asset.id);
              renderMediaBin();
              pushHistory();
              renderAll();
            };
            file.click();
          };
          actions.append(refs, replace);
          const info = card.querySelector('.asset-info');
          const kind = info.lastElementChild;
          kind.className = 'asset-kind';
          actions.prepend(kind);
          info.append(actions);
          const delBtn = card.querySelector('.btn-del-asset');
          delBtn.setAttribute('aria-label', '从资料库移除 ' + asset.name);
          replace.setAttribute('aria-label', '替换 ' + asset.name);
          refs.setAttribute('aria-label', '查看 ' + asset.name + ' 的引用');
          if (delBtn) {
            delBtn.addEventListener('pointerdown', e => e.stopPropagation());
            delBtn.addEventListener('click', e => {
              e.stopPropagation();
              removeAssetFromBin(asset.id);
            });
          }

          card.addEventListener('dragstart', e => {
            e.dataTransfer.setData('application/x-drama-asset-id', asset.id);
            e.dataTransfer.effectAllowed = 'copy';
          });

          listEl.appendChild(card);
        });
      }

      function applyOrAddPresetStyle(styleId) {
        const node = state.nodes.find(n => n.id === state.selectedNodeId);
        if (!node) {
          showToast('请先在画布中选中一个片段', 'warn');
          return;
        }
        addChoiceAndChildNode(node.id, { style: styleId });
      }

      function renderButtonLibrary() {
        const listEl = document.getElementById('button-presets-list');
        listEl.innerHTML = '';

        BUTTON_PRESETS.forEach(preset => {
          const item = document.createElement('button');
          item.type = 'button';
          item.draggable = true;
          item.className = 'style-sample';
          item.title = preset.desc;
          item.innerHTML = `
            <span class="style-canvas">
              <span class="drama-btn btn-style-${preset.id}">${preset.sampleText}</span>
            </span>
            <span>${preset.name}</span>
          `;

          item.addEventListener('dragstart', e => {
            e.dataTransfer.setData('application/x-drama-button-style', preset.id);
            e.dataTransfer.effectAllowed = 'copy';
          });
          item.addEventListener('click', () => applyOrAddPresetStyle(preset.id));

          listEl.appendChild(item);
        });
      }

      // ==================== 复制 / 粘贴 / 删除核心逻辑 ====================
      function selectGroup(nodes) {
        selection.clear();
        for (const node of nodes) selection.add(node.id);
        const first = nodes[0];
        if (first) closedInspectors.delete(first.id);
        state.selectedNodeId = first?.id || null;
        state.selectedChoiceId = first?.choices[0]?.id || null;
        state.selectedEdge = null;
        state.activeContext = 'canvas';
        renderAll();
      }

      function copySelectedNode(nodeId = state.selectedNodeId) {
        if (selection.has(nodeId) && selection.size > 1) {
          state.clipboard = { type: 'node', group: deepClone(state.nodes.filter(n => selection.has(n.id))) };
          showToast('已复制 ' + selection.size + ' 个片段');
          return;
        }
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node) return;
        state.clipboard = { type: 'node', data: deepClone(node) };
        showToast(`已复制片段「${node.title || '未命名片段'}」`, 'info');
      }

      function pasteNodeFromClipboard(targetWorldPos = null) {
        if (!state.clipboard || state.clipboard.type !== 'node') {
          showToast('剪贴板中没有可粘贴的片段', 'warn');
          return null;
        }
        if (state.clipboard.group) {
          const group = state.clipboard.group;
          const dx = targetWorldPos ? Math.round(targetWorldPos.x - group[0].x) : 36;
          const dy = targetWorldPos ? Math.round(targetWorldPos.y - group[0].y) : 36;
          const copies = cloneGroup(group, uid, dx, dy);
          if (!state.nodes.length) copies[0].isStart = true;
          state.nodes.push(...copies);
          selectGroup(copies);
          state.clipboard.group = deepClone(copies);
          pushHistory();
          return copies[0];
        }
        const src = state.clipboard.data;
        const clone = deepClone(src);
        clone.id = uid('n');
        clone.isStart = state.nodes.length === 0;
        const baseTitle = (src.title || '未命名片段').replace(/ \(副本\)$/, '');
        clone.title = `${baseTitle} (副本)`;

        if (targetWorldPos) {
          clone.x = Math.round(targetWorldPos.x - getNodeW(clone) / 2);
          clone.y = Math.round(targetWorldPos.y - getNodeH(clone) / 2);
        } else {
          clone.x = Math.round((src.x || 200) + 36);
          clone.y = Math.round((src.y || 150) + 36);
          state.clipboard.data.x = clone.x;
          state.clipboard.data.y = clone.y;
        }

        clone.choices = (clone.choices || []).map((c, idx) => ensureChoiceStyle({
          ...c,
          id: uid('ch'),
        }, idx));

        state.nodes.push(clone);
        state.selectedNodeId = clone.id;
        state.selectedChoiceId = clone.choices[0]?.id || null;
        state.selectedEdge = null;
        state.activeContext = 'canvas';
        pushHistory();
        renderAll();
        showToast(`已粘贴片段「${clone.title}」`, 'success');
        return clone;
      }

      function duplicateNode(nodeId = state.selectedNodeId) {
        if (selection.size > 1 && selection.has(nodeId)) {
          copySelectedNode(nodeId);
          return pasteNodeFromClipboard();
        }
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node) return;
        state.clipboard = { type: 'node', data: deepClone(node) };
        pasteNodeFromClipboard(null);
      }

      function copyStageButton(nodeId = state.selectedNodeId, choiceId = state.selectedChoiceId) {
        const node = state.nodes.find(n => n.id === nodeId);
        const choice = node?.choices.find(c => c.id === choiceId);
        if (!choice) return;
        state.clipboard = { type: 'button', data: deepClone(ensureChoiceStyle(choice)) };
        showToast(`已复制按键「${choice.label || '未命名按键'}」`, 'info');
      }

      function pasteStageButton(targetNodeId = state.selectedNodeId) {
        if (!state.clipboard || state.clipboard.type !== 'button') {
          showToast('剪贴板中没有可粘贴的按键', 'warn');
          return;
        }
        const node = state.nodes.find(n => n.id === targetNodeId);
        if (!node) {
          showToast('请先选中一个目标片段', 'warn');
          return;
        }
        const srcBtn = state.clipboard.data;
        const newX = clamp(Math.round((srcBtn.x + 4) * 10) / 10, 8, 92);
        const newY = clamp(Math.round((srcBtn.y + 4) * 10) / 10, 10, 90);
        state.clipboard.data.x = newX;
        state.clipboard.data.y = newY;

        const letter = String.fromCharCode(65 + (state.nodes.length % 26));
        const childNode = {
          id: uid('n'),
          title: `分支 ${letter}`,
          x: Math.round(node.x + (node.choices.length % 2 === 0 ? -110 : 110) + node.choices.length * 24),
          y: Math.round(node.y + getNodeH(node) + 90),
          width: DEFAULT_NODE_W,
          height: DEFAULT_NODE_H,
          isStart: false,
          media: null,
          choices: [],
        };
        state.nodes.push(childNode);

        const newChoice = ensureChoiceStyle({
          ...deepClone(srcBtn),
          id: uid('ch'),
          label: srcBtn.label ? `${srcBtn.label} (副本)` : `选项 ${letter}`,
          targetNodeId: childNode.id,
          x: newX,
          y: newY,
        }, node.choices.length);

        node.choices.push(newChoice);
        state.selectedChoiceId = newChoice.id;
        state.selectedEdge = null;
        state.activeContext = 'stage';
        pushHistory();
        renderAll();
        showToast(`已粘贴按键「${newChoice.label}」并自动连线`, 'success');
      }

      function deleteStageButton(nodeId, choiceId) {
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node) return;
        const choice = node.choices.find(c => c.id === choiceId);
        if (!choice) return;
        const label = choice.label || '未命名按键';
        node.choices = node.choices.filter(c => c.id !== choiceId);
        if (state.selectedChoiceId === choiceId) {
          state.selectedChoiceId = node.choices[0]?.id || null;
        }
        if (state.selectedEdge && state.selectedEdge.sourceNodeId === nodeId && state.selectedEdge.choiceId === choiceId) {
          state.selectedEdge = null;
        }
        pushHistory();
        renderAll();
        showToast(`已删除按键「${label}」`, 'danger');
      }

      function deleteEdgeConnection(sourceNodeId, choiceId) {
        const source = state.nodes.find(n => n.id === sourceNodeId);
        if (!source) return;
        const choice = source.choices.find(c => c.id === choiceId);
        if (!choice) return;
        const label = choice.label || '分支连线';
        source.choices = source.choices.filter(c => c.id !== choiceId);
        if (state.selectedChoiceId === choiceId) {
          state.selectedChoiceId = source.choices[0]?.id || null;
        }
        state.selectedEdge = null;
        pushHistory();
        renderAll();
        showToast(`已删除连线「${label}」`, 'danger');
      }

      function deleteNodeById(nodeId) {
        const target = state.nodes.find(n => n.id === nodeId);
        if (!target) return;
        const removed = selection.has(nodeId) ? new Set(selection) : new Set([nodeId]);
        if (removed.size > 1 && !confirm('删除已选的 ' + removed.size + ' 个片段及其连线？可通过撤销恢复。')) return;
        selection.clear();
        const title = removed.size > 1 ? removed.size + ' 个片段' : target.title || '未命名片段';
        state.nodes = state.nodes.filter(n => !removed.has(n.id));
        state.nodes.forEach(n => {
          n.choices.forEach(c => {
            if (removed.has(c.targetNodeId)) c.targetNodeId = null;
            if (removed.has(c.failTarget)) delete c.failTarget;
          });
        });
        if (state.nodes.length > 0 && !state.nodes.some(n => n.isStart)) {
          state.nodes[0].isStart = true;
        }
        if (removed.has(state.selectedNodeId)) {
          state.selectedNodeId = state.nodes[0]?.id || null;
          state.selectedChoiceId = state.nodes[0]?.choices[0]?.id || null;
        }
        if (state.selectedEdge && removed.has(state.selectedEdge.sourceNodeId)) {
          state.selectedEdge = null;
        }
        state.activeContext = 'canvas';
        pushHistory();
        renderAll();
        showToast(`已删除片段「${title}」`, 'danger');
      }

      function handleSmartDelete() {
        if (state.activeContext === 'stage' && state.selectedNodeId && state.selectedChoiceId) {
          deleteStageButton(state.selectedNodeId, state.selectedChoiceId);
          return;
        }
        if (state.selectedEdge) {
          deleteEdgeConnection(state.selectedEdge.sourceNodeId, state.selectedEdge.choiceId);
          return;
        }
        if (state.selectedNodeId) {
          deleteNodeById(state.selectedNodeId);
          return;
        }
        showToast('请先选中要删除的片段、连线或按键', 'warn');
      }

      // ==================== 自定义鼠标右键菜单 ====================
      function hideContextMenu() {
        contextMenuEl.classList.add('hidden');
        contextMenuEl.innerHTML = '';
      }

      function showContextMenu(clientX, clientY, items) {
        contextMenuEl.innerHTML = '';
        items.forEach(item => {
          if (item.divider) {
            const hr = document.createElement('div');
            hr.className = 'my-1 border-t border-slate-100';
            contextMenuEl.appendChild(hr);
            return;
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.disabled = Boolean(item.disabled);
          const baseCls = 'w-full px-3 py-1.5 text-left flex items-center justify-between gap-4 transition';
          const stateCls = item.disabled
            ? 'text-slate-300 cursor-not-allowed'
            : item.danger
              ? 'text-rose-600 hover:bg-rose-50 font-medium cursor-pointer'
              : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer';
          btn.className = `${baseCls} ${stateCls}`;
          btn.innerHTML = `
            <span class="truncate">${item.label}</span>
            ${item.shortcut ? `<span class="text-[10px] font-mono ${item.disabled ? 'text-slate-300' : item.danger ? 'text-rose-400' : 'text-slate-400'} shrink-0">${item.shortcut}</span>` : ''}
          `;
          if (!item.disabled) {
            btn.addEventListener('click', e => {
              e.stopPropagation();
              hideContextMenu();
              item.action();
            });
          }
          contextMenuEl.appendChild(btn);
        });

        contextMenuEl.classList.remove('hidden');
        const menuW = contextMenuEl.offsetWidth || 210;
        const menuH = contextMenuEl.offsetHeight || 180;
        const x = clamp(clientX, 8, window.innerWidth - menuW - 8);
        const y = clamp(clientY, 8, window.innerHeight - menuH - 8);
        contextMenuEl.style.left = `${x}px`;
        contextMenuEl.style.top = `${y}px`;
      }

      // ==================== 自由拖拽连线 / 改连核心算法 ====================
      function getPortCoords(node, port) {
        const w = getNodeW(node);
        const h = getNodeH(node);
        if (port === 'top')   return { x: node.x + w / 2, y: node.y };
        if (port === 'left')  return { x: node.x,         y: node.y + h / 2 };
        if (port === 'right') return { x: node.x + w,     y: node.y + h / 2 };
        return { x: node.x + w / 2, y: node.y + h };
      }

      function getRectBorderPoint(node, tx, ty, pad = 2) {
        const w = getNodeW(node);
        const h = getNodeH(node);
        const cx = node.x + w / 2;
        const cy = node.y + h / 2;
        const dx = tx - cx;
        const dy = ty - cy;
        if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
          return { x: cx, y: node.y + h + pad };
        }
        const hw = w / 2 + pad;
        const hh = h / 2 + pad;
        const scaleX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
        const scaleY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
        const t = Math.min(scaleX, scaleY);
        return { x: cx + dx * t, y: cy + dy * t };
      }

      function computeSmartEdgeGeometry(source, target, parallelIndex, parallelTotal, hasReverse) {
        const scx = source.x + getNodeW(source) / 2;
        const scy = source.y + getNodeH(source) / 2;
        const tcx = target.x + getNodeW(target) / 2;
        const tcy = target.y + getNodeH(target) / 2;

        const dx = tcx - scx;
        const dy = tcy - scy;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;

        const reverseBend = hasReverse ? 54 : 0;
        const parallelSpread = parallelTotal > 1 ? (parallelIndex - (parallelTotal - 1) / 2) * 44 : 0;
        let bend = reverseBend + parallelSpread;
        if (Math.abs(bend) < 1) {
          bend = Math.min(26, dist * 0.08) * (dx >= 0 ? -1 : 1);
        }

        const ctrlX = (scx + tcx) / 2 + nx * bend;
        const ctrlY = (scy + tcy) / 2 + ny * bend;

        const startPt = getRectBorderPoint(source, ctrlX, ctrlY, 2);
        const endPt = getRectBorderPoint(target, ctrlX, ctrlY, 6);

        const labelX = 0.25 * startPt.x + 0.5 * ctrlX + 0.25 * endPt.x;
        const labelY = 0.25 * startPt.y + 0.5 * ctrlY + 0.25 * endPt.y;

        return {
          d: `M ${startPt.x} ${startPt.y} Q ${ctrlX} ${ctrlY} ${endPt.x} ${endPt.y}`,
          startPt,
          endPt,
          ctrlX,
          ctrlY,
          labelX,
          labelY,
        };
      }

      function clearTempConnectionUI() {
        tempConnectionGroupEl.innerHTML = '';
        nodesLayerEl.querySelectorAll('.story-node.connect-target-hover').forEach(el => {
          el.classList.remove('connect-target-hover');
        });
        document.body.classList.remove('is-connecting');
      }

      function updateTempConnectionPreview(clientX, clientY) {
        const source = state.nodes.find(n => n.id === interact.connectSourceId);
        if (!source) return;

        const worldPt = screenToWorld(clientX, clientY);
        let targetNode = null;
        for (let i = state.nodes.length - 1; i >= 0; i -= 1) {
          const cand = state.nodes[i];
          if (cand.id === source.id) continue;
          if (
            worldPt.x >= cand.x - 6 &&
            worldPt.x <= cand.x + getNodeW(cand) + 6 &&
            worldPt.y >= cand.y - 6 &&
            worldPt.y <= cand.y + getNodeH(cand) + 6
          ) {
            targetNode = cand;
            break;
          }
        }

        interact.hoveredTargetId = targetNode ? targetNode.id : null;

        nodesLayerEl.querySelectorAll('.story-node').forEach(el => {
          if (targetNode && el.dataset.nodeId === targetNode.id) {
            el.classList.add('connect-target-hover');
          } else {
            el.classList.remove('connect-target-hover');
          }
        });

        let startPt;
        if (interact.mode === 'connect-port') {
          startPt = getPortCoords(source, interact.connectPort);
        } else {
          const refX = targetNode ? targetNode.x + getNodeW(targetNode) / 2 : worldPt.x;
          const refY = targetNode ? targetNode.y + getNodeH(targetNode) / 2 : worldPt.y;
          startPt = getRectBorderPoint(source, refX, refY, 2);
        }

        const endPt = targetNode
          ? getRectBorderPoint(targetNode, startPt.x, startPt.y, 7)
          : worldPt;

        const dx = endPt.x - startPt.x;
        const dy = endPt.y - startPt.y;
        const dist = Math.hypot(dx, dy) || 1;
        const pull = clamp(dist * 0.35, 36, 130);
        let cx1 = startPt.x + dx * 0.5;
        let cy1 = startPt.y + dy * 0.5;
        if (interact.mode === 'connect-port') {
          if (interact.connectPort === 'top')    { cx1 = startPt.x; cy1 = startPt.y - pull; }
          if (interact.connectPort === 'bottom') { cx1 = startPt.x; cy1 = startPt.y + pull; }
          if (interact.connectPort === 'left')   { cx1 = startPt.x - pull; cy1 = startPt.y; }
          if (interact.connectPort === 'right')  { cx1 = startPt.x + pull; cy1 = startPt.y; }
        }

        const ns = 'http://www.w3.org/2000/svg';
        tempConnectionGroupEl.innerHTML = '';
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', `M ${startPt.x} ${startPt.y} Q ${cx1} ${cy1} ${endPt.x} ${endPt.y}`);
        path.setAttribute('class', `temp-connect-path ${targetNode ? 'is-snapped' : ''}`);
        path.setAttribute('marker-end', targetNode ? 'url(#arrow-green)' : 'url(#arrow-blue)');
        tempConnectionGroupEl.appendChild(path);
      }

      function cancelActiveConnection(silent = false) {
        if (interact.mode !== 'connect-port' && interact.mode !== 'rewire-edge') return;
        clearTempConnectionUI();
        interact.mode = null;
        interact.connectSourceId = null;
        interact.connectChoiceId = null;
        interact.hoveredTargetId = null;
        interact.clickConnect = false;
        document.body.classList.remove('is-interacting');
        renderArrows();
        if (!silent) showToast('已取消连线', 'info');
      }

      function connectSourceToExistingTarget(sourceNodeId, targetNodeId) {
        const source = state.nodes.find(n => n.id === sourceNodeId);
        const target = state.nodes.find(n => n.id === targetNodeId);
        if (!source || !target || source.id === target.id) return;

        const idx = source.choices.length;
        const newChoice = ensureChoiceStyle({
          id: uid('ch'),
          label: `前往 ${target.title || '未命名片段'}`,
          targetNodeId: target.id,
          style: 'glass',
          x: idx % 2 === 0 ? 50 : (idx % 4 === 1 ? 30 : 70),
          y: clamp(64 + (idx % 3) * 12, 18, 86),
          widthPct: 42,
          fontScale: 1,
          opacity: 1,
          accentColor: '',
          timing: 'ended',
        }, idx);

        source.choices.push(newChoice);
        state.selectedNodeId = source.id;
        state.selectedChoiceId = newChoice.id;
        state.selectedEdge = { sourceNodeId: source.id, choiceId: newChoice.id };
        state.activeContext = 'canvas';
        pushHistory();
        renderAll();
        showToast(`已将「${source.title}」连接到「${target.title}」`, 'success');
      }

      function finishConnectionDrag(clientX, clientY) {
        const sourceId = interact.connectSourceId;
        const targetId = interact.hoveredTargetId;
        const mode = interact.mode;
        const choiceId = interact.connectChoiceId;
        const moved = interact.moved;

        clearTempConnectionUI();
        interact.mode = null;
        interact.connectSourceId = null;
        interact.connectChoiceId = null;
        interact.hoveredTargetId = null;
        interact.clickConnect = false;
        document.body.classList.remove('is-interacting');

        const source = state.nodes.find(n => n.id === sourceId);
        if (!source) {
          renderArrows();
          return;
        }

        if (mode === 'connect-port') {
          if (targetId && targetId !== sourceId) {
            connectSourceToExistingTarget(sourceId, targetId);
          } else if (moved) {
            const worldPt = screenToWorld(clientX, clientY);
            if (
              worldPt.x >= source.x && worldPt.x <= source.x + getNodeW(source) &&
              worldPt.y >= source.y && worldPt.y <= source.y + getNodeH(source)
            ) {
              renderArrows();
              return;
            }
            addChoiceAndChildNode(sourceId, {
              nodeX: worldPt.x - DEFAULT_NODE_W / 2,
              nodeY: worldPt.y - DEFAULT_NODE_H / 2,
            });
          } else {
            renderArrows();
          }
        } else if (mode === 'rewire-edge') {
          const choice = source.choices.find(c => c.id === choiceId);
          if (!choice) {
            renderArrows();
            return;
          }
          if (targetId && targetId !== sourceId) {
            const target = state.nodes.find(n => n.id === targetId);
            if (target && choice.targetNodeId !== target.id) {
              choice.targetNodeId = target.id;
              state.selectedEdge = { sourceNodeId: source.id, choiceId: choice.id };
              pushHistory();
              renderAll();
              showToast(`已将「${choice.label || '分支'}」改连到「${target.title}」`, 'success');
            } else {
              renderArrows();
            }
          } else if (moved) {
            const worldPt = screenToWorld(clientX, clientY);
            if (
              worldPt.x >= source.x && worldPt.x <= source.x + getNodeW(source) &&
              worldPt.y >= source.y && worldPt.y <= source.y + getNodeH(source)
            ) {
              renderArrows();
              return;
            }
            const letter = String.fromCharCode(65 + (state.nodes.length % 26));
            const newChild = {
              id: uid('n'),
              title: `分支 ${letter}`,
              x: Math.round(worldPt.x - DEFAULT_NODE_W / 2),
              y: Math.round(worldPt.y - DEFAULT_NODE_H / 2),
              width: DEFAULT_NODE_W,
              height: DEFAULT_NODE_H,
              isStart: false,
              media: null,
              choices: [],
            };
            state.nodes.push(newChild);
            choice.targetNodeId = newChild.id;
            state.selectedEdge = { sourceNodeId: source.id, choiceId: choice.id };
            pushHistory();
            renderAll();
            showToast(`已新建「${newChild.title}」并改连成功`, 'success');
          } else {
            renderArrows();
          }
        }
      }

      // ==================== 画布节点与弧形连线渲染 ====================
      function renderNodes() {
        if (!selection.has(state.selectedNodeId) || state.selectedEdge) selection.clear();
        tools?.refresh();
        inlinePlayer.stop(nodesLayerEl);
        nodesLayerEl.innerHTML = '';

        state.nodes.forEach(node => {
          const isSelected = node.id === state.selectedNodeId || selection.has(node.id);
          const hasMedia = Boolean(node.media);
          const w = getNodeW(node);
          const h = getNodeH(node);

          const el = document.createElement('div');
          el.dataset.nodeId = node.id;
          el.className = `story-node ${hasMedia ? '' : 'is-empty'} ${isSelected ? 'is-selected' : ''}`;
          el.style.left = `${node.x}px`;
          el.style.top = `${node.y}px`;
          el.style.width = `${w}px`;
          el.style.height = `${h}px`;

          const connectBadge = document.createElement('div');
          connectBadge.className = 'connect-target-badge';
          connectBadge.textContent = `松手连接到：${node.title || '未命名片段'}`;
          el.appendChild(connectBadge);

          if (node.isStart) {
            const startIcon = document.createElement('img');
            startIcon.className = 'absolute -left-9 top-4 w-7 h-7 pointer-events-none';
            startIcon.alt = '故事起点';
            startIcon.src = new URL('./icon-black.svg', import.meta.url).href;
            el.appendChild(startIcon);
          }

          let previewHtml = '';
          if (hasMedia) {
            if (node.media.kind === 'demo') {
              previewHtml = `<div class="flex-1 rounded-md flex items-center justify-center text-white text-[11px] font-semibold px-2 text-center overflow-hidden" style="background:${escapeHtml(node.media.gradient || "")}"><span class="truncate">▶ ${escapeHtml(node.media.name)}</span></div>`;
            } else if (node.media.kind === 'image') {
              previewHtml = `<div class="flex-1 rounded-md overflow-hidden bg-slate-900 flex items-center justify-center"><img src="${escapeHtml(node.media.url || "")}" class="w-full h-full object-contain pointer-events-none" alt=""/></div>`;
            } else {
              previewHtml = '<div class="inline-player flex-1"></div>';
            }
          } else {
            previewHtml = '<div class="flex-1 rounded-md flex items-center justify-center text-[11px] text-slate-400 text-center px-2">拖入视频/图片资料</div>';
          }

          const inner = document.createElement('div');
          inner.className = 'flex flex-col w-full h-full p-2.5 gap-1.5 overflow-hidden pointer-events-none';
          inner.innerHTML = `
            <div class="flex items-center justify-between gap-1 shrink-0">
              <span class="text-xs font-bold text-slate-800 truncate">${escapeHtml(node.title || '未命名片段')}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">${node.choices.length} 分支</span>
            </div>
            ${previewHtml}
          `;
          const interactions = document.createElement('button');
          interactions.textContent = '互动';
          interactions.className = 'pointer-events-auto text-xs text-blue-700 shrink-0';
          interactions.onpointerdown = event => event.stopPropagation();
          interactions.onclick = event => { event.stopPropagation(); openInteractions(node); };
          inlinePlayer.bind(inner.querySelector('.inline-player'), node.media);
          inner.firstElementChild.append(interactions);
          el.appendChild(inner);

          // 四向蓝点连线端口
          ['top', 'bottom', 'left', 'right'].forEach(dir => {
            const port = document.createElement('div');
            port.className = `node-port node-port-${dir}`;
            port.dataset.port = dir;
            port.title = '按住拖拽连线到任意节点（拖到空白处新建节点）';
            port.addEventListener('pointerdown', e => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              hideContextMenu();
              state.selectedNodeId = node.id;
              state.selectedEdge = null;
              interact.mode = 'connect-port';
              interact.connectSourceId = node.id;
              interact.connectPort = dir;
              interact.hoveredTargetId = null;
              interact.clickConnect = false;
              interact.startX = e.clientX;
              interact.startY = e.clientY;
              interact.moved = false;
              document.body.classList.add('is-interacting', 'is-connecting');
              updateTempConnectionPreview(e.clientX, e.clientY);
            });
            el.appendChild(port);
          });

          // 右下角缩放手柄
          const resizeHandle = document.createElement('div');
          resizeHandle.className = 'node-resize-handle';
          resizeHandle.title = '拖拽调整卡片大小';
          resizeHandle.innerHTML = '<svg class="w-2.5 h-2.5 text-white" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 3L3 9M9 7L7 9"/></svg>';
          resizeHandle.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            hideContextMenu();
            interact.mode = 'resize-node';
            interact.nodeId = node.id;
            interact.startX = e.clientX;
            interact.startY = e.clientY;
            interact.origNw = getNodeW(node);
            interact.origNh = getNodeH(node);
            interact.moved = false;
            document.body.classList.add('is-interacting');
          });
          el.appendChild(resizeHandle);

          // 左键选中与拖动
          el.addEventListener('pointerdown', e => {
            if (e.target.closest('.node-resize-handle') || e.target.closest('.node-port')) return;
            if (e.button !== 0) return;
            if (interact.mode === 'connect-port' && interact.clickConnect) {
              e.stopPropagation();
              updateTempConnectionPreview(e.clientX, e.clientY);
              finishConnectionDrag(e.clientX, e.clientY);
              return;
            }
            e.stopPropagation();
            hideContextMenu();
            if (e.shiftKey) {
              if (!selection.size && state.selectedNodeId) selection.add(state.selectedNodeId);
              if (selection.has(node.id)) selection.delete(node.id);
              else selection.add(node.id);
              selectGroup(state.nodes.filter(n => selection.has(n.id)));
              return;
            }
            if (!selection.has(node.id)) selection.clear();
            const reopenInspector = closedInspectors.delete(node.id);
            const changed = state.selectedNodeId !== node.id || state.selectedEdge !== null;
            state.selectedNodeId = node.id;
            state.selectedEdge = null;
            state.activeContext = 'canvas';
            if (changed || reopenInspector) {
              state.selectedChoiceId = node.choices[0]?.id || null;
              renderAll();
            }
            interact.mode = 'drag-node';
            interact.nodeId = node.id;
            interact.startX = e.clientX;
            interact.startY = e.clientY;
            interact.origNx = node.x;
            interact.origNy = node.y;
            const neighbors = state.nodes.filter(n => n !== node && !selection.has(n.id));
            interact.snapX = neighbors.map(n => [n.x, getNodeW(n)]);
            interact.snapY = neighbors.map(n => [n.y, getNodeH(n)]);
            dragPointer = { x: e.clientX, y: e.clientY };
            canvasViewportEl.setPointerCapture(e.pointerId);
            cancelAnimationFrame(dragPanFrame);
            dragPanTime = 0;
            dragPanFrame = requestAnimationFrame(panWhileDragging);
            interact.moved = false;
            document.body.classList.add('is-interacting');
          });

          // 右键菜单
          el.addEventListener('contextmenu', e => {
            e.preventDefault();
            e.stopPropagation();
            state.selectedNodeId = node.id;
            state.selectedChoiceId = node.choices[0]?.id || null;
            state.selectedEdge = null;
            state.activeContext = 'canvas';
            renderAll();

            showContextMenu(e.clientX, e.clientY, [
              { label: '➕ 新建片段', action: () => createNodeAt({ x: node.x + getNodeW(node) + DEFAULT_NODE_W / 2 + 32, y: node.y + DEFAULT_NODE_H / 2 }) },
              {
                label: '🔗 开始连线（点选目标）',
                action: () => {
                  interact.mode = 'connect-port';
                  interact.connectSourceId = node.id;
                  interact.connectPort = 'bottom';
                  interact.hoveredTargetId = null;
                  interact.clickConnect = true;
                  interact.moved = true;
                  document.body.classList.add('is-interacting', 'is-connecting');
                  updateTempConnectionPreview(e.clientX, e.clientY);
                  showToast('请点击目标片段完成连线（Esc 取消）', 'info');
                },
              },
              { divider: true },
              { label: '📄 复制片段', shortcut: 'Ctrl+C', action: () => copySelectedNode(node.id) },
              {
                label: '📋 粘贴片段',
                shortcut: 'Ctrl+V',
                disabled: !(state.clipboard && state.clipboard.type === 'node'),
                action: () => pasteNodeFromClipboard(null),
              },
              { label: '✨ 创建副本', shortcut: 'Ctrl+D', action: () => duplicateNode(node.id) },
              { divider: true },
              {
                label: '🚀 设为起点',
                disabled: node.isStart,
                action: () => {
                  state.nodes.forEach(n => { n.isStart = n.id === node.id; });
                  pushHistory();
                  renderAll();
                  showToast(`已将「${node.title}」设为起点`, 'success');
                },
              },
              { label: '▶ 从当前测试', action: () => startPlayerFromNode(node.id) },
              { divider: true },
              { label: '🗑️ 删除片段', shortcut: 'Del', danger: true, action: () => deleteNodeById(node.id) },
            ]);
          });

          // 接收拖入素材绑定
          el.addEventListener('dragover', e => {
            e.preventDefault();
            e.stopPropagation();
            el.classList.add('drop-target-hover');
          });
          el.addEventListener('dragleave', () => el.classList.remove('drop-target-hover'));
          el.addEventListener('drop', e => {
            e.preventDefault();
            e.stopPropagation();
            el.classList.remove('drop-target-hover');
            const style = e.dataTransfer.getData('application/x-drama-button-style');
            if (style && BUTTON_PRESETS.some(p => p.id === style)) { state.selectedNodeId = node.id; addChoiceAndChildNode(node.id, { style }); return; }
            handleDropOntoNode(node, e);
          });

          nodesLayerEl.appendChild(el);
        });
      }

      let lastEdge;
      function renderArrows() {
        arrowsGroupEl.innerHTML = '';
        const ns = 'http://www.w3.org/2000/svg';

        const pairCounts = new Map();
        const pairSeen = new Map();
        state.nodes.forEach(s => {
          s.choices.forEach(c => {
            if (!c.targetNodeId) return;
            const key = `${s.id}=>${c.targetNodeId}`;
            pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
          });
        });

        state.nodes.forEach(source => {
          const isFromSelected = source.id === state.selectedNodeId;

          source.choices.forEach((choice, idx) => {
            if (!choice.targetNodeId) return;
            const target = state.nodes.find(n => n.id === choice.targetNodeId);
            if (!target) return;

            const isEdgeSelected = Boolean(
              state.selectedEdge &&
              state.selectedEdge.sourceNodeId === source.id &&
              state.selectedEdge.choiceId === choice.id
            );
            const isBeingRewired =
              interact.mode === 'rewire-edge' &&
              interact.connectSourceId === source.id &&
              interact.connectChoiceId === choice.id;

            const key = `${source.id}=>${target.id}`;
            const revKey = `${target.id}=>${source.id}`;
            const parallelIdx = pairSeen.get(key) || 0;
            pairSeen.set(key, parallelIdx + 1);
            const parallelTotal = pairCounts.get(key) || 1;
            const hasReverse = pairCounts.has(revKey);

            const geom = computeSmartEdgeGeometry(source, target, parallelIdx, parallelTotal, hasReverse);

            const g = document.createElementNS(ns, 'g');
            g.setAttribute('class', 'edge-group');
            if (isBeingRewired) g.setAttribute('opacity', '0.22');

            const hitPath = document.createElementNS(ns, 'path');
            hitPath.setAttribute('d', geom.d);
            hitPath.setAttribute('class', 'edge-hit-path');

            const visiblePath = document.createElementNS(ns, 'path');
            visiblePath.setAttribute('d', geom.d);
            visiblePath.setAttribute('class', 'edge-visible-path');
            visiblePath.setAttribute('fill', 'none');
            visiblePath.setAttribute('style', 'pointer-events: none; transition: stroke 0.15s ease;');

            if (isEdgeSelected) {
              visiblePath.setAttribute('stroke', '#2563eb');
              visiblePath.setAttribute('stroke-width', '3');
              visiblePath.setAttribute('marker-end', 'url(#arrow-blue)');
            } else if (isFromSelected) {
              visiblePath.setAttribute('stroke', '#60a5fa');
              visiblePath.setAttribute('stroke-width', '2.2');
              visiblePath.setAttribute('marker-end', 'url(#arrow-soft-blue)');
            } else {
              visiblePath.setAttribute('stroke', '#94a3b8');
              visiblePath.setAttribute('stroke-width', '1.8');
              visiblePath.setAttribute('marker-end', 'url(#arrow-gray)');
            }

            hitPath.addEventListener('pointerdown', e => {
              if (e.button === 0 && lastEdge?.choice === choice && e.timeStamp - lastEdge.time < 400) {
                e.stopPropagation();
                lastEdge = null;
                const label = prompt('修改分支名称', choice.label || '');
                if (label !== null && label.trim() && label !== choice.label) {
                  choice.label = label.trim();
                  pushHistory();
                  renderAll();
                }
                return;
              }
              lastEdge = { choice, time: e.timeStamp };
              if (e.button !== 0) return;
              e.stopPropagation();
              hideContextMenu();
              state.selectedEdge = { sourceNodeId: source.id, choiceId: choice.id };
              state.activeContext = 'edge';
              renderArrows();
              showToast(`已选中连线「${choice.label || '分支'}」（可拖末端圆环改连，或按 Del 删除）`, 'info');
            });

            hitPath.addEventListener('contextmenu', e => {
              e.preventDefault();
              e.stopPropagation();
              state.selectedEdge = { sourceNodeId: source.id, choiceId: choice.id };
              state.activeContext = 'edge';
              renderArrows();

              showContextMenu(e.clientX, e.clientY, [
                {
                  label: `🎯 跳转到目标片段「${target.title || '未命名'}」`,
                  action: () => {
                    state.selectedNodeId = target.id;
                    state.selectedChoiceId = target.choices[0]?.id || null;
                    state.selectedEdge = null;
                    state.activeContext = 'canvas';
                    renderAll();
                  },
                },
                { divider: true },
                {
                  label: '🗑️ 删除此连线',
                  shortcut: 'Del',
                  danger: true,
                  action: () => deleteEdgeConnection(source.id, choice.id),
                },
              ]);
            });

            const labelStr = choice.label || `选项 ${idx + 1}`;
            const textBgW = Math.max(44, labelStr.length * 10.5 + 14);
            const labelBg = document.createElementNS(ns, 'rect');
            labelBg.setAttribute('x', String(geom.labelX - textBgW / 2));
            labelBg.setAttribute('y', String(geom.labelY - 10));
            labelBg.setAttribute('width', String(textBgW));
            labelBg.setAttribute('height', '20');
            labelBg.setAttribute('rx', '10');
            labelBg.setAttribute('fill', isEdgeSelected ? 'var(--edge-surface, #eff6ff)' : 'var(--edge-surface, rgba(240, 245, 255, 0.95))');
            labelBg.setAttribute('stroke', isEdgeSelected ? 'var(--edge-highlight, #93c5fd)' : 'var(--edge-border, rgba(203, 213, 225, 0.85))');
            labelBg.setAttribute('stroke-width', '1');
            labelBg.setAttribute('style', 'pointer-events: none;');

            const text = document.createElementNS(ns, 'text');
            text.setAttribute('x', String(geom.labelX));
            text.setAttribute('y', String(geom.labelY + 3.5));
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('fill', isEdgeSelected ? 'var(--edge-highlight, #1d4ed8)' : isFromSelected ? 'var(--edge-highlight, #2563eb)' : 'var(--edge-label, #475569)');
            text.setAttribute('font-size', '11');
            text.setAttribute('font-weight', isEdgeSelected ? '700' : '600');
            text.setAttribute('style', 'pointer-events: none;');
            text.textContent = labelStr;

            g.appendChild(hitPath);
            g.appendChild(visiblePath);
            g.appendChild(labelBg);
            g.appendChild(text);

            // 选中连线时显示末端可拖拽改连圆环
            if (isEdgeSelected && !isBeingRewired) {
              const rewireHandle = document.createElementNS(ns, 'circle');
              rewireHandle.setAttribute('cx', String(geom.endPt.x));
              rewireHandle.setAttribute('cy', String(geom.endPt.y));
              rewireHandle.setAttribute('r', '7');
              rewireHandle.setAttribute('class', 'edge-rewire-handle');

              const titleEl = document.createElementNS(ns, 'title');
              titleEl.textContent = '按住拖动可改连到其他片段';
              rewireHandle.appendChild(titleEl);

              rewireHandle.addEventListener('pointerdown', e => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                hideContextMenu();
                interact.mode = 'rewire-edge';
                interact.connectSourceId = source.id;
                interact.connectChoiceId = choice.id;
                interact.hoveredTargetId = null;
                interact.clickConnect = false;
                interact.startX = e.clientX;
                interact.startY = e.clientY;
                interact.moved = false;
                document.body.classList.add('is-interacting', 'is-connecting');
                renderArrows();
                updateTempConnectionPreview(e.clientX, e.clientY);
              });

              g.appendChild(rewireHandle);
            }

            arrowsGroupEl.appendChild(g);
          });
        });
      }

      function renderAll() {
        notifyChange();
        const refs = state.nodes.map(n => n.media?.id).join('|');
        if (refs !== lastRefs) {
          lastRefs = refs;
          renderMediaBin();
        }
        renderNodes();
        renderArrows();
        renderInspector();
        if (!document.getElementById('stage-modal').classList.contains('hidden')) {
          renderLargeStage();
        }
      }

      // ==================== 素材拖放与自动连线 ====================
      function resolveAssetFromDropEvent(e) {
        const assetId = e.dataTransfer.getData('application/x-drama-asset-id');
        if (assetId) {
          return state.assets.find(a => a.id === assetId) || null;
        }
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
          return createAssetFromFile(files[0]);
        }
        return null;
      }

      function handleDropOntoNode(node, e) {
        const asset = resolveAssetFromDropEvent(e);
        if (!asset) return;
        node.media = { ...asset };
        state.selectedNodeId = node.id;
        state.selectedEdge = null;
        state.activeContext = 'canvas';
        pushHistory();
        renderAll();
        showToast(`已将「${asset.name}」绑定到「${node.title}」`, 'success');
      }

      function addChoiceAndChildNode(parentNodeId, options = {}) {
        const parent = state.nodes.find(n => n.id === parentNodeId);
        if (!parent) return null;

        const nextIndex = parent.choices.length;
        const letter = String.fromCharCode(65 + (state.nodes.length % 26));
        const newChild = {
          id: uid('n'),
          title: options.title || `分支 ${letter}`,
          x: typeof options.nodeX === 'number' ? Math.round(options.nodeX) : Math.round(parent.x + (nextIndex === 0 ? -115 : nextIndex === 1 ? 115 : (nextIndex - 0.5) * 200)),
          y: typeof options.nodeY === 'number' ? Math.round(options.nodeY) : Math.round(parent.y + getNodeH(parent) + 90),
          width: DEFAULT_NODE_W,
          height: DEFAULT_NODE_H,
          isStart: false,
          media: options.media || null,
          choices: [],
        };

        const preset = BUTTON_PRESETS.find(p => p.id === options.style);
        const newChoice = ensureChoiceStyle({
          id: uid('ch'),
          label: options.label || (preset ? preset.sampleText : `前往 ${newChild.title}`),
          targetNodeId: newChild.id,
          style: options.style || 'glass',
          x: typeof options.x === 'number' ? clamp(Math.round(options.x), 8, 92) : 50,
          y: typeof options.y === 'number' ? clamp(Math.round(options.y), 10, 90) : clamp(64 + nextIndex * 14, 18, 86),
          widthPct: options.style === 'hotspot' ? 28 : 42,
          fontScale: 1,
          opacity: 1,
          accentColor: '',
          timing: options.style === 'hotspot' ? 'always' : 'ended',
        }, nextIndex);

        state.nodes.push(newChild);
        parent.choices.push(newChoice);
        state.selectedChoiceId = newChoice.id;
        state.selectedEdge = null;
        state.activeContext = 'stage';
        pushHistory();
        renderAll();
        showToast(`已创建「${newChild.title}」并自动连线`, 'success');
        return newChoice;
      }

      // ==================== HLS / MP4 安全视频挂载 ====================
      function attachVideoWithHls(videoEl, url, hlsKey) {
        if (hlsKey === 'inspectorHls') hlsKey = `inspectorHls:${activeInspector.nodeId}`;
        if (playerState[hlsKey]) {
          try { playerState[hlsKey].destroy(); } catch (_) {}
          delete playerState[hlsKey];
        }
        if (!url) {
          delete videoEl.dataset.loadedUrl;
          videoEl.removeAttribute('src');
          videoEl.load();
          return;
        }
        const isM3u8 = url.toLowerCase().includes('.m3u8');
        if (isM3u8 && typeof window.Hls !== 'undefined' && window.Hls.isSupported()) {
          const hls = new window.Hls();
          hls.loadSource(url);
          hls.attachMedia(videoEl);
          playerState[hlsKey] = hls;
          return hls;
        } else {
          videoEl.src = url;
        }
      }

      // ==================== 16:9 舞台按键渲染与拖拽 ====================
      function renderStageButtons(node, overlayEl, stageContainerEl, guideXEl, guideYEl, baseFontPx = 11) {
        overlayEl.innerHTML = '';
        if (!node) return;

        node.choices.forEach((choice, idx) => {
          ensureChoiceStyle(choice, idx);
          const isSelected = choice.id === state.selectedChoiceId;

          const wrap = document.createElement('div');
          wrap.dataset.choiceId = choice.id;
          wrap.classList.toggle('timed-delivery-edit', standalone(choice) || choice.gesture === 'delivery' && choice.timing === 'at');
          wrap.className = `stage-btn-wrapper ${isSelected ? 'is-selected-choice' : ''}`;
          wrap.style.left = `${choice.x}%`;
          wrap.style.top = `${choice.y}%`;
          wrap.style.width = `${choice.widthPct}%`;
          if (choice.heightPct) wrap.style.height = `${choice.heightPct}%`;
          wrap.style.transform = `translate(-50%, -50%) rotate(${choice.rotation}deg)`;
          wrap.style.opacity = String(choice.opacity);
          wrap.style.zIndex = isSelected ? '25' : String(12 + idx);

          const btn = document.createElement('div');
          btn.className = `drama-btn btn-style-${choice.style} w-full`;
          btn.style.fontSize = `${Math.round(baseFontPx * choice.fontScale)}px`;
          btn.innerHTML = buildStyledButtonInnerHtml(choice, idx);
          applyAccentColorOverride(btn, choice);
          renderGestureMarker(btn,choice,true);
          if (choice.gesture === "delivery" && isSelected) {
            const zone = deliveryZone(overlayEl,choice,area => {
              choice.deliveryArea = area;
              pushHistory();
              renderAll();
            });
            zone.classList.toggle('timed-delivery-edit', choice.timing === 'at');
            zone.dataset.nodeId = node.id;
            zone.dataset.choiceId = choice.id;
          }
          btn.style.rotate = 'none';
          if (choice.heightPct) btn.style.height = '100%';

          const resizeHandle = document.createElement('div');
          resizeHandle.className = 'stage-btn-resize-handle';
          resizeHandle.title = '拖拽调整按键宽度和高度';
          resizeHandle.innerHTML = '<svg class="w-2.5 h-2.5 text-white" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 3L3 9M9 7L7 9"/></svg>';
          resizeHandle.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            hideContextMenu();
            state.selectedChoiceId = choice.id;
            state.activeContext = 'stage';
            interact.mode = 'resize-stage-btn';
            interact.nodeId = node.id;
            interact.choiceId = choice.id;
            interact.stageContainerEl = stageContainerEl;
            interact.startX = e.clientX;
            interact.origCw = choice.widthPct;
            interact.startY = e.clientY;
            interact.origCh = choice.heightPct || wrap.offsetHeight / stageContainerEl.getBoundingClientRect().height * 100;
            interact.moved = false;
            document.body.classList.add('is-interacting');
          });

          wrap.addEventListener('pointerdown', e => {
            if (e.target.closest('.stage-btn-resize-handle')) return;
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            hideContextMenu();
            const changed = state.selectedChoiceId !== choice.id;
            state.selectedChoiceId = choice.id;
            state.selectedEdge = null;
            state.activeContext = 'stage';
            if (changed) {
              renderInspector();
              if (!document.getElementById('stage-modal').classList.contains('hidden')) renderLargeStage();
            }
            interact.mode = 'drag-stage-btn';
            interact.nodeId = node.id;
            interact.choiceId = choice.id;
            interact.stageContainerEl = stageContainerEl;
            interact.guideXEl = guideXEl;
            interact.guideYEl = guideYEl;
            interact.startX = e.clientX;
            interact.startY = e.clientY;
            interact.origCx = choice.x;
            interact.origCy = choice.y;
            interact.moved = false;
            document.body.classList.add('is-interacting');
          });

          wrap.addEventListener('contextmenu', e => {
            e.preventDefault();
            e.stopPropagation();
            state.selectedChoiceId = choice.id;
            state.selectedEdge = null;
            state.activeContext = 'stage';
            renderInspector();
            if (!document.getElementById('stage-modal').classList.contains('hidden')) renderLargeStage();

            showContextMenu(e.clientX, e.clientY, [
              { label: '📄 复制按键', shortcut: 'Ctrl+C', action: () => copyStageButton(node.id, choice.id) },
              {
                label: '📋 粘贴按键',
                shortcut: 'Ctrl+V',
                disabled: !(state.clipboard && state.clipboard.type === 'button'),
                action: () => pasteStageButton(node.id),
              },
              { divider: true },
              { label: '🗑️ 删除按键', shortcut: 'Del', danger: true, action: () => deleteStageButton(node.id, choice.id) },
            ]);
          });

          wrap.addEventListener('dragover', e => {
            if (e.dataTransfer.types.includes('application/x-drama-button-style')) {
              e.preventDefault();
              e.stopPropagation();
              wrap.classList.add('drop-style-hover');
            }
          });
          wrap.addEventListener('dragleave', () => wrap.classList.remove('drop-style-hover'));
          wrap.addEventListener('drop', e => {
            const styleId = e.dataTransfer.getData('application/x-drama-button-style');
            if (!styleId) return;
            e.preventDefault();
            e.stopPropagation();
            wrap.classList.remove('drop-style-hover');
            choice.style = styleId;
            choice.accentColor = '';
            state.selectedChoiceId = choice.id;
            state.activeContext = 'stage';
            pushHistory();
            renderAll();
            showToast('已更换按键样式', 'success');
          });

          if (choice.gesture === 'panorama' && choice.panoramaImage) {
            btn.tabIndex = 0;
            btn.setAttribute('role','button');
            bindPanoramaChoice(btn,choice,null,() => {},stageContainerEl);
            btn.title = '点击预览环视，拖动图标调整位置';
            let press;
            btn.addEventListener('pointerdown', event => { press = [event.clientX,event.clientY]; });
            btn.addEventListener('click', event => {
              if (press && Math.hypot(event.clientX-press[0],event.clientY-press[1]) > 4) event.stopImmediatePropagation();
              press = null;
            },true);
            btn.onkeydown = event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); btn.click(); }
            };
          }
          wrap.appendChild(btn);
          wrap.appendChild(resizeHandle);
          overlayEl.appendChild(wrap);
        });
      }

      function applyQuickButtonLayout(mode) {
        const node = state.nodes.find(n => n.id === state.selectedNodeId);
        if (!node || node.choices.length === 0) {
          showToast('当前片段还没有按键', 'warn');
          return;
        }
        const n = node.choices.length;
        node.choices.forEach((c, i) => {
          ensureChoiceStyle(c, i);
          if (mode === 'stack') {
            const step = Math.min(16, 56 / Math.max(n, 1));
            const startY = 50 - ((n - 1) * step) / 2 + 12;
            c.x = 50;
            c.y = Math.round(clamp(startY + i * step, 15, 88));
            c.widthPct = 46;
          } else if (mode === 'bottom') {
            const margin = 8;
            const gap = 4;
            const w = clamp(Math.floor((100 - margin * 2 - gap * (n - 1)) / n), 20, 44);
            const totalW = w * n + gap * (n - 1);
            const startX = (100 - totalW) / 2 + w / 2;
            c.x = Math.round(startX + i * (w + gap));
            c.y = 82;
            c.widthPct = w;
          } else if (mode === 'split') {
            c.x = i % 2 === 0 ? 26 : 74;
            c.y = Math.round(clamp(68 + Math.floor(i / 2) * 15, 20, 86));
            c.widthPct = 38;
          }
        });
        pushHistory();
        renderAll();
        showToast('已完成一键排版', 'success');
      }

      // ==================== 右侧属性检查器 ====================
      function renderChoiceStyleEditor(node) {
        const box = editorElement('choice-style-editor');
        const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
        if (!choice) {
          box.classList.add('hidden');
          return;
        }
        ensureChoiceStyle(choice);
        box.classList.remove('hidden');


        editorElement('cse-coords-badge').textContent = `X:${Math.round(choice.x)}% Y:${Math.round(choice.y)}% 宽:${Math.round(choice.widthPct)}%`;

        for (const key of ['widthPct', 'heightPct', 'rotation', 'radius', 'backgroundColor', 'textColor']) {
          editorElement(`cse-custom-${key}`).value = choice[key] || (key.endsWith('Color') ? '#ffffff' : 0);
        }
        editorElement('cse-image-status').textContent = choice.buttonImage ? '已设置图片背景' : '未设置图片背景';
        const imagePreview = editorElement('cse-image-preview');
        imagePreview.hidden = !choice.buttonImage;
        if (choice.buttonImage) imagePreview.src = choice.buttonImage;
        else imagePreview.removeAttribute('src');
        editorElement('cse-image-cloud').classList.toggle('hidden', Boolean(choice.buttonImage));
        const labelInput = editorElement('cse-label-input');
        if (document.activeElement !== labelInput) labelInput.value = choice.label || '';

        const targetSelect = editorElement('cse-target-select');
        targetSelect.innerHTML = '';
        const noneOpt = document.createElement('option');
        noneOpt.value = '';
        noneOpt.textContent = '-- 未连接 --';
        targetSelect.appendChild(noneOpt);
        state.nodes.forEach(cand => {
          if (cand.id === node.id) return;
          const opt = document.createElement('option');
          opt.value = cand.id;
          opt.textContent = cand.title || '未命名片段';
          if (cand.id === choice.targetNodeId) opt.selected = true;
          targetSelect.appendChild(opt);
        });

        const chipsWrap = editorElement('cse-style-chips');
        chipsWrap.innerHTML = '';
        BUTTON_PRESETS.forEach(p => {
          const active = choice.style === p.id;
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = `px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
            active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-400'
          }`;
          chip.textContent = p.name;
          chip.addEventListener('click', () => {
            choice.style = p.id;
            choice.accentColor = '';
            pushHistory();
            renderAll();
          });
          chipsWrap.appendChild(chip);
        });

        const atInput = editorElement('cse-at-seconds');
        const playback = editorElement('cse-playback');
        playback.value = choice.pauseOnAppear ? 'pause' : 'continue';
        editorElement('cse-playback-label').hidden = choice.timing !== 'at';
        playback.closest('.trigger-options').hidden = choice.timing !== 'at';
        if (document.activeElement !== atInput) atInput.value = choice.timing === 'at' ? String(choice.atSeconds ?? 0) : '';
        editorElement('cse-use-playhead').disabled = node.media?.kind !== 'video';
        inspectorPanelEl.querySelectorAll('.cse-timing-btn').forEach(btn => {
          const active = btn.dataset.timing === choice.timing;
          btn.setAttribute('aria-pressed', String(active));
          btn.className = `cse-timing-btn py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
            active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-400'
          }`;
        });

        editorElement('cse-scale-slider').value = String(choice.fontScale);
        editorElement('cse-scale-val').textContent = `${Math.round(choice.fontScale * 100)}%`;
        editorElement('cse-opacity-slider').value = String(choice.opacity);
        editorElement('cse-opacity-val').textContent = `${Math.round(choice.opacity * 100)}%`;
        editorElement('cse-color-picker').value = choice.accentColor || '#3b82f6';
      }

      function useInspector(record) {
        if (activeInspector && activeInspector !== record) {
          for (const [id, el] of activeInspector.controls) el.id = `${id}--${activeInspector.nodeId}`;
        }
        activeInspector = record;
        inspectorPanelEl = record.el;
        panelStates.inspector = record.ui;
        for (const [id, el] of record.controls) el.id = id;
      }

      function activateInspector(record) {
        if (!inspectors.has(record.nodeId)) return;
        if (activeInspector?.nodeId === state.selectedNodeId) activeInspector.choiceId = state.selectedChoiceId;
        const changed = state.selectedNodeId !== record.nodeId;
        useInspector(record);
        state.selectedNodeId = record.nodeId;
        state.selectedChoiceId = record.choiceId;
        state.selectedEdge = null;
        bringPanelToFront(record.el);
        if (changed) { renderNodes(); renderArrows(); }
      }

      function disposeInspector(record) {
        const video = record.controls.get('inspector-video-el');
        video.pause();
        video.removeAttribute('src');
        video.load();
        const hlsKey = `inspectorHls:${record.nodeId}`;
        playerState[hlsKey]?.destroy();
        delete playerState[hlsKey];
        record.el.remove();
      }

      function createInspector(node) {
        const el = inspectorTemplate.cloneNode(true);
        el.classList.add('node-inspector-panel');
        el.dataset.inspectorNodeId = node.id;
        const controls = new Map([[ 'inspector-panel', el ]]);
        el.querySelectorAll('[id]').forEach(control => controls.set(control.id, control));
        const record = { nodeId: node.id, el, controls, choiceId: node.choices[0]?.id || null, ui: { minimized: false, savedHeight: 560 } };
        inspectors.set(node.id, record);
        for (const [id, control] of controls) control.id = `${id}--${node.id}`;
        workspaceEl.appendChild(el);
        useInspector(record);
        bindInspectorControls();
        resetInspectorPanelDock();
        const offset = ((inspectors.size - 1) % 6) * 32;
        el.style.left = `${Math.max(8, parseFloat(el.style.left) - offset)}px`;
        el.style.top = `${14 + offset}px`;
        el.style.height = `${Math.max(220, workspaceEl.clientHeight - 28 - offset)}px`;
        for (const event of ['pointerdown', 'click', 'focusin', 'input', 'change', 'drop', 'contextmenu']) {
          el.addEventListener(event, () => activateInspector(record), true);
        }
        return record;
      }

      function renderInspector() {
        if (activeInspector && activeInspector.nodeId === state.selectedNodeId) activeInspector.choiceId = state.selectedChoiceId;
        const selectedNodeId = state.selectedNodeId;
        const selectedChoiceId = state.selectedChoiceId;
        const liveIds = new Set(state.nodes.map(node => node.id));
        for (const id of savedPanels.keys()) if (!liveIds.has(id)) savedPanels.delete(id);
        for (const [id, record] of inspectors) {
          if (!liveIds.has(id)) { disposeInspector(record); inspectors.delete(id); }
        }
        for (const id of closedInspectors) if (!liveIds.has(id)) closedInspectors.delete(id);
        for (const node of state.nodes) {
          if (closedInspectors.has(node.id)) continue;
          if (workspaceEl.dataset.layout !== 'free' && node.id !== selectedNodeId) {
            const previous = inspectors.get(node.id);
            if (previous) {
              const video = previous.controls.get('inspector-video-el');
              if (!video.paused) video.pause();
            }
            continue;
          }
          const record = inspectors.get(node.id) || createInspector(node);
          useInspector(record);
          state.selectedNodeId = node.id;
          state.selectedChoiceId = node.id === selectedNodeId ? selectedChoiceId : record.choiceId;
          const saved = savedPanels.get(node.id);
          if (saved) {
            record.el.style.cssText = saved.style;
            panelStates.inspector = record.ui = saved.ui;
            record.controls.get('inspector-panel-body').classList.toggle('hidden', saved.ui.minimized);
            record.controls.get('btn-inspector-collapse').textContent = saved.ui.minimized ? '展开' : '收起';
            if (node.id !== selectedNodeId) state.selectedChoiceId = saved.choiceId;
            savedPanels.delete(node.id);
          }
          renderInspectorContent();
          if (saved) {
            record.controls.get('inspector-panel-body').scrollTop = saved.scrollTop;
            clampPanelIntoWorkspace(record.el);
          }
          record.choiceId = state.selectedChoiceId;
        }
        state.selectedNodeId = selectedNodeId;
        state.selectedChoiceId = selectedChoiceId;
        const selected = inspectors.get(selectedNodeId);
        if (selected) { useInspector(selected); bringPanelToFront(selected.el); }
        else if (inspectors.size && workspaceEl.dataset.layout === 'free') {
          const fallback = inspectors.values().next().value;
          useInspector(fallback);
          bringPanelToFront(fallback.el);
        }
        else {
          if (activeInspector) for (const [id, el] of activeInspector.controls) el.id = id + '--' + activeInspector.nodeId;
          activeInspector = null;
        }
      }

      function renderInspectorContent() {
        const node = state.nodes.find(n => n.id === state.selectedNodeId);
        if (!node) {
          inspectorPanelEl.classList.add('hidden');
          inspectorPanelEl.classList.remove('flex');
          return;
        }

        if (!node.choices.some(c => c.id === state.selectedChoiceId)) {
          state.selectedChoiceId = node.choices[0]?.id || null;
        }

        const wasHidden = inspectorPanelEl.classList.contains('hidden');
        inspectorPanelEl.classList.remove('hidden');
        inspectorPanelEl.classList.add('flex');
        if (wasHidden) {
          clampPanelIntoWorkspace(inspectorPanelEl);
          bringPanelToFront(inspectorPanelEl);
        }

        inspectorPanelEl.setAttribute('aria-label', `${node.title || '未命名片段'}详情`);

        editorElement('inspector-status-dot').className = `w-2.5 h-2.5 rounded-full shrink-0 ${node.isStart ? 'bg-emerald-500' : node.media ? 'bg-blue-500' : 'bg-slate-400'}`;

        const titleInput = editorElement('inspector-title-input');
        if (document.activeElement !== titleInput) titleInput.value = node.title;

        const vidEl = editorElement('inspector-video-el');
        const imgEl = editorElement('inspector-img-el');
        const demoEl = editorElement('inspector-demo-el');
        const emptyEl = editorElement('inspector-media-empty');
        const clearBtn = editorElement('btn-inspector-clear-media');
        const transport = editorElement('stage-transport');
        const urlInput = editorElement('inspector-url-input');
        const filenameEl = editorElement('inspector-media-filename');
        editorElement('btn-inspector-upload-trigger').textContent = node.media ? '更换素材' : '绑定素材';

        vidEl.classList.add('hidden');
        imgEl.classList.add('hidden');
        demoEl.classList.add('hidden');
        demoEl.classList.remove('flex');
        emptyEl.classList.add('hidden');
        emptyEl.classList.remove('flex');
        transport.hidden = true;

        if (node.media) {
          clearBtn.classList.remove('hidden');
          filenameEl.textContent = filenameEl.title = node.media.name;
          if (urlInput.closest('.media-url').hidden) {
            urlInput.value = node.media.kind !== 'demo' && node.media.url && !node.media.url.startsWith('blob:') ? node.media.url : '';
          }

          if (node.media.kind === 'demo') {
            demoEl.style.background = node.media.gradient;
            editorElement('inspector-demo-name').textContent = node.media.name;
            demoEl.classList.remove('hidden');
            demoEl.classList.add('flex');
            attachVideoWithHls(vidEl, null, 'inspectorHls');
          } else if (node.media.kind === 'image') {
            imgEl.src = node.media.url;
            imgEl.classList.remove('hidden');
            attachVideoWithHls(vidEl, null, 'inspectorHls');
          } else {
            vidEl.classList.remove('hidden');
            transport.hidden = false;
            if (vidEl.dataset.loadedUrl !== node.media.url) {
              vidEl.dataset.loadedUrl = node.media.url;
              attachVideoWithHls(vidEl, node.media.url, 'inspectorHls');
            }
          }
        } else {
          emptyEl.classList.remove('hidden');
          emptyEl.classList.add('flex');
          clearBtn.classList.add('hidden');
          filenameEl.textContent = filenameEl.title = '未绑定素材';
          if (urlInput.closest('.media-url').hidden) urlInput.value = '';
          vidEl.dataset.loadedUrl = '';
          attachVideoWithHls(vidEl, null, 'inspectorHls');
        }

        renderStageButtons(
          node,
          editorElement('inspector-stage-overlay'),
          editorElement('inspector-stage-container'),
          editorElement('inspector-guide-x'),
          editorElement('inspector-guide-y'),
          11
        );
        renderChoiceStyleEditor(node);
        activeInspector.interactions?.update(node,state.selectedChoiceId,state.nodes,state.assets);
        activeInspector.timeline.update(node);

        editorElement('choice-count').textContent = node.choices.length;
        inspectorPanelEl.querySelector('.inspector-sections').hidden = !node.choices.length;
        renderBranches(editorElement('inspector-choices-list'), node.choices, state.nodes,
          state.selectedChoiceId, id => {
            state.selectedChoiceId = id;
            state.activeContext = 'stage';
            renderInspector();
          }, tools.locate);
      }

      // ==================== 放大舞台弹窗 ====================
      function renderLargeStage() {
        const node = state.nodes.find(n => n.id === state.selectedNodeId);
        if (!node) return;

        document.getElementById('large-stage-title').textContent = node.title || '未命名片段';
        const vidEl = document.getElementById('large-stage-video');
        const imgEl = document.getElementById('large-stage-img');
        const demoEl = document.getElementById('large-stage-demo');
        const emptyEl = document.getElementById('large-stage-empty');
        const playBtn = document.getElementById('btn-large-stage-play');

        vidEl.classList.add('hidden');
        imgEl.classList.add('hidden');
        demoEl.classList.add('hidden');
        demoEl.classList.remove('flex');
        emptyEl.classList.add('hidden');
        emptyEl.classList.remove('flex');
        playBtn.classList.add('hidden');

        if (node.media && node.media.kind === 'video' && node.media.url) {
          vidEl.classList.remove('hidden');
          playBtn.classList.remove('hidden');
          if (vidEl.dataset.loadedUrl !== node.media.url) {
            vidEl.dataset.loadedUrl = node.media.url;
            attachVideoWithHls(vidEl, node.media.url, 'largeStageHls');
          }
          playBtn.textContent = vidEl.paused ? '▶ 播放视频' : '⏸ 暂停视频';
        } else if (node.media && node.media.kind === 'image' && node.media.url) {
          imgEl.src = node.media.url;
          imgEl.classList.remove('hidden');
        } else if (node.media && node.media.kind === 'demo') {
          demoEl.style.background = node.media.gradient;
          document.getElementById('large-stage-demo-name').textContent = node.media.name;
          demoEl.classList.remove('hidden');
          demoEl.classList.add('flex');
        } else {
          emptyEl.classList.remove('hidden');
          emptyEl.classList.add('flex');
        }

        const styleBar = document.getElementById('large-stage-style-bar');
        styleBar.innerHTML = '';
        BUTTON_PRESETS.forEach(p => {
          const pill = document.createElement('div');
          pill.draggable = true;
          pill.className = `drama-btn btn-style-${p.id} text-[11px] py-1 px-2.5 cursor-grab shrink-0`;
          pill.textContent = p.name;
          pill.addEventListener('dragstart', e => {
            e.dataTransfer.setData('application/x-drama-button-style', p.id);
            e.dataTransfer.effectAllowed = 'copy';
          });
          pill.addEventListener('click', () => applyOrAddPresetStyle(p.id));
          styleBar.appendChild(pill);
        });

        renderStageButtons(
          node,
          document.getElementById('large-stage-overlay'),
          document.getElementById('large-stage-container'),
          document.getElementById('large-guide-x'),
          document.getElementById('large-guide-y'),
          15
        );
      }

      // ==================== 自动树状排版 ====================
      function autoLayoutTree() {
        if (state.nodes.length === 0) return;
        const start = state.nodes.find(n => n.isStart) || state.nodes[0];
        const visited = new Set();
        const levels = [];

        function traverse(nodeId, depth) {
          if (visited.has(nodeId)) return;
          const node = state.nodes.find(n => n.id === nodeId);
          if (!node) return;
          visited.add(nodeId);
          if (!levels[depth]) levels[depth] = [];
          levels[depth].push(node);
          node.choices.forEach(c => {
            if (c.targetNodeId) traverse(c.targetNodeId, depth + 1);
          });
        }

        traverse(start.id, 0);
        state.nodes.forEach(n => {
          if (!visited.has(n.id)) {
            const d = levels.length;
            if (!levels[d]) levels[d] = [];
            levels[d].push(n);
          }
        });

        let curY = 60;
        levels.forEach(row => {
          const gapX = 56;
          const totalW = row.reduce((sum, n) => sum + getNodeW(n), 0) + gapX * (row.length - 1);
          let curX = 500 - totalW / 2;
          let maxH = 0;
          row.forEach(n => {
            n.x = Math.round(curX);
            n.y = Math.round(curY);
            curX += getNodeW(n) + gapX;
            maxH = Math.max(maxH, getNodeH(n));
          });
          curY += maxH + 92;
        });

        pushHistory();
        renderAll();
        fitViewToNodes();
        showToast('已完成自动树状排版', 'success');
      }

      // ==================== 影院试玩播放器 ====================
      function startPlayerFromNode(nodeId) {
        inlinePlayer.stop();
        if (!state.nodes.some(node => node.id === nodeId)) { showToast('未找到可播放片段', 'warn'); return; }
        const request = ++previewStartRequest;
        previewStartNodeId = nodeId;
        playbackRequest += 1;
        clearTimeout(playerState.simTimer);
        clearTimeout(playerState.last3sTimer);
        playerVideo.pause();
        playerVideo.classList.add('hidden'); playerImage.classList.add('hidden'); playerSimStage.classList.add('hidden');
        playerStageOverlay.innerHTML = '';
        playerEndOverlay.classList.add('hidden'); playerEndOverlay.classList.remove('flex');
        previewDialogue.restart();
        previewDecisions.length = 0;
        playerState.historyPath = [];
        visited.clear();
        transitions.clear();
        decisionCounts.length = 0;
        renderPlayerBreadcrumbs();
        playerModal.classList.remove('hidden'); playerModal.classList.add('flex');
        playerCaching = true;
        document.getElementById('btn-player-skip').disabled = true;
        setPlayerLoading('加载中…');
        const prepare = async () => {
          for (let attempt = 0; attempt <= 5; attempt++) {
            if (request !== previewStartRequest) return;
            try { await playerPreloader.warmAll(state.nodes, nodeId); return; }
            catch (error) {
              if (request !== previewStartRequest || error?.name === 'AbortError') throw error;
              if (attempt === 5) throw error;
              await new Promise(resolve => setTimeout(resolve, 500));
            }
          }
        };
        void prepare().then(() => {
          if (request !== previewStartRequest) return;
          playerCaching = false;
          document.getElementById('btn-player-skip').disabled = false;
          void playNodeInModal(nodeId);
        }).catch(error => {
          if (request !== previewStartRequest || error?.name === 'AbortError') return;
          playerCaching = false;
          setPlayerLoading('加载失败', true);
        });
      }

      function closePlayerModal() {
        previewDialogue.clear();
        previewPanorama.reset();
        previewStartRequest += 1;
        playerCaching = false;
        playerPreloader.pause();
        playbackRequest += 1;
        setPlayerLoading('');
        playerVideo.onloadeddata = null;
        playerVideo.oncanplay = null;
        playerVideo.onwaiting = null;
        playerVideo.onplaying = null;
        playerVideo.onerror = null;
        clearTimeout(playerState.simTimer);
        clearTimeout(playerState.last3sTimer);
        playerVideo.pause();
        playerVideo.ontimeupdate = null;
        playerVideo.onended = null;
        attachVideoWithHls(playerVideo, null, 'hlsInstance');
        playerModal.classList.add('hidden');
        playerModal.classList.remove('flex');
      }

      const visited = new Set();
      const transitions = new Set();
      const decisionCounts = [];
      function renderPlayerBreadcrumbs() {
        const current = state.nodes.find(n => n.id === playerState.historyPath.at(-1));
        const branches = state.nodes.reduce((total, n) => total + n.choices.reduce((count, c) =>
          count + Number(Boolean(c.targetNodeId && !c.panoramaPosition)) + Number(Boolean(c.failTarget)), 0), 0);
        document.getElementById('debug-stats').textContent = '已到达 ' + visited.size + '/' + state.nodes.length +
          ' 个片段 · 已走过 ' + transitions.size + '/' + branches + ' 个分支 · 当前 ' + (current?.title || '—');
        document.getElementById('debug-back').disabled = playerState.historyPath.length < 2;
        document.getElementById('debug-edit').disabled = !current;
        document.getElementById('debug-jump').disabled = !current;
        const wrap = document.getElementById('player-breadcrumbs');
        wrap.innerHTML = playerState.historyPath.map((id, i) => {
          const n = state.nodes.find(x => x.id === id);
          return `${i > 0 ? '<span class="text-slate-600">›</span>' : ''}<span class="${i === playerState.historyPath.length - 1 ? 'text-white font-semibold' : 'text-slate-400'}">${escapeHtml(n?.title || '片段')}</span>`;
        }).join(' ');
      }

      function revealPlayerChoicesByTimings(node, allowedTimings, isEndedEvent = false) {
        if (previewDialogue.hold(() => revealPlayerChoicesByTimings(node, allowedTimings, isEndedEvent))) return;
        const validChoices = node.choices.filter(c => standalone(c) && !c.targetNodeId ? !playerState.revealedChoiceIds.has("done:" + c.id) : c.gesture === "delivery" ? !playerState.revealedChoiceIds.has("delivery:" + c.id) : c.gesture === "panorama" ? c.panoramaImage && !playerState.revealedChoiceIds.has("panorama:" + c.id) : c.targetNodeId && state.nodes.some(n => n.id === c.targetNodeId));
        if (validChoices.length === 0) {
          if (isEndedEvent) {
            if (previewDialogue.terminal(() => revealPlayerChoicesByTimings(node, allowedTimings, true))) return;
            if (previewPanorama.deferEnd(() => revealPlayerChoicesByTimings(node, allowedTimings, true))) return;
            previewPanorama.reset();
            showEnding(playerEndOverlay, state.nodes, node, previewDecisions, (id, index) => {
              playerState.historyPath.length = index;
              playNodeInModal(id);
            }, closePlayerModal, () => document.getElementById('btn-player-restart').click());
            playerEndOverlay.classList.remove('hidden');
            playerEndOverlay.classList.add('flex');
          }
          return;
        }

        validChoices.forEach((choice, idx) => {
          ensureChoiceStyle(choice, idx);
          if (!choiceIsDue(choice,allowedTimings,playerVideo.currentTime,isEndedEvent)) return;
          if (playerState.revealedChoiceIds.has(choice.id)) return;
          playerState.revealedChoiceIds.add(choice.id);
          if (!isEndedEvent && pausesOnReveal(choice)) playerVideo.pause();

          const target = state.nodes.find(n => n.id === choice.targetNodeId);
          if (!target && !standalone(choice) && choice.gesture !== "delivery" && choice.gesture !== "panorama") return;

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('aria-label', choice.label || `选项 ${idx + 1}`);
          btn.className = `drama-btn btn-style-${choice.style} animate-btn-pop pointer-events-auto cursor-pointer`;
          btn.style.position = 'absolute';
          btn.style.left = `${choice.x}%`;
          btn.style.top = `${choice.y}%`;
          btn.style.width = `${choice.widthPct}%`;
          btn.style.opacity = String(choice.opacity);
          btn.style.fontSize = `${Math.round(16 * choice.fontScale)}px`;
          btn.innerHTML = buildStyledButtonInnerHtml(choice, idx);
          applyAccentColorOverride(btn, choice);

          const follow = (id, failed = false) => {
            transitions.add(choice.id + (failed ? ':failure' : ':success'));
            playNodeInModal(id);
          };
          const complete = () => {
            if (choice.targetNodeId && !(choice.gesture === 'panorama' && choice.panoramaPosition)) {
              follow(choice.targetNodeId);
              return;
            }
            playerState.revealedChoiceIds.add(choice.gesture + ':' + choice.id);
            btn.remove();
            if (pausesOnReveal(choice) && !isEndedEvent && !playerVideo.ended) playerVideo.play().catch(() => {});
            revealPlayerChoicesByTimings(node, [], isEndedEvent || playerVideo.ended);
          };
          if (choice.gesture === 'delivery') {
            bindDelivery(btn, choice, playerStageOverlay, complete);
          } else if (choice.gesture === 'panorama') {
            bindPanoramaChoice(btn, choice, playerVideo, complete);
          } else {
            if (standalone(choice) && !choice.targetNodeId) {
              btn.onclick = () => finishInteraction(btn, choice, playerState.revealedChoiceIds,
                playerVideo, node, revealPlayerChoicesByTimings, isEndedEvent);
            } else {
              btn.addEventListener('click', () => {
                previewDecisions.push({ id: node.id, title: node.title, label: choice.label || '选项 ' + (idx + 1) });
                follow(target.id);
              });
            }
            bindGesture(btn, choice, playerVideo, id => {
              if (state.nodes.some(n => n.id === id)) follow(id, true);
            });
          }
          previewDialogue.gate(btn,choice.requiresClue);
          playerStageOverlay.appendChild(btn);
          if (choice.gesture === "panorama") startPanoramaWhenReady(btn);
        });
      }

      function setPlayerLoading(message, failed = false) {
        const overlay = document.getElementById('player-load-state');
        overlay.classList.toggle('hidden', !message);
        overlay.classList.toggle('flex', Boolean(message));
        document.getElementById('player-load-spinner').hidden = !message || failed;
        document.getElementById('player-load-message').textContent = message || '';
        const retryButton = document.getElementById('btn-player-load-retry');
        retryButton.classList.toggle('hidden', !failed);
        retryButton.textContent = '重新加载';
      }
      let playbackRequest = 0;
      async function playNodeInModal(nodeId, refresh = false) {
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node) return;

        previewPanorama.reset();
        previewDialogue.mount(node, previewDecisions.length);
        const request = ++playbackRequest;
        clearTimeout(playerState.simTimer);
        clearTimeout(playerState.last3sTimer);
        playerState.revealedChoiceIds.clear();
        if (!refresh) {
          decisionCounts[playerState.historyPath.length] = previewDecisions.length;
          playerState.historyPath.push(node.id);
          visited.add(node.id);
        }
        renderPlayerBreadcrumbs();

        playerVideo.pause();
        playerVideo.ontimeupdate = null;
        playerVideo.onended = null;
        playerVideo.classList.add('hidden');
        playerImage.classList.add('hidden');
        playerSimStage.classList.add('hidden');
        playerSimStage.classList.remove('flex');
        playerStageOverlay.innerHTML = '';
        playerEndOverlay.classList.add('hidden');
        playerEndOverlay.classList.remove('flex');

        playerVideo.onloadeddata = null;
        playerVideo.oncanplay = null;
        playerVideo.onwaiting = null;
        playerVideo.onplaying = null;
        playerVideo.onerror = null;
        // A fresh element isolates queued errors/data events from the prior source.
        const previousVideo = playerVideo;
        attachVideoWithHls(previousVideo, null, 'hlsInstance');
        const nextVideo = previousVideo.cloneNode(false);
        nextVideo.removeAttribute('src');
        previousVideo.replaceWith(nextVideo);
        playerVideo = nextVideo;
        playerImage.onload = null;
        playerImage.onerror = null;
        setPlayerLoading(node.media && node.media.kind !== 'demo' ? '视频加载中…' : '');
        let cachedSource = null;
        if (node.media && node.media.kind !== 'demo') {
          try { cachedSource = await playerPreloader.get(node.media, refresh); }
          catch (_) {
            if (request === playbackRequest) setPlayerLoading('视频缓存不可用，请重新缓存', true);
            return;
          }
        }
        if (request !== playbackRequest) return;
        const loaded = () => { if (request === playbackRequest) setPlayerLoading(''); };
        const failed = () => { if (request === playbackRequest) setPlayerLoading('视频加载失败，请重新加载或跳过到选项', true); };
        revealPlayerChoicesByTimings(node, ['always'], false);

        if (node.media && node.media.kind === 'video' && cachedSource) {
          playerVideo.classList.remove('hidden');
          playerVideo.onloadeddata = loaded;
          playerVideo.oncanplay = loaded;
          playerVideo.onplaying = loaded;
          playerVideo.onwaiting = () => { if (request === playbackRequest) setPlayerLoading('视频缓冲中…'); };
          playerVideo.onerror = failed;
          attachVideoWithHls(playerVideo, cachedSource, 'hlsInstance');
          previewPanorama.bind(playerVideo);
          if (!hasPendingInteraction(node,playerState.revealedChoiceIds)) playerVideo.play().catch(() => {});

          playerVideo.ontimeupdate = () => {
            revealPlayerChoicesByTimings(node,['at'],false);
            if (playerVideo.duration && !isNaN(playerVideo.duration)) {
              if (playerVideo.duration - playerVideo.currentTime <= 3) {
                revealPlayerChoicesByTimings(node, ['last3s'], false);
              }
            }
          };
          playerVideo.onended = () => revealPlayerChoicesByTimings(node, ['always', 'last3s', 'ended'], true);
        } else if (node.media && node.media.kind === 'image' && cachedSource) {
          playerImage.onload = loaded;
          playerImage.onerror = failed;
          playerImage.src = cachedSource;
          previewPanorama.bind(playerImage);
          playerImage.classList.remove('hidden');
          playerState.last3sTimer = setTimeout(() => revealPlayerChoicesByTimings(node, ['last3s'], false), 1000);
          playerState.simTimer = setTimeout(() => revealPlayerChoicesByTimings(node, ['always', 'last3s', 'ended'], true), 2000);
        } else {
          setPlayerLoading('');
          const isDemo = node.media && node.media.kind === 'demo';
          playerSimStage.style.background = isDemo ? node.media.gradient : 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)';
          document.getElementById('player-sim-badge').textContent = isDemo ? `🎬 ${node.media.name}` : '待填视频素材（模拟播放）';
          document.getElementById('player-sim-title').textContent = node.title || '未命名片段';
          document.getElementById('player-sim-subtitle').textContent = isDemo ? node.media.desc : '当前片段未绑定视频，2 秒后自动弹出选项。';
          playerSimStage.classList.remove('hidden');
          playerSimStage.classList.add('flex');

          playerSimBar.classList.remove('animate-sim-bar');
          void playerSimBar.offsetWidth;
          playerSimBar.classList.add('animate-sim-bar');

          playerState.last3sTimer = setTimeout(() => revealPlayerChoicesByTimings(node, ['last3s'], false), 1000);
          playerState.simTimer = setTimeout(() => revealPlayerChoicesByTimings(node, ['always', 'last3s', 'ended'], true), 2000);
        }
      }

      // ==================== 画布交互与全局指针事件 ====================
      canvasViewportEl.addEventListener('pointerdown', e => {
        if (e.target !== canvasViewportEl && e.target !== canvasWorldEl) return;
        if (e.button !== 0) return;
        if (interact.mode === 'connect-port' && interact.clickConnect) {
          updateTempConnectionPreview(e.clientX, e.clientY);
          finishConnectionDrag(e.clientX, e.clientY);
          return;
        }
        hideContextMenu();
        if (state.selectedEdge) {
          state.selectedEdge = null;
          renderArrows();
        }
        state.activeContext = 'canvas';
        if (e.shiftKey) {
          interact.mode = 'marquee';
          interact.startX = e.clientX;
          interact.startY = e.clientY;
          return;
        }
        if (selection.size > 1) {
          selection.clear();
          renderNodes();
        }
        interact.mode = 'pan';
        interact.startX = e.clientX;
        interact.startY = e.clientY;
        interact.origVx = state.viewport.x;
        interact.origVy = state.viewport.y;
        document.body.classList.add('is-interacting');
      });

      function createNodeAt(worldPos) {
          const newNode = {
            id: uid('n'),
            title: `新片段 ${state.nodes.length + 1}`,
            x: Math.round(worldPos.x - DEFAULT_NODE_W / 2),
            y: Math.round(worldPos.y - DEFAULT_NODE_H / 2),
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: state.nodes.length === 0,
            media: null,
            choices: [],
          };
          state.nodes.push(newNode);
          state.selectedNodeId = newNode.id;
          state.selectedChoiceId = null;
          state.selectedEdge = null;
          state.activeContext = 'canvas';
          pushHistory();
          renderAll();
          showToast(`已创建「${newNode.title}」`, 'success');
      }

      canvasViewportEl.addEventListener('contextmenu', e => {
        if (e.target !== canvasViewportEl && e.target !== canvasWorldEl) return;
        e.preventDefault();
        const worldPos = screenToWorld(e.clientX, e.clientY);
        const hasNodeClipboard = Boolean(state.clipboard && state.clipboard.type === 'node');

        showContextMenu(e.clientX, e.clientY, [
          {
            label: '➕ 新建片段',
            action: () => createNodeAt(worldPos),
          },
          {
            label: '📋 在此粘贴片段',
            shortcut: 'Ctrl+V',
            disabled: !hasNodeClipboard,
            action: () => pasteNodeFromClipboard(worldPos),
          },
          { divider: true },
          { label: '🧭 重置视图', action: fitViewToNodes },
        ]);
      });

      canvasViewportEl.addEventListener('wheel', e => {
        e.preventDefault();
        hideContextMenu();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        const nextScale = clamp(state.viewport.scale * factor, 0.25, 2.0);
        const rect = canvasViewportEl.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        state.viewport.x = mx - ((mx - state.viewport.x) / state.viewport.scale) * nextScale;
        state.viewport.y = my - ((my - state.viewport.y) / state.viewport.scale) * nextScale;
        state.viewport.scale = nextScale;
        applyViewportTransform();
      }, { passive: false });

      canvasViewportEl.addEventListener('dragover', e => e.preventDefault());
      canvasViewportEl.addEventListener('drop', e => {
        e.preventDefault();
        const style = e.dataTransfer.getData('application/x-drama-button-style');
        if (style && BUTTON_PRESETS.some(p => p.id === style)) {
          const parent = state.nodes.find(n => n.id === state.selectedNodeId) || state.nodes[0];
          if (!parent) { showToast('请先创建一个片段', 'warn'); return; }
          const pos = screenToWorld(e.clientX, e.clientY);
          state.selectedNodeId = parent.id;
          addChoiceAndChildNode(parent.id, { style, nodeX: pos.x - DEFAULT_NODE_W / 2, nodeY: pos.y - DEFAULT_NODE_H / 2 }); return;
        }
        const asset = resolveAssetFromDropEvent(e);
        if (!asset) return;
        const worldPos = screenToWorld(e.clientX, e.clientY);
        const nodeX = worldPos.x - DEFAULT_NODE_W / 2;
        const nodeY = worldPos.y - DEFAULT_NODE_H / 2;

        if (state.selectedNodeId) {
          addChoiceAndChildNode(state.selectedNodeId, {
            title: asset.name.replace(/\.[^/.]+$/, ''),
            media: { ...asset },
            nodeX,
            nodeY,
          });
        } else {
          const newNode = {
            id: uid('n'),
            title: asset.name.replace(/\.[^/.]+$/, ''),
            x: Math.round(nodeX),
            y: Math.round(nodeY),
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: state.nodes.length === 0,
            media: { ...asset },
            choices: [],
          };
          state.nodes.push(newNode);
          state.selectedNodeId = newNode.id;
          pushHistory();
          renderAll();
          showToast(`已在画布创建「${newNode.title}」`, 'success');
        }
      });

      let dragPointer = { x: 0, y: 0 };
      let dragPanFrame = 0;
      let dragPanTime = 0;

      function updateGuide(axis, guide) {
        const line = document.getElementById('snap-' + axis);
        line.hidden = guide == null;
        if (!line.hidden) line.style[axis === 'x' ? 'left' : 'top'] =
          Math.round(state.viewport[axis] + guide * state.viewport.scale) + 'px';
      }

      function moveDraggedNode() {
        const node = state.nodes.find(n => n.id === interact.nodeId);
        if (!node) return;
        const dx = (dragPointer.x - interact.startX) / state.viewport.scale;
        const dy = (dragPointer.y - interact.startY) / state.viewport.scale;
        if (Math.hypot(dx, dy) > 2) interact.moved = true;
        if (!interact.moved) return;
        const tolerance = dragPointer.altKey ? 0 : 5 / state.viewport.scale;
        const sx = snapAxis(interact.origNx + dx, getNodeW(node), interact.snapX, tolerance);
        const sy = snapAxis(interact.origNy + dy, getNodeH(node), interact.snapY, tolerance);
        updateGuide('x', sx.guide);
        updateGuide('y', sy.guide);
        const x = sx.position, y = sy.position;
        if (selection.size > 1 && selection.has(node.id)) {
          const cards = new Map(Array.from(nodesLayerEl.children, el => [el.dataset.nodeId, el]));
          for (const other of state.nodes) {
            if (other === node || !selection.has(other.id)) continue;
            other.x += x - node.x;
            other.y += y - node.y;
            const card = cards.get(other.id);
            card.style.left = other.x + 'px';
            card.style.top = other.y + 'px';
          }
        }
        node.x = x;
        node.y = y;
        tools.refresh();
        const el = nodesLayerEl.querySelector(`[data-node-id="${node.id}"]`);
        if (el) { el.style.left = `${node.x}px`; el.style.top = `${node.y}px`; }
        renderArrows();
      }

      // Keep moving the infinite canvas while a node is held against any edge.
      function panWhileDragging(time) {
        if (interact.mode !== 'drag-node') return;
        const rect = canvasViewportEl.getBoundingClientRect();
        const step = Math.min(dragPanTime ? time - dragPanTime : 16, 32) / 16;
        dragPanTime = time;
        const edgeSpeed = (position, min, max) => {
          if (position < min + 60) return Math.min(16, (min + 60 - position) / 4);
          if (position > max - 60) return -Math.min(16, (position - max + 60) / 4);
          return 0;
        };
        const dx = edgeSpeed(dragPointer.x, rect.left, rect.right) * step;
        const dy = edgeSpeed(dragPointer.y, rect.top, rect.bottom) * step;
        if (dx || dy) {
          state.viewport.x += dx;
          state.viewport.y += dy;
          interact.origNx -= dx / state.viewport.scale;
          interact.origNy -= dy / state.viewport.scale;
          interact.moved = true;
          applyViewportTransform();
          moveDraggedNode();
        }
        dragPanFrame = requestAnimationFrame(panWhileDragging);
      }

      window.addEventListener('pointermove', e => {
        if (!interact.mode) return;

        if (interact.mode === 'connect-port' || interact.mode === 'rewire-edge') {
          if (Math.hypot(e.clientX - interact.startX, e.clientY - interact.startY) > 6) {
            interact.moved = true;
          }
          updateTempConnectionPreview(e.clientX, e.clientY);
        } else if (interact.mode === 'marquee') {
          const box = document.getElementById('selection-rect');
          box.hidden = false;
          Object.assign(box.style, {
            left: Math.min(interact.startX,e.clientX) + 'px', top: Math.min(interact.startY,e.clientY) + 'px',
            width: Math.abs(interact.startX-e.clientX) + 'px', height: Math.abs(interact.startY-e.clientY) + 'px',
          });
        } else if (interact.mode === 'pan') {
          state.viewport.x = interact.origVx + (e.clientX - interact.startX);
          state.viewport.y = interact.origVy + (e.clientY - interact.startY);
          applyViewportTransform();
        } else if (interact.mode === 'drag-node') {
          dragPointer = { x: e.clientX, y: e.clientY, altKey: e.altKey };
          moveDraggedNode();
        } else if (interact.mode === 'resize-node') {
          const node = state.nodes.find(n => n.id === interact.nodeId);
          if (!node) return;
          const dx = (e.clientX - interact.startX) / state.viewport.scale;
          const dy = (e.clientY - interact.startY) / state.viewport.scale;
          if (Math.hypot(dx, dy) > 2) interact.moved = true;
          node.width = Math.round(clamp(interact.origNw + dx, MIN_NODE_W, 420));
          node.height = Math.round(clamp(interact.origNh + dy, MIN_NODE_H, 320));
          const nodeEl = nodesLayerEl.querySelector(`[data-node-id="${node.id}"]`);
          if (nodeEl) {
            nodeEl.style.width = `${node.width}px`;
            nodeEl.style.height = `${node.height}px`;
          }
          renderArrows();
        } else if (interact.mode === 'move-panel') {
          const wsW = workspaceEl.clientWidth;
          const wsH = workspaceEl.clientHeight;
          const w = interact.panelEl.offsetWidth;
          const left = clamp(interact.origLeft + (e.clientX - interact.startX), 4, Math.max(4, wsW - w - 4));
          const top = clamp(interact.origTop + (e.clientY - interact.startY), 4, Math.max(4, wsH - (interact.panelHeaderHeight || 40) - 4));
          interact.panelEl.style.left = `${Math.round(left)}px`;
          interact.panelEl.style.top = `${Math.round(top)}px`;
        } else if (interact.mode === 'resize-panel') {
          const dir = interact.resizeDir;
          const dx = e.clientX - interact.startX;
          const dy = e.clientY - interact.startY;
          const wsW = workspaceEl.clientWidth;
          const wsH = workspaceEl.clientHeight;
          let newLeft = interact.origLeft;
          let newTop = interact.origTop;
          let newW = interact.origWidth;
          let newH = interact.origHeight;

          if (dir.includes('e')) newW = clamp(interact.origWidth + dx, PANEL_MIN_W, wsW - interact.origLeft - 8);
          if (dir.includes('s')) newH = clamp(interact.origHeight + dy, PANEL_MIN_H, wsH - interact.origTop - 8);
          if (dir.includes('w')) {
            const maxLeft = interact.origLeft + interact.origWidth - PANEL_MIN_W;
            newLeft = clamp(interact.origLeft + dx, 8, maxLeft);
            newW = interact.origWidth + (interact.origLeft - newLeft);
          }
          if (dir.includes('n')) {
            const maxTop = interact.origTop + interact.origHeight - PANEL_MIN_H;
            newTop = clamp(interact.origTop + dy, 8, maxTop);
            newH = interact.origHeight + (interact.origTop - newTop);
          }
          interact.panelEl.style.left = `${Math.round(newLeft)}px`;
          interact.panelEl.style.top = `${Math.round(newTop)}px`;
          interact.panelEl.style.width = `${Math.round(newW)}px`;
          interact.panelEl.style.height = `${Math.round(newH)}px`;
        } else if (interact.mode === 'drag-stage-btn') {
          const node = state.nodes.find(n => n.id === interact.nodeId);
          const choice = node?.choices.find(c => c.id === interact.choiceId);
          if (!node || !choice || !interact.stageContainerEl) return;

          const rect = interact.stageContainerEl.getBoundingClientRect();
          const dxPct = ((e.clientX - interact.startX) / rect.width) * 100;
          const dyPct = ((e.clientY - interact.startY) / rect.height) * 100;
          if (!interact.moved && Math.hypot(e.clientX - interact.startX, e.clientY - interact.startY) < 3) return;
          interact.moved = true;

          let nextX = clamp(interact.origCx + dxPct, 6, 94);
          let nextY = clamp(interact.origCy + dyPct, 8, 92);

          const SNAP = 1.8;
          let snapX = null;
          let snapY = null;
          const xTargets = [50, ...node.choices.filter(c => c.id !== choice.id).map(c => c.x)];
          const yTargets = [50, ...node.choices.filter(c => c.id !== choice.id).map(c => c.y)];

          for (const tx of xTargets) {
            if (Math.abs(nextX - tx) <= SNAP) { nextX = tx; snapX = tx; break; }
          }
          for (const ty of yTargets) {
            if (Math.abs(nextY - ty) <= SNAP) { nextY = ty; snapY = ty; break; }
          }

          if (interact.guideXEl) {
            if (snapX !== null) {
              interact.guideXEl.style.left = `${snapX}%`;
              interact.guideXEl.classList.remove('hidden');
            } else {
              interact.guideXEl.classList.add('hidden');
            }
          }
          if (interact.guideYEl) {
            if (snapY !== null) {
              interact.guideYEl.style.top = `${snapY}%`;
              interact.guideYEl.classList.remove('hidden');
            } else {
              interact.guideYEl.classList.add('hidden');
            }
          }

          choice.x = Math.round(nextX * 10) / 10;
          choice.y = Math.round(nextY * 10) / 10;

          document.querySelectorAll(`.stage-btn-wrapper[data-choice-id="${choice.id}"]`).forEach(el => {
            el.style.left = `${choice.x}%`;
            el.style.top = `${choice.y}%`;
            const coords = el.querySelector('.gesture-coordinates');
            if (coords) coords.textContent = coordinateLabel(choice);
          });
          editorElement('cse-coords-badge').textContent = `X:${Math.round(choice.x)}% Y:${Math.round(choice.y)}% 宽:${Math.round(choice.widthPct)}%`;
        } else if (interact.mode === 'resize-stage-btn') {
          const node = state.nodes.find(n => n.id === interact.nodeId);
          const choice = node?.choices.find(c => c.id === interact.choiceId);
          if (!node || !choice || !interact.stageContainerEl) return;

          const rect = interact.stageContainerEl.getBoundingClientRect();
          const dxPct = ((e.clientX - interact.startX) / rect.width) * 100 * 2;
          if (Math.abs(dxPct) > 0.3 || Math.abs(e.clientY - interact.startY) > 2) interact.moved = true;

          const angle = choice.rotation * Math.PI / 180;
          const dx = e.clientX - interact.startX, dy = e.clientY - interact.startY;
          choice.widthPct = clamp(interact.origCw + (dx * Math.cos(angle) + dy * Math.sin(angle)) / rect.width * 200, 1, 100);
          choice.heightPct = clamp(interact.origCh + (-dx * Math.sin(angle) + dy * Math.cos(angle)) / rect.height * 200, 1, 100);
          document.querySelectorAll(`.stage-btn-wrapper[data-choice-id="${choice.id}"]`).forEach(el => {
            el.style.width = `${choice.widthPct}%`;
            el.style.height = `${choice.heightPct}%`;
            el.firstElementChild.style.height = '100%';
            el.firstElementChild.style.minHeight = '0';
            el.firstElementChild.style.padding = '0';
          });
          editorElement('cse-coords-badge').textContent = `X:${Math.round(choice.x)}% Y:${Math.round(choice.y)}% 宽:${Math.round(choice.widthPct)}%`;
        }
      });

      window.addEventListener('pointerup', e => {
        updateGuide('x');
        updateGuide('y');
        cancelAnimationFrame(dragPanFrame);
        if ((interact.mode === 'connect-port' || interact.mode === 'rewire-edge') && !interact.clickConnect) {
          finishConnectionDrag(e.clientX, e.clientY);
          return;
        }
        if (interact.mode === 'connect-port' && interact.clickConnect) {
          return;
        }
        if (interact.mode === 'marquee') {
          document.getElementById('selection-rect').hidden = true;
          const a = screenToWorld(interact.startX,interact.startY);
          const b = screenToWorld(e.clientX,e.clientY);
          selectGroup(state.nodes.filter(n => n.x <= Math.max(a.x,b.x) && n.y <= Math.max(a.y,b.y) &&
            n.x+getNodeW(n) >= Math.min(a.x,b.x) && n.y+getNodeH(n) >= Math.min(a.y,b.y)));
        }
        const clickedNode = interact.mode === 'drag-stage-btn'
          ? state.nodes.find(node => node.id === interact.nodeId) : null;
        const openDetails = clickedNode && shouldOpenInteraction(interact, clickedNode, inspectors.get(clickedNode.id));
        if (['drag-node', 'resize-node', 'drag-stage-btn', 'resize-stage-btn'].includes(interact.mode) && interact.moved) {
          pushHistory();
        }
        if (interact.panelEl) interact.panelEl.classList.remove('is-interacting-panel');
        if (interact.guideXEl) interact.guideXEl.classList.add('hidden');
        if (interact.guideYEl) interact.guideYEl.classList.add('hidden');
        interact.mode = null;
        interact.panelEl = null;
        interact.nodeId = null;
        interact.choiceId = null;
        interact.stageContainerEl = null;
        interact.guideXEl = null;
        interact.guideYEl = null;
        interact.moved = false;
        document.body.classList.remove('is-interacting');
        if (openDetails) openInteractions(clickedNode);
      });

      function cancelNodeDrag() {
        updateGuide('x');
        updateGuide('y');
        if (interact.mode === 'marquee') {
          document.getElementById('selection-rect').hidden = true;
          interact.mode = null;
          return;
        }
        if (!['drag-node','drag-stage-btn','resize-stage-btn'].includes(interact.mode)) return;
        interact.guideXEl?.classList.add('hidden');
        interact.guideYEl?.classList.add('hidden');
        cancelAnimationFrame(dragPanFrame);
        if (interact.moved) pushHistory();
        interact.mode = null;
        interact.nodeId = null;
        document.body.classList.remove('is-interacting');
      }
      window.addEventListener('pointercancel', cancelNodeDrag);
      window.addEventListener('blur', cancelNodeDrag);

      window.addEventListener('pointerdown', e => {
        if (!e.target.closest('#context-menu')) hideContextMenu();
      });

      // ==================== 全局快捷键 ====================
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          hideContextMenu();
          if (interact.mode === 'connect-port' || interact.mode === 'rewire-edge') {
            cancelActiveConnection();
          }
          return;
        }

        if (isEditableTarget(document.activeElement) || document.querySelector('dialog[open]')) return;
        if (!playerModal.classList.contains('hidden')) return;
        if (!exportModal.classList.contains('hidden')) return;

        const isMod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();

        if (isMod && key === 'a' && document.getElementById('stage-modal').classList.contains('hidden')) {
          e.preventDefault();
          selectGroup(state.nodes);
          return;
        }
        if (isMod && key === 'z' && !e.shiftKey) {
          e.preventDefault();
          applyHistoryIndex(state.historyIndex - 1);
          return;
        }
        if ((isMod && key === 'y') || (isMod && e.shiftKey && key === 'z')) {
          e.preventDefault();
          applyHistoryIndex(state.historyIndex + 1);
          return;
        }
        if (isMod && key === 'c') {
          e.preventDefault();
          if (state.activeContext === 'stage' && state.selectedNodeId && state.selectedChoiceId) {
            copyStageButton(state.selectedNodeId, state.selectedChoiceId);
          } else if (state.selectedNodeId) {
            copySelectedNode(state.selectedNodeId);
          }
          return;
        }
        if (isMod && key === 'v') {
          const bin = document.getElementById('tab-panel-media');
          if (document.activeElement === document.body && bin.matches(':hover')) {
            bin.focus({ preventScroll: true });
            return;
          }
          e.preventDefault();
          if (!state.clipboard) {
            showToast('剪贴板为空，请先按 Ctrl+C 复制', 'warn');
            return;
          }
          if (state.clipboard.type === 'button') {
            pasteStageButton(state.selectedNodeId);
          } else if (state.clipboard.type === 'node') {
            pasteNodeFromClipboard(null);
          }
          return;
        }
        if (isMod && key === 'd') {
          e.preventDefault();
          if (state.activeContext === 'stage' && state.selectedNodeId && state.selectedChoiceId) {
            copyStageButton(state.selectedNodeId, state.selectedChoiceId);
            pasteStageButton(state.selectedNodeId);
          } else if (state.selectedNodeId) {
            duplicateNode(state.selectedNodeId);
          }
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          handleSmartDelete();
        }
      });

      let sharedInspectorControlsBound = false;
      function openInteractions(node) {
        closedInspectors.delete(node.id);
        if (state.selectedNodeId !== node.id) {
          selection.clear();
          state.selectedNodeId = node.id;
          state.selectedChoiceId = node.choices[0]?.id || null;
          state.selectedEdge = null;
          renderNodes();
          renderArrows();
        }
        renderInspector();
        const record = inspectors.get(node.id);
        if (workspaceEl.dataset.layout === 'focus') tools.changeMode('dock');
        workspaceEl.dataset.drawer = 'detail';
        activateInspector(record);
        const toggle = record.controls.get('edit-interactions');
        if (record.interactions) {
          record.interactions.close();
          record.interactions = null;
          toggle.setAttribute('aria-expanded', 'false');
          return;
        }
        if (record.ui.minimized) record.controls.get('btn-inspector-collapse').click();
        const select = id => {
          state.selectedChoiceId = record.choiceId = id;
          renderAll();
        };
        record.interactions = editInteractions(record.el,
          select, (gesture,label) => {
            const current = state.nodes.find(n => n.id === record.nodeId);
            const choice = ensureChoiceStyle({id:uid('ch'),gesture,label:gesture === 'panorama' ? '环顾四周' : gesture === 'delivery' ? '道具' : label,x:gesture === 'delivery' ? 20 : 50,y:gesture === 'delivery' ? 75 : 50,widthPct:18,targetNodeId:null},current.choices.length);
            current.choices.push(choice);
            pushHistory();
            select(choice.id);
          }, (id,key,value) => {
            const choice = state.nodes.find(n => n.id === record.nodeId)?.choices.find(c => c.id === id);
            if (choice) { choice[key] = value; pushHistory(); renderAll(); }
          }, (host, close) => editDialogue(host, state.nodes.find(n => n.id === record.nodeId), pushHistory, close));
        toggle.setAttribute('aria-expanded', 'true');
        record.interactions.update(node,state.selectedChoiceId,state.nodes,state.assets);
      }

      function bindInspectorControls() {
        const previewNodeId = activeInspector.nodeId;
        const panel = inspectorPanelEl;
        bindLinkInput(panel);
        for (const tab of panel.querySelectorAll('.inspector-sections button')) {
          tab.onclick = () => {
            panel.dataset.section = tab.dataset.section;
            for (const btn of tab.parentElement.children) btn.ariaPressed = String(btn === tab);
          };
        }
        editorElement('btn-inspector-preview').onclick = () => startPlayerFromNode(previewNodeId);
        editorElement('edit-interactions').onclick = () => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          if (node) openInteractions(node);
        };
        setupFloatingPanel(inspectorPanelEl, editorElement('inspector-panel-header'));
        editorElement('btn-inspector-reset-dock').addEventListener('click', resetInspectorPanelDock);
        editorElement('btn-inspector-collapse').addEventListener('click', () => {
          if (activeInspector.interactions) editorElement('edit-interactions').click();
          const body = editorElement('inspector-panel-body');
          panelStates.inspector.minimized = !panelStates.inspector.minimized;
          if (panelStates.inspector.minimized) {
            panelStates.inspector.savedHeight = inspectorPanelEl.offsetHeight;
            body.classList.add('hidden');
            inspectorPanelEl.style.height = '40px';
            editorElement('btn-inspector-collapse').textContent = '展开';
          } else {
            body.classList.remove('hidden');
            inspectorPanelEl.style.height = `${Math.max(PANEL_MIN_H, panelStates.inspector.savedHeight)}px`;
            editorElement('btn-inspector-collapse').textContent = '收起';
          }
        });

        editorElement('btn-inspector-close').addEventListener('click', () => {
          const record = activeInspector;
          delete workspaceEl.dataset.drawer;
          closedInspectors.add(record.nodeId);
          disposeInspector(record);
          inspectors.delete(record.nodeId);
          activeInspector = null;
          renderAll();
        });
        // 右侧检查器
        editorElement('inspector-title-input').addEventListener('input', e => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          if (!node) return;
          node.title = e.target.value;
          inspectorPanelEl.setAttribute('aria-label', `${node.title || '未命名片段'}详情`);

          renderNodes();
        });
        editorElement('inspector-title-input').addEventListener('change', pushHistory);
        for (const id of ['inspector-title-input', 'cse-label-input']) {
          editorElement(id).addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              e.target.blur();
            }
          });
        }

        const inspectorFileInput = editorElement('inspector-file-input');
        editorElement('btn-inspector-upload-trigger').addEventListener('click', () => inspectorFileInput.click());
        editorElement('btn-empty-upload').addEventListener('click', () => inspectorFileInput.click());
        inspectorFileInput.addEventListener('change', e => {
          const file = e.target.files?.[0];
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          if (file && node) {
            const asset = createAssetFromFile(file);
            if (!asset) return;
            node.media = { ...asset };
            pushHistory();
            renderAll();
          }
          inspectorFileInput.value = '';
        });

        editorElement('btn-inspector-clear-media').addEventListener('click', () => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          if (!node) return;
          node.media = null;
          pushHistory();
          renderAll();
        });

        editorElement('btn-inspector-apply-url').addEventListener('click', () => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const url = editorElement('inspector-url-input').value.trim();
          if (!node || !url) return;
          const name = url.split('/').pop().split('?')[0] || '远程视频';
          node.media = { id: uid('url'), name, kind: 'video', url };
          pushHistory();
          renderAll();
          showToast('已应用视频链接', 'success');
        });

        editorElement('btn-add-choice').addEventListener('click', () => {
          if (state.selectedNodeId) addChoiceAndChildNode(state.selectedNodeId);
        });

        function bindStageDropTarget(stageEl, dropHintEl) {
          stageEl.addEventListener('dragover', e => {
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer.types.includes('application/x-drama-button-style')) {
              dropHintEl.classList.remove('hidden');
              dropHintEl.classList.add('flex');
            }
          });
          stageEl.addEventListener('dragleave', e => {
            if (!stageEl.contains(e.relatedTarget)) {
              dropHintEl.classList.add('hidden');
              dropHintEl.classList.remove('flex');
            }
          });
          stageEl.addEventListener('drop', e => {
            e.preventDefault();
            e.stopPropagation();
            dropHintEl.classList.add('hidden');
            dropHintEl.classList.remove('flex');
            const node = state.nodes.find(n => n.id === state.selectedNodeId);
            if (!node) return;

            const styleId = e.dataTransfer.getData('application/x-drama-button-style');
            if (styleId) {
              const rect = stageEl.getBoundingClientRect();
              const dropX = ((e.clientX - rect.left) / rect.width) * 100;
              const dropY = ((e.clientY - rect.top) / rect.height) * 100;
              addChoiceAndChildNode(node.id, { style: styleId, x: dropX, y: dropY });
              return;
            }
            handleDropOntoNode(node, e);
          });
        }

        bindStageDropTarget(editorElement('inspector-stage-container'), editorElement('inspector-stage-drop-hint'));
        if (!sharedInspectorControlsBound) bindStageDropTarget(document.getElementById('large-stage-container'), document.getElementById('large-stage-drop-hint'));

        const stageVideo = editorElement('inspector-video-el');
        bindStageDeliveries(stageVideo, editorElement('inspector-stage-overlay'),
          () => state.nodes.find(node => node.id === previewNodeId)?.choices ?? [],
          startPlayerFromNode);
        bindStageTransport(editorElement('stage-transport'),stageVideo,() => {
          void withStoredMedia(() => stageVideo.play().catch(() => {}));
        });

        inspectorPanelEl.querySelectorAll('.btn-quick-layout').forEach(btn => {
          btn.addEventListener('click', () => applyQuickButtonLayout(btn.dataset.quickLayout));
        });

        editorElement('btn-open-large-stage').addEventListener('click', () => {
          if (!state.selectedNodeId) return;
          const modal = document.getElementById('stage-modal');
          modal.classList.remove('hidden');
          modal.classList.add('flex');
          renderLargeStage();
        });

        for (const key of ['widthPct', 'heightPct', 'rotation', 'radius', 'backgroundColor', 'textColor']) {
          const control = editorElement(`cse-custom-${key}`);
          control.addEventListener('input', () => {
            const node = state.nodes.find(n => n.id === state.selectedNodeId);
            const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
            if (!choice) return;
            choice[key] = key.endsWith('Color') ? control.value : Number(control.value);
            ensureChoiceStyle(choice);
            choice.widthPct = clamp(choice.widthPct, 1, 100);
            renderStageButtons(node, editorElement('inspector-stage-overlay'), editorElement('inspector-stage-container'), editorElement('inspector-guide-x'), editorElement('inspector-guide-y'), 11);
            if (!document.getElementById('stage-modal').classList.contains('hidden')) renderLargeStage();
          });
          control.addEventListener('change', () => pushHistory());
        }
        async function uploadButtonImage(file, field = 'buttonImage') {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!file || !choice) return;
          if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
            showToast('请选择 10MB 以内的 PNG、JPG 或 WebP 图片', 'warn'); return;
          }
          try {
            const image = await createImageBitmap(file);
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
            canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            const aspectRatio = image.height / image.width;
            image.close();
            if (!state.nodes.includes(node) || !node.choices.includes(choice)) return;
            choice[field] = canvas.toDataURL('image/webp', 0.85);
            if (field === 'buttonImage' && !choice.heightPct) choice.heightPct = Math.round(clamp(choice.widthPct * 16 / 9 * aspectRatio, 1, 100) * 100) / 100;
            pushHistory(); renderAll(); showToast(field === 'deliveryImage' ? '已设置交付区域图片' : '已设置按键图片背景', 'success');
          } catch { showToast('图片读取失败，请重新选择', 'warn'); }
        }
        editorElement('delivery-image-upload').onchange = event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void uploadButtonImage(file, 'deliveryImage');
        };
        editorElement('cse-image-upload').addEventListener('change', e => {
          const file = e.target.files?.[0]; e.target.value = '';
          void uploadButtonImage(file);
        });
        const imageDropzone = editorElement('cse-image-dropzone');
        imageDropzone.addEventListener('dragover', e => {
          e.preventDefault(); e.stopPropagation(); imageDropzone.classList.add('is-drag-over');
        });
        imageDropzone.addEventListener('dragleave', e => {
          if (!imageDropzone.contains(e.relatedTarget)) imageDropzone.classList.remove('is-drag-over');
        });
        imageDropzone.addEventListener('drop', e => {
          e.preventDefault(); e.stopPropagation(); imageDropzone.classList.remove('is-drag-over');
          void uploadButtonImage(e.dataTransfer.files?.[0]);
        });
        editorElement('cse-image-clear').addEventListener('click', () => {
          const choice = state.nodes.find(n => n.id === state.selectedNodeId)?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.buttonImage = ''; choice.backgroundColor = ''; choice.textColor = ''; choice.radius = 0;
          pushHistory(); renderAll();
        });
        // 选中按键属性表单
        editorElement('cse-label-input').addEventListener('input', e => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.label = e.target.value;
          const current = editorElement('inspector-choices-list').querySelector('[aria-pressed=true] span');
          if (current) current.parentElement.title = current.textContent = choice.label || '无文字按键';
          const track = panel.querySelectorAll('.event-tracks label')[node.choices.indexOf(choice)];
          if (track) {
            const label = track.querySelector('span');
            label.title = label.textContent = choice.label || '无文字按键';
            track.querySelector('input').setAttribute('aria-label', label.textContent + '触发秒数');
          }
          renderArrows();
          renderStageButtons(node, editorElement('inspector-stage-overlay'), editorElement('inspector-stage-container'), editorElement('inspector-guide-x'), editorElement('inspector-guide-y'), 11);
        });
        // Keep the next click target mounted while the input loses focus.
        editorElement('cse-label-input').addEventListener('change', pushHistory);

        editorElement('cse-target-select').addEventListener('change', e => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.targetNodeId = e.target.value || null;
          pushHistory();
          renderAll();
        });

        const timingVideo = editorElement('inspector-video-el');
        activeInspector.timeline = bindTimeline(panel.querySelector('.event-tracks'), timingVideo, durations, (choice, seconds) => {
          state.selectedChoiceId = choice.id;
          state.activeContext = 'stage';
          if (seconds != null) {
            choice.timing = 'at';
            choice.atSeconds = seconds;
            pushHistory();
          }
          renderInspector();
        });
        const playhead = editorElement('cse-playhead');
        for (const event of ['timeupdate','loadedmetadata','emptied']) {
          timingVideo.addEventListener(event,() => { playhead.textContent = (timingVideo.currentTime || 0).toFixed(1); });
        }
        const timeField = editorElement('cse-at-seconds');
        editorElement('cse-playback').onchange = event => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.pauseOnAppear = event.target.value === 'pause';
          pushHistory();
          renderAll();
        };
        function setTriggerTime(seconds) {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.timing = 'at';
          choice.atSeconds = Math.round(seconds * 10) / 10;
          timeField.value = String(choice.atSeconds);
          pushHistory();
          renderAll();
        }
        editorElement('cse-use-playhead').onclick = () => setTriggerTime(timingVideo.currentTime || 0);
        timeField.onchange = () => {
          if (!Number.isFinite(timeField.valueAsNumber) || !timeField.reportValidity()) return;
          setTriggerTime(timeField.valueAsNumber);
        };
        inspectorPanelEl.querySelectorAll('.cse-timing-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const node = state.nodes.find(n => n.id === state.selectedNodeId);
            const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
            if (!choice) return;
            if (btn.dataset.timing === 'at') {
              setTriggerTime(choice.atSeconds ?? timingVideo.currentTime ?? 0);
              return;
            }
            choice.timing = btn.dataset.timing;
            pushHistory();
            renderAll();
          });
        });

        editorElement('cse-scale-slider').addEventListener('input', e => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.fontScale = parseFloat(e.target.value);
          editorElement('cse-scale-val').textContent = `${Math.round(choice.fontScale * 100)}%`;
          renderStageButtons(node, editorElement('inspector-stage-overlay'), editorElement('inspector-stage-container'), editorElement('inspector-guide-x'), editorElement('inspector-guide-y'), 11);
        });
        editorElement('cse-scale-slider').addEventListener('change', () => pushHistory());

        editorElement('cse-opacity-slider').addEventListener('input', e => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.opacity = parseFloat(e.target.value);
          editorElement('cse-opacity-val').textContent = `${Math.round(choice.opacity * 100)}%`;
          document.querySelectorAll(`.stage-btn-wrapper[data-choice-id="${choice.id}"]`).forEach(el => {
            el.style.opacity = String(choice.opacity);
          });
        });
        editorElement('cse-opacity-slider').addEventListener('change', () => pushHistory());

        editorElement('cse-color-picker').addEventListener('input', e => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.accentColor = e.target.value;
          renderStageButtons(node, editorElement('inspector-stage-overlay'), editorElement('inspector-stage-container'), editorElement('inspector-guide-x'), editorElement('inspector-guide-y'), 11);
        });
        editorElement('cse-color-picker').addEventListener('change', () => pushHistory());

        editorElement('btn-cse-reset-color').addEventListener('click', () => {
          const node = state.nodes.find(n => n.id === state.selectedNodeId);
          const choice = node?.choices.find(c => c.id === state.selectedChoiceId);
          if (!choice) return;
          choice.accentColor = '';
          pushHistory();
          renderAll();
        });

        editorElement('btn-cse-delete').addEventListener('click', () => {
          if (state.selectedNodeId && state.selectedChoiceId) {
            deleteStageButton(state.selectedNodeId, state.selectedChoiceId);
          }
        });

        if (!sharedInspectorControlsBound) {
        bindStageDeliveries(document.getElementById('large-stage-video'), document.getElementById('large-stage-overlay'),
          () => state.nodes.find(node => node.id === state.selectedNodeId)?.choices ?? [],
          startPlayerFromNode);
        document.getElementById('large-stage-video').addEventListener('pause', () => {
          document.getElementById('btn-large-stage-play').textContent = '▶ 播放视频';
        });
        document.getElementById('btn-large-stage-play').addEventListener('click', () => {
          const vid = document.getElementById('large-stage-video');
          if (!vid.paused) { vid.pause(); document.getElementById('btn-large-stage-play').textContent = '▶ 播放视频'; return; }
          void withStoredMedia(() => {
            document.getElementById('large-stage-video').play().catch(() => {});
            document.getElementById('btn-large-stage-play').textContent = '⏸ 暂停视频';
          });
        });

        document.getElementById('btn-large-stage-close').addEventListener('click', () => {
          document.getElementById('large-stage-video').pause();
          document.getElementById('stage-modal').classList.add('hidden');
          document.getElementById('stage-modal').classList.remove('flex');
        });

          document.querySelectorAll('#stage-modal .btn-quick-layout').forEach(btn => {
            btn.addEventListener('click', () => applyQuickButtonLayout(btn.dataset.quickLayout));
          });
        }
        sharedInspectorControlsBound = true;
      }

      // ==================== 绑定所有按钮与控件事件 ====================
      function bindUIEvents() {
        document.addEventListener('dragover', e => {
          if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
        });
        document.addEventListener('drop', e => {
          const files = Array.from(e.dataTransfer?.files || []);
          const jsonFiles = files.filter(file => /\.json$/i.test(file.name) || file.type === 'application/json');
          if (!jsonFiles.length) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (files.length !== 1) { showToast('请一次导入一个互动剧蓝图 JSON', 'warn'); return; }
          void importStoryFile(jsonFiles[0]);
        }, true);
        document.getElementById('blueprint-file-input').addEventListener('change', e => {
          const file = e.target.files?.[0];
          if (file) void importStoryFile(file);
          e.target.value = '';
        });

        document.getElementById('asset-query').oninput = () => renderMediaBin(false);
        document.getElementById('asset-kind').onchange = () => renderMediaBin(false);
        setupFloatingPanel(mediaPanelEl, document.getElementById('media-panel-header'));


        document.getElementById('tab-btn-media').addEventListener('click', () => switchLeftTab('media'));
        document.getElementById('tab-btn-buttons').addEventListener('click', () => switchLeftTab('buttons'));

        document.getElementById('btn-toggle-media-panel').addEventListener('click', () => {
          if (mediaPanelEl.classList.contains('hidden')) {
            workspaceEl.dataset.drawer = 'media';
            mediaPanelEl.classList.remove('hidden');
            mediaPanelEl.classList.add('flex');
            bringPanelToFront(mediaPanelEl);
          } else {
            mediaPanelEl.classList.add('hidden');
            mediaPanelEl.classList.remove('flex');
          }
        });

        document.getElementById('btn-media-reset-dock').addEventListener('click', resetMediaPanelDock);


        document.getElementById('btn-media-collapse').addEventListener('click', () => {
          const body = document.getElementById('media-panel-body');
          panelStates.media.minimized = !panelStates.media.minimized;
          if (panelStates.media.minimized) {
            panelStates.media.savedHeight = mediaPanelEl.offsetHeight;
            body.classList.add('hidden');
            mediaPanelEl.style.height = '40px';
            document.getElementById('btn-media-collapse').textContent = '展开';
          } else {
            body.classList.remove('hidden');
            mediaPanelEl.style.height = `${Math.max(PANEL_MIN_H, panelStates.media.savedHeight)}px`;
            document.getElementById('btn-media-collapse').textContent = '收起';
          }
        });

        const command = (id, label, icon, hint, divider) => {
          const button = document.getElementById(id);
          if (!button || button.hidden) return null;
          return { label: label || button.textContent.trim(), icon, hint, divider, disabled: button.disabled, run: () => button.click() };
        };
        const selected = () => state.nodes.find(n => n.id === state.selectedNodeId);
        function locate(node, choice, point) {
          if (point) {
            state.viewport.x = canvasViewportEl.clientWidth/2 - point[0]*state.viewport.scale;
            state.viewport.y = canvasViewportEl.clientHeight/2 - point[1]*state.viewport.scale;
            applyViewportTransform();
            return;
          }
          selection.clear();
          if (choice && workspaceEl.dataset.layout === 'focus') tools.changeMode('dock');
          closedInspectors.delete(node.id);
          state.selectedNodeId = node.id;
          state.selectedChoiceId = choice?.id || node.choices[0]?.id || null;
          state.selectedEdge = null;
          state.activeContext = 'canvas';
          renderAll();
          const record = inspectors.get(node.id);
          if (record?.ui.minimized) record.controls.get('btn-inspector-collapse').click();
          if (choice && record) {
            workspaceEl.dataset.drawer = 'detail';
            record.el.querySelector('[data-section=branches]').click();
            record.controls.get('cse-label-input').focus();
          }
          locate(null, null, [node.x + getNodeW(node)/2, node.y + getNodeH(node)/2]);
        }
        function resetZoom() {
          const view = state.viewport;
          const x = canvasViewportEl.clientWidth / 2;
          const y = canvasViewportEl.clientHeight / 2;
          view.x = x - (x - view.x) / view.scale;
          view.y = y - (y - view.y) / view.scale;
          view.scale = 1;
          applyViewportTransform();
        }
        tools = bindWorkspace(state, locate, fitViewToNodes, renderAll, selection, n => [getNodeW(n),getNodeH(n)], durations, pushHistory);
        bindZipExport(() => buildStoryExportPayload());
        const zoomCommands = () => [
          command('btn-zoom-in', '放大', 'plus', 'Alt+='),
          command('btn-zoom-out', '缩小', 'minus', 'Alt+-'),
          { label: '实际大小 (100%)', hint: 'Alt+0', icon: 'fit', run: resetZoom },
          command('btn-zoom-fit', '适配全部片段', 'fit', 'Alt+A'),
        ];
        bindStudioMenu(document.querySelector('.studio-menu'), {
          文件: () => [
            document.getElementById('project-manager').hidden ? null : command('project-new', '新建项目…', 'plus'),
            command('project-manager', '打开项目库…', 'folder', 'Alt+J'),
            command('btn-work-library', '打开作品库…', 'folder', 'Alt+K'),
            command('btn-toggle-media-panel', mediaPanelEl.classList.contains('hidden') ? '显示资料库' : '隐藏资料库', 'folder', 'Alt+M'),
            command('bin-file-input', '导入视频或图片…', 'import', 'Alt+I', true),
            command('blueprint-file-input', '导入节点…', 'import', 'Alt+B'),
            command('btn-disk-save', '保存到磁盘', 'folder', 'Ctrl+S'),
            command('btn-save-as', '另存为…', 'copy', 'Ctrl+Shift+S'),
            command('btn-export-share', shares ? '导出与分享…' : '导出…', 'export', 'Alt+X', true),
          ],
          编辑: () => [
            command('btn-undo', '撤销', 'undo', 'Ctrl+Z'),
            command('btn-redo', '恢复', 'redo', 'Ctrl+Y'),
            { label: '新建片段', hint: 'Alt+N', icon: 'plus', divider: true, run: () => {
              const rect = canvasViewportEl.getBoundingClientRect();
              const point = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
              while (state.nodes.some(n => Math.abs(n.x + getNodeW(n)/2 - point.x) < DEFAULT_NODE_W && Math.abs(n.y + getNodeH(n)/2 - point.y) < DEFAULT_NODE_H)) {
                point.y += DEFAULT_NODE_H + 32;
              }
              createNodeAt(point);
              locate(selected());
            } },
            { label: '复制片段', hint: 'Ctrl+C', icon: 'copy', disabled: !selected(), run: () => copySelectedNode() },
            { label: '粘贴片段', hint: 'Ctrl+V', icon: 'paste', disabled: state.clipboard?.type !== 'node', run: () => pasteNodeFromClipboard() },
            { label: '创建片段副本', hint: 'Ctrl+D', icon: 'copy', disabled: !selected(), run: () => duplicateNode() },
          ],
          视图: () => [
            ...Object.entries({ dock: '标准布局', free: '自由布局', focus: '专注画布' }).map(([mode, label]) => ({
              label, role: 'menuitemradio', checked: workspaceEl.dataset.layout === mode,
              icon: 'layout', run: () => tools.changeMode(mode),
            })),
            {
              ...command('toggle-map', '小地图'),
              role: 'menuitemcheckbox', checked: document.getElementById('toggle-map').ariaPressed === 'true',
            },
            ...zoomCommands(),
            command('btn-auto-layout', '自动排版', 'layout', 'Alt+L', true),
          ],
          导航: () => {
            const start = state.nodes.find(n => n.isStart);
            const index = state.nodes.indexOf(selected()) + 1;
            const missing = [...state.nodes.slice(index), ...state.nodes.slice(0, index)].find(n => !n.media || n.media.missingLocalMedia || n.media.uploadState === 'failed');
            return [
              command('find-node', '查找片段', 'search'),
              command('check-story', '剧情检查', 'inspect'),
              { label: '定位故事起点', hint: 'Alt+S', icon: 'flag', disabled: !start, run: () => locate(start) },
              { label: '下一个缺素材片段', hint: 'Alt+U', icon: 'next', disabled: !missing, run: () => locate(missing) },
              ...state.nodes.map((node, i) => ({
                label: node.title || '未命名片段', hint: (i + 1) + ' ↵', number: i + 1, divider: i === 0,
                icon: node.id === state.selectedNodeId ? 'check' : node.isStart ? 'flag' : '',
                run: () => locate(node),
              })),
            ];
          },
          试玩: () => [
            { label: '从头试玩', hint: 'Alt+R', icon: 'play', disabled: !state.nodes.length, run: () => document.getElementById('btn-play-start').click() },
            { label: '从选中片段试玩', hint: 'Alt+T', icon: 'play', disabled: !selected(), run: () => startPlayerFromNode(selected().id) },
          ],
          缩放: zoomCommands,
          菜单: () => [
            ...['文件','编辑','视图','导航'].map(label => ({ label, submenu: label, icon: 'next' })),
            command('drawer-media', '资源', 'folder', null, true),
            command('drawer-detail', '属性', 'panel'),
            command('check-story', '剧情检查', 'inspect'),
            command('btn-auto-layout', '自动排版', 'layout'),
            { label: '缩放', submenu: '缩放', icon: 'next' },
          ],
        });
        // 顶部工具栏
        document.getElementById('btn-auto-layout').addEventListener('click', autoLayoutTree);

        document.getElementById('btn-undo').addEventListener('click', () => applyHistoryIndex(state.historyIndex - 1));
        document.getElementById('btn-redo').addEventListener('click', () => applyHistoryIndex(state.historyIndex + 1));

        // 缩放控制
        document.getElementById('btn-zoom-in').addEventListener('click', () => {
          state.viewport.scale = clamp(state.viewport.scale * 1.15, 0.25, 2.0);
          applyViewportTransform();
        });
        document.getElementById('btn-zoom-out').addEventListener('click', () => {
          state.viewport.scale = clamp(state.viewport.scale / 1.15, 0.25, 2.0);
          applyViewportTransform();
        });
        document.getElementById('btn-zoom-fit').addEventListener('click', fitViewToNodes);

        // 资料库排列方式与视图切换
        document.getElementById('media-sort-select').addEventListener('change', e => {
          state.mediaSort = e.target.value;
          renderMediaBin();
        });
        document.getElementById('btn-media-view-list').addEventListener('click', () => {
          state.mediaView = 'list';
          renderMediaBin();
        });
        document.getElementById('btn-media-view-grid').addEventListener('click', () => {
          state.mediaView = 'grid';
          renderMediaBin();
        });

        // 资料库上传与 URL
        bindLinkInput(mediaPanelEl);
        const binFileInput = document.getElementById('bin-file-input');
        const binDropzone = document.getElementById('bin-dropzone');
        binDropzone.addEventListener('click', () => binFileInput.click());
        binFileInput.addEventListener('change', e => {
          Array.from(e.target.files || []).forEach((file, idx) => createAssetFromFile(file, idx));
          binFileInput.value = '';
        });
        bindMediaImport(document.getElementById('tab-panel-media'), createAssetFromFile, addVideoUrl);

        document.getElementById('btn-add-url-asset').addEventListener('click', () => {
          const input = document.getElementById('bin-url-input');
          const url = input.value.trim();
          if (!url) return;
          addVideoUrl(url);
          input.value = '';
        });

        function addVideoUrl(url) {
          const name = url.split('/').pop().split('?')[0] || '远程视频.mp4';
          state.assetOrderCounter += 1;
          state.assets.unshift({
            id: uid('asset'),
            name,
            kind: 'video',
            url,
            addedAt: Date.now(),
            orderIndex: state.assetOrderCounter,
          });
          renderMediaBin();
          showToast('已添加远程视频到资料库', 'success');
        }

        const debug = document.getElementById('debug-controls');
        document.getElementById('debug-toggle').onclick = e => {
          debug.hidden = !debug.hidden;
          e.currentTarget.ariaExpanded = String(!debug.hidden);
          playerStageOverlay.classList.toggle('debug-outline', !debug.hidden && document.getElementById('debug-highlight').ariaPressed === 'true');
        };
        document.getElementById('debug-highlight').onclick = e => {
          e.currentTarget.ariaPressed = String(playerStageOverlay.classList.toggle('debug-outline'));
        };
        document.getElementById('debug-back').onclick = () => {
          const path = playerState.historyPath;
          if (path.length < 2) return;
          path.pop();
          previewDecisions.splice(decisionCounts[path.length-1]);
          playNodeInModal(path.at(-1), true);
        };
        document.getElementById('debug-edit').onclick = () => {
          const node = state.nodes.find(n => n.id === playerState.historyPath.at(-1));
          if (!node) return;
          closePlayerModal();
          if (workspaceEl.dataset.layout === 'focus') tools.changeMode('dock');
          locate(node);
        };
        document.getElementById('debug-jump').onclick = () => {
          tools.find('调试跳转', state.nodes.map(node => ({node})), node => playNodeInModal(node.id));
        };

        // 影院试玩
        document.getElementById('btn-play-start').addEventListener('click', () => {
          const start = state.nodes.find(n => n.isStart) || state.nodes[0];
          if (start) startPlayerFromNode(start.id);
          else showToast("请先将素材拖入画布创建片段", "warn");
        });
        document.getElementById('btn-player-load-retry').addEventListener('click', () => {
          const id = playerState.historyPath[playerState.historyPath.length - 1];
          if (playerPreloader && (playerCaching || !id)) startPlayerFromNode(previewStartNodeId);
          else if (id) void playNodeInModal(id, true);
        });
        document.getElementById('btn-player-close').addEventListener('click', closePlayerModal);
        document.getElementById('btn-player-replay-current').addEventListener('click', () => {
          const curId = playerState.historyPath[playerState.historyPath.length - 1];
          if (curId) {
            playerState.historyPath.pop();
            playNodeInModal(curId);
          }
        });
        document.getElementById('btn-player-restart').addEventListener('click', () => {
          const start = state.nodes.find(n => n.isStart) || state.nodes[0];
          if (start) startPlayerFromNode(start.id);
          else showToast("请先将素材拖入画布创建片段", "warn");
        });
        document.getElementById('btn-player-skip').addEventListener('click', () => {
          playbackRequest += 1;
          setPlayerLoading('');
          const curId = playerState.historyPath[playerState.historyPath.length - 1];
          const node = state.nodes.find(n => n.id === curId);
          if (node) {
            clearTimeout(playerState.simTimer);
            clearTimeout(playerState.last3sTimer);
            playerVideo.pause();
            revealPlayerChoicesByTimings(node, ['always', 'last3s', 'ended'], true);
          }
        });

        // 导出 / 分享弹窗
        document.getElementById('btn-export-share').addEventListener('click', openExportShareModal);
        document.getElementById('btn-close-export').addEventListener('click', () => {
          exportModal.classList.add('hidden');
          exportModal.classList.remove('flex');
        });
        document.getElementById('chk-export-relative').addEventListener('change', refreshExportShareModal);

        document.getElementById('btn-download-html').addEventListener('click', () => void withStoredMedia(() => {
          refreshExportShareModal();
          const useRel = document.getElementById('chk-export-relative').checked;
          const htmlStr = buildStandalonePlayerHtml(buildStoryExportPayload(useRel));
          const blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'interactive_drama_player.html';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast('已下载独立播放页 interactive_drama_player.html', 'success');
        }));

        document.getElementById('btn-preview-standalone').addEventListener('click', () => void withStoredMedia(() => {
          refreshExportShareModal();
          const htmlStr = buildStandalonePlayerHtml(buildStoryExportPayload(false), true);
          const blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank');
        }));

        let publishingShare = false;
        document.getElementById('btn-copy-share-url').addEventListener('click', async () => {
          if (publishingShare) return;

          if (!shares) { showToast('请先登录后创建长期分享', 'warn'); return; }
          publishingShare = true;
          const button = document.getElementById('btn-copy-share-url');
          button.disabled = true; button.textContent = '正在保存…';
          try {
            await prepareMedia(false, false);
            if (!state.shareDraftId) state.shareDraftId = crypto.randomUUID();
            const story = buildStoryExportPayload(false, true);
            const normalized = { ...story, meta: { title: story.meta.title, startNodeId: story.meta.startNodeId } };
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(normalized)));
            const signature = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
            if (state.sharePending?.signature !== signature) state.sharePending = { signature, writeId: crypto.randomUUID(), expectedRevision: state.shareRevision || 0 };
            // Keep publication identity durable even if the first network response is lost.
            notifyChange();
            await window.dramaEditor?.flushPersistence?.();
            const publishingDraftId = state.shareDraftId;
            const receipt = await shares.publish(publishingDraftId, state.sharePending.expectedRevision, state.sharePending.writeId, story);
            if (state.shareDraftId !== publishingDraftId) { showToast('原工程已发布，请在原工程中查看分享', 'info'); return; }
            state.shareRevision = receipt.revision; state.shareCode = receipt.code; state.sharePending = null;
            notifyChange(); refreshExportShareModal();
            copyTextToClipboard(document.getElementById('export-share-url-input').value, '已更新分享并复制固定链接');
          } catch (error) { if (error?.status === 409) state.sharePending = null; showToast(error?.message || '分享保存失败，请重试', 'warn'); }
          finally { publishingShare = false; button.disabled = false; button.textContent = '创建 / 更新并复制'; }
        });
        document.getElementById('btn-revoke-drama-share').addEventListener('click', async () => {

          if (!shares || !state.shareDraftId || publishingShare) return;
          publishingShare = true;
          const revokingDraftId = state.shareDraftId;
          try {
            await shares.revoke(revokingDraftId);
            const receipt = await shares.owned(revokingDraftId);
            if (state.shareDraftId !== revokingDraftId) return;
            state.shareRevision = receipt.revision; state.shareCode = null;
            refreshExportShareModal(); notifyChange(); showToast('已停止分享', 'success');
          } catch { showToast('停止分享失败，请重试', 'warn'); }
          finally { publishingShare = false; }
        });

        document.getElementById('btn-copy-json').addEventListener('click', () => void withStoredMedia(() => {
          refreshExportShareModal();
          copyTextToClipboard(jsonOutput.textContent, '已复制 JSON 到剪贴板');
        }, false));

        document.getElementById('btn-download-json').addEventListener('click', () => void withStoredMedia(() => {
          refreshExportShareModal();
          const blob = new Blob([jsonOutput.textContent], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'interactive_drama_blueprint.json';
          a.click();
          URL.revokeObjectURL(url);
        }, false));
      }

      // ==================== 初始化 6 节点示例剧情树 ====================
      function initDemoProject() {
        const baseTime = Date.now() - 10000;
        state.assetOrderCounter = DEMO_MEDIA_ASSETS.length;
        state.assets = DEMO_MEDIA_ASSETS.map((a, idx) => ({
          ...a,
          addedAt: baseTime + idx * 1000,
          orderIndex: idx + 1,
        }));

        state.nodes = [
          {
            id: 'n1',
            title: '开场走廊',
            x: 460,
            y: 60,
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: true,
            media: { ...DEMO_MEDIA_ASSETS[0] },
            choices: [
              { id: 'ch_1', label: '推开左边的门', targetNodeId: 'n2', style: 'glass', x: 30, y: 78, widthPct: 38, fontScale: 1, opacity: 1, accentColor: '', timing: 'ended' },
              { id: 'ch_2', label: '转身逃跑',     targetNodeId: 'n3', style: 'gold',  x: 70, y: 78, widthPct: 38, fontScale: 1, opacity: 1, accentColor: '', timing: 'ended' },
            ],
          },
          {
            id: 'n2',
            title: '分支A',
            x: 240,
            y: 270,
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: false,
            media: { ...DEMO_MEDIA_ASSETS[1] },
            choices: [
              { id: 'ch_a1', label: '查看桌上的信', targetNodeId: 'n4', style: 'cyber', x: 50, y: 76, widthPct: 46, fontScale: 1, opacity: 1, accentColor: '', timing: 'ended' },
            ],
          },
          {
            id: 'n3',
            title: '分支B',
            x: 680,
            y: 260,
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: false,
            media: null,
            choices: [],
          },
          {
            id: 'n4',
            title: '分支C',
            x: 240,
            y: 490,
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: false,
            media: null,
            choices: [],
          },
          {
            id: 'n5',
            title: '分支g',
            x: 680,
            y: 470,
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: false,
            media: null,
            choices: [
              { id: 'ch_g1', label: '前往 分支 G', targetNodeId: 'n6', style: 'glass', x: 50, y: 78, widthPct: 42, fontScale: 1, opacity: 1, accentColor: '', timing: 'ended' },
            ],
          },
          {
            id: 'n6',
            title: '分支 G',
            x: 680,
            y: 680,
            width: DEFAULT_NODE_W,
            height: DEFAULT_NODE_H,
            isStart: false,
            media: { ...DEMO_MEDIA_ASSETS[3] },
            choices: [],
          },
        ];

        state.selectedNodeId = 'n5';
        state.selectedChoiceId = 'ch_g1';
        state.selectedEdge = null;
        state.activeContext = 'canvas';
        pushHistory();
        resetMediaPanelDock();
        renderMediaBin();
        renderButtonLibrary();
        renderAll();
        requestAnimationFrame(() => fitViewToNodes());
      }

      if (publicStory) { bootPurePlayMode(publicStory); return; }

      // 启动应用：优先检测 #play=... 分享链接模式
      if (window.location.hash && window.location.hash.startsWith('#play=')) {
        try {
          const decoded = decodeStoryFromBase64(window.location.hash.slice(6));
          if (decoded && Array.isArray(decoded.passages)) {
            bootPurePlayMode(decoded);
            return;
          }
        } catch (_) {
          // 解码失败则回退到编辑器模式
        }
      }

      bindUIEvents();
      if (snapshot) {
        Object.assign(state, snapshot.state);
        state.history = [];
        state.historyIndex = -1;
        snapshot.closed.forEach(id => closedInspectors.add(id));
        renderMediaBin();
        renderButtonLibrary();
        renderAll();
        if (snapshot.mediaPanel) {
          mediaPanelEl.style.cssText = snapshot.mediaPanel.style;
          panelStates.media = snapshot.mediaPanel.ui;
          mediaPanelEl.classList.toggle('hidden', snapshot.mediaPanel.hidden);
          document.getElementById('media-panel-body').classList.toggle('hidden', snapshot.mediaPanel.ui.minimized);
          document.getElementById('btn-media-collapse').textContent = snapshot.mediaPanel.ui.minimized ? '展开' : '收起';
          document.getElementById('media-list').scrollTop = snapshot.mediaPanel.scrollTop;
        }
        switchLeftTab(state.activeLeftTab);
        applyViewportTransform();
        const selected = inspectors.get(state.selectedNodeId);
        if (selected) useInspector(selected);
        pushHistory();
      } else initDemoProject();
      if (mediaServices) void Promise.all(state.assets.filter(asset => !asset.reference && asset.url?.startsWith('blob:')).map(asset => ensureStoredMedia(asset))).catch(() => showToast('部分本地素材尚未上传完成，可在资料库重试', 'warn'));
      const libraryAssets = new Map(state.assets.filter(asset => asset.libraryKey).map(asset => [asset.libraryKey, asset]));
      function retainLibraryDropTarget(target) {
        const nodeId = target?.closest('.story-node')?.dataset.nodeId;
        if (nodeId) return () => nodesLayerEl.querySelector(`[data-node-id="${nodeId}"]`);
        const inspectorId = target?.closest('.node-inspector-panel')?.dataset.inspectorNodeId;
        if (inspectorId && target.closest('[id^="inspector-stage-container"]')) return () => inspectors.get(inspectorId)?.controls.get('inspector-stage-container');
        if (target?.closest('#canvas-viewport')) return () => canvasViewportEl;
        return () => target;
      }
      function useLibraryAsset(asset, target, x = 0, y = 0) {
        switchLeftTab('media');
        mediaPanelEl.classList.remove('hidden');
        if (target && target.isConnected && !target.closest('#media-panel')) {
          const transfer = new DataTransfer();
          transfer.setData('application/x-drama-asset-id', asset.id);
          target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: x, clientY: y }));
        }
      }
      return {
        async importExistingWork(work, key, target, x = 0, y = 0) {
          const findTarget = retainLibraryDropTarget(target);
          if (!mediaServices) throw new Error('需要登录');
          const reference = { type: 'media', id: work.id };
          const url = await mediaServices.resolve(reference, true);
          let asset = libraryAssets.get(key);
          if (!asset || !state.assets.some(item => item.id === asset.id)) {
            asset = { id: uid('asset'), name: /\.(mp4|webm|mov)$/i.test(work.name) ? work.name : `${work.name}.mp4`, kind: 'video', url, reference, libraryKey: key, addedAt: Date.now(), orderIndex: ++state.assetOrderCounter, uploadState: 'succeeded' };
            state.assets.unshift(asset);
            libraryAssets.set(key, asset);
          } else updateMedia(asset, { reference, url, uploadState: 'succeeded', missingLocalMedia: false });
          renderMediaBin();
          useLibraryAsset(asset, findTarget(), x, y);
          notifyChange();
        },
        getSnapshot,
        preview() {
          if (!state.nodes.length) throw new Error("请先创建片段");
          document.getElementById("btn-play-start").click();
        },
        importStoryFile,
        importWork(file, key, target, x = 0, y = 0) {
          const findTarget = retainLibraryDropTarget(target);
          let asset = libraryAssets.get(key);
          if (!asset || !state.assets.some(item => item.id === asset.id)) {
            asset = createAssetFromFile(file, 0, key.startsWith('remote:') ? { type: 'media', id: key.slice(7) } : null);
            asset.libraryKey = key;
            libraryAssets.set(key, asset);
          }
          useLibraryAsset(asset, findTarget(), x, y);
          return asset.id;
        },
      };
    }
