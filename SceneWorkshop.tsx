import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Home,
  KeyRound,
  Lock,
  MapPin,
  PanelLeftOpen,
  Plus,
  Save,
  Trash2,
  Upload,
  Crosshair,
  Globe,
  ExternalLink,
  Package,
  X,
} from 'lucide-react';
import type {
  CharacterDef,
  ClueCategory,
  ClueHotspot,
  DifficultyLevel,
  EndingCondition,
  EndingConditionType,
  EndingDef,
  GamePhase,
  ReviewQuestionDef,
  SceneDef,
  ScenePortal,
  ScriptDef,
  ScriptSummary,
  SpecialItemDef,
} from '../types/game';
import { ARTWORK_GALLERY, BUILTIN_ARTWORK, PLAYER_COLORS } from '../lib/assets';
import { SafeImage } from './SafeImage';
import { CharacterAvatar } from './CharacterAvatar';
import RichTextEditor from './RichTextEditor';

interface SceneWorkshopProps {
  scripts: ScriptSummary[];
  initialScriptId?: string;
  onFetchScript: (id: string) => Promise<ScriptDef | null>;
  onSaveScript: (script: ScriptDef) => Promise<ScriptDef>;
  onDeleteScript: (id: string) => Promise<void>;
}

function makeBlankScript(): ScriptDef {
  const id = `custom-${Date.now().toString(36)}`;
  const mainSceneId = `scene-main-${Date.now().toString(36)}`;
  const sceneId = `scene-${Date.now().toString(36)}`;
  return {
    id,
    title: '未命名悬疑剧本',
    subtitle: '原创剧本 · 自定义场景',
    genre: '悬疑推理',
    difficulty: '进阶',
    duration: '2小时',
    minPlayers: 2,
    maxPlayers: 4,
    coverUrl: BUILTIN_ARTWORK.heroParlor,
    synopsis: '在这里填写引子背景故事与悬念设定…',
    victimName: '神秘被害人',
    victimSummary: '填写案发时间、地点与第一现场发现情况。',
    settingEra: '架空年代',
    apPerRound: 4,
    totalRounds: 2,
    roundBonusAp: [],
    carryOverAp: false,
    privateChatDisabledRounds: [],
    enableSpecialItems: false,
    specialItems: [],
    reviewQuestions: [],
    endings: [
      {
        id: 'ending-caught',
        title: '真相大白',
        subtitle: '真凶落网结局',
        description: '众人凭缜密推理指认出真凶，黑夜散去，沉冤得雪。',
        conditions: [{ type: 'murderer_caught' }],
      },
      {
        id: 'ending-escape',
        title: '迷雾未散',
        subtitle: '真凶逃脱结局',
        description: '误判让真凶得以从容抽身，庄园的秘密被永远掩埋在夜色之中。',
        conditions: [{ type: 'murderer_escaped' }],
      },
    ],
    characters: [
      {
        id: `char-1`,
        name: '林远',
        title: '庄园宾客',
        gender: '男',
        age: 30,
        avatarColor: PLAYER_COLORS[0],
        publicBio: '受邀赴宴的神秘来客，言辞谨慎。',
        secretStory: '填写该角色不为人知的秘密经历。',
        tasks: ['查明案件真相'],
        timeline: [{ time: '20:00', event: '抵达主厅' }],
        isMurderer: false,
      },
      {
        id: `char-2`,
        name: '苏岚',
        title: '旧日故交',
        gender: '女',
        age: 27,
        avatarColor: PLAYER_COLORS[1],
        publicBio: '与被害人曾有往来的故友。',
        secretStory: '填写该角色的秘密动机与行动。',
        tasks: ['隐瞒自己的秘密'],
        timeline: [{ time: '20:30', event: '独自经过走廊' }],
        isMurderer: true,
      },
    ],
    scenes: [
      {
        id: mainSceneId,
        name: '庄园平面图（主场景）',
        subtitle: '点击场景入口进入搜证区',
        description: '主场景为平面图，点击空白处可新增场景入口，进入子场景后方可布设线索点。',
        imageUrl: BUILTIN_ARTWORK.heroParlor,
        ambientTone: 'warm',
        isMainScene: true,
        portals: [
          {
            id: `portal-init-1`,
            targetSceneId: sceneId,
            label: '主书房现场',
            x: 50,
            y: 52,
          },
        ],
        clues: [],
      },
      {
        id: sceneId,
        name: '主书房现场',
        subtitle: '第一案发空间',
        description: '点击下方图片任意位置即可添加线索热点，拖动已有热点可调整位置。',
        imageUrl: BUILTIN_ARTWORK.apothecaryStudy,
        ambientTone: 'warm',
        availableRound: 1,
        clues: [
          {
            id: `clue-init-1`,
            sceneId,
            title: '书桌上的火漆信',
            category: '文书',
            x: 24,
            y: 62,
            cost: 1,
            summary: '一封尚未寄出的警告信。',
            detail: '信中提及了昨夜书房发生的争执与一笔未结的旧账。',
            isDeep: false,
          },
        ],
      },
    ],
    truthSummary: '在此撰写完整的真相复盘。',
    motiveDetail: '填写凶手的作案动机。',
    methodDetail: '填写凶手的作案手法。',
    truthTimeline: [{ time: '20:30', event: '案发关键节点' }],
    updatedAt: new Date().toISOString(),
    isCustom: true,
  };
}

export function SceneWorkshop({
  scripts,
  initialScriptId,
  onFetchScript,
  onSaveScript,
  onDeleteScript,
}: SceneWorkshopProps) {
  const [draft, setDraft] = useState<ScriptDef | null>(null);
  const [activeTab, setActiveTab] = useState<
    'meta' | 'characters' | 'scenes' | 'truth'
  >('scenes');
  const [selectedSceneId, setSelectedSceneId] = useState<string>('');
  const [selectedClueId, setSelectedClueId] = useState<string>('');
  const [selectedPortalId, setSelectedPortalId] = useState<string>('');
  const [pendingPortalPos, setPendingPortalPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [previewMode, setPreviewMode] = useState(false);
  const [scriptDrawerOpen, setScriptDrawerOpen] = useState(false);
  const [activeFlowRound, setActiveFlowRound] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draggingClueId, setDraggingClueId] = useState<string | null>(null);
  const [draggingPortalId, setDraggingPortalId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const clueImageInputRef = useRef<HTMLInputElement | null>(null);

  const loadScriptIntoEditor = async (id: string) => {
    setError(null);
    setConfirmDelete(false);
    setPendingPortalPos(null);
    if (id === '__new__') {
      const blank = makeBlankScript();
      setDraft(blank);
      setSelectedSceneId(blank.scenes[0].id);
      setSelectedPortalId(blank.scenes[0].portals?.[0]?.id ?? '');
      setSelectedClueId('');
      setSelectedCharId(blank.characters[0]?.id ?? '');
      setActiveTab('scenes');
      return;
    }
    const full = await onFetchScript(id);
    if (full) {
      const clone: ScriptDef = JSON.parse(JSON.stringify(full));
      setDraft(clone);
      const mainSc = clone.scenes.find((s) => s.isMainScene) ?? clone.scenes[0];
      setSelectedSceneId(mainSc?.id ?? '');
      setSelectedPortalId(mainSc?.portals?.[0]?.id ?? '');
      setSelectedClueId(mainSc?.clues[0]?.id ?? '');
      setSelectedCharId(clone.characters[0]?.id ?? '');
    }
  };

  useEffect(() => {
    const targetId = initialScriptId || scripts[0]?.id || '__new__';
    void loadScriptIntoEditor(targetId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScriptId]);

  useEffect(() => {
    if (!scriptDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScriptDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scriptDrawerOpen]);

  const mainScene = draft?.scenes.find((s) => s.isMainScene) ?? null;
  const currentScene =
    draft?.scenes.find((s) => s.id === selectedSceneId) ?? draft?.scenes[0];
  const currentClue = currentScene?.clues.find((c) => c.id === selectedClueId);
  const currentPortal = currentScene?.portals?.find(
    (p) => p.id === selectedPortalId
  );
  const subScenes = draft?.scenes.filter((s) => !s.isMainScene) ?? [];
  const allClues =
    draft?.scenes
      .filter((s) => !s.isMainScene)
      .flatMap((s) => s.clues.map((c) => ({ ...c, sceneName: s.name }))) ?? [];
  const currentChar =
    draft?.characters.find((c) => c.id === selectedCharId) ??
    draft?.characters[0];

  const updateDraft = (updater: (prev: ScriptDef) => ScriptDef) => {
    setDraft((prev) => (prev ? updater(prev) : prev));
  };

  const handleSave = async (): Promise<ScriptDef | null> => {
    if (!draft) return null;
    setSaving(true);
    setError(null);
    setSaveNotice(null);
    try {
      const saved = await onSaveScript(draft);
      setDraft(saved);
      setSaveNotice('已保存至剧本库');
      setTimeout(() => setSaveNotice(null), 2600);
      return saved;
    } catch (err: any) {
      setError(err?.message || '保存失败，请检查内容');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft) return;
    setConfirmDelete(false);
    await onDeleteScript(draft.id);
    const next = scripts.find((s) => s.id !== draft.id);
    void loadScriptIntoEditor(next?.id ?? '__new__');
  };

  const handleAddSubSceneAtPortal = (x: number, y: number) => {
    if (!currentScene) return;
    const sid = `scene-${Date.now().toString(36)}`;
    const pid = `portal-${Date.now().toString(36)}`;
    const newSceneName = `子场景 ${subScenes.length + 1}`;
    const newScene: SceneDef = {
      id: sid,
      name: newSceneName,
      subtitle: '附加搜证区',
      description: '点击图片任意位置添加线索点。',
      imageUrl: BUILTIN_ARTWORK.manorCellar,
      ambientTone: 'candle',
      availableRound: 1,
      clues: [],
    };
    const newPortal: ScenePortal = {
      id: pid,
      targetSceneId: sid,
      label: newSceneName,
      x,
      y,
    };
    updateDraft((prev) => ({
      ...prev,
      scenes: [
        ...prev.scenes.map((sc) =>
          sc.id === currentScene.id
            ? { ...sc, portals: [...(sc.portals ?? []), newPortal] }
            : sc
        ),
        newScene,
      ],
    }));
    setSelectedPortalId(pid);
    setPendingPortalPos(null);
  };

  const handleLinkExistingScenePortal = (
    targetSceneId: string,
    x: number,
    y: number
  ) => {
    if (!currentScene || !draft) return;
    const target = draft.scenes.find((s) => s.id === targetSceneId);
    if (!target) return;
    const pid = `portal-${Date.now().toString(36)}`;
    const newPortal: ScenePortal = {
      id: pid,
      targetSceneId,
      label: target.name,
      x,
      y,
    };
    updateDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === currentScene.id
          ? { ...sc, portals: [...(sc.portals ?? []), newPortal] }
          : sc
      ),
    }));
    setSelectedPortalId(pid);
    setPendingPortalPos(null);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (previewMode || !currentScene || draggingClueId || draggingPortalId) return;
    // Ignore clicks on existing pin buttons or inline popover
    if (
      (e.target as HTMLElement).closest('[data-hotspot-pin="true"]') ||
      (e.target as HTMLElement).closest('[data-portal-menu="true"]')
    ) {
      return;
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(
      4,
      Math.min(96, Math.round(((e.clientX - rect.left) / rect.width) * 100))
    );
    const y = Math.max(
      6,
      Math.min(94, Math.round(((e.clientY - rect.top) / rect.height) * 100))
    );

    if (currentScene.isMainScene) {
      setPendingPortalPos({ x, y });
      return;
    }

    const newClue: ClueHotspot = {
      id: `clue-${Date.now().toString(36)}`,
      sceneId: currentScene.id,
      title: `新线索点 ${currentScene.clues.length + 1}`,
      category: '物证',
      x,
      y,
      cost: 1,
      summary: '点击查看该位置的异常发现。',
      detail: '在这里补充详细线索内容与推理价值。',
      isDeep: false,
    };

    updateDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === currentScene.id
          ? { ...sc, clues: [...sc.clues, newClue] }
          : sc
      ),
    }));
    setSelectedClueId(newClue.id);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((!draggingClueId && !draggingPortalId) || !currentScene || !canvasRef.current)
      return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(
      4,
      Math.min(96, Math.round(((e.clientX - rect.left) / rect.width) * 100))
    );
    const y = Math.max(
      6,
      Math.min(94, Math.round(((e.clientY - rect.top) / rect.height) * 100))
    );
    if (draggingPortalId) {
      updateDraft((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) =>
          sc.id === currentScene.id
            ? {
                ...sc,
                portals: (sc.portals ?? []).map((p) =>
                  p.id === draggingPortalId ? { ...p, x, y } : p
                ),
              }
            : sc
        ),
      }));
      return;
    }
    updateDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === currentScene.id
          ? {
              ...sc,
              clues: sc.clues.map((c) =>
                c.id === draggingClueId ? { ...c, x, y } : c
              ),
            }
          : sc
      ),
    }));
  };

  const updateCurrentScene = (patch: Partial<SceneDef>) => {
    if (!currentScene) return;
    updateDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) => {
        if (sc.id === currentScene.id) {
          return { ...sc, ...patch };
        }
        // Only one scene can be marked as the main floorplan
        if (patch.isMainScene === true && sc.isMainScene) {
          return { ...sc, isMainScene: false };
        }
        return sc;
      }),
    }));
  };

  const updateCurrentPortal = (patch: Partial<ScenePortal>) => {
    if (!currentScene || !currentPortal) return;
    updateDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === currentScene.id
          ? {
              ...sc,
              portals: (sc.portals ?? []).map((p) =>
                p.id === currentPortal.id ? { ...p, ...patch } : p
              ),
            }
          : sc
      ),
    }));
  };

  const updateCurrentClue = (patch: Partial<ClueHotspot>) => {
    if (!currentScene || !currentClue) return;
    updateDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === currentScene.id
          ? {
              ...sc,
              clues: sc.clues.map((c) =>
                c.id === currentClue.id ? { ...c, ...patch } : c
              ),
            }
          : sc
      ),
    }));
  };

  const updateCurrentChar = (patch: Partial<CharacterDef>) => {
    if (!currentChar) return;
    updateDraft((prev) => ({
      ...prev,
      characters: prev.characters.map((ch) =>
        ch.id === currentChar.id ? { ...ch, ...patch } : ch
      ),
    }));
  };

  const handleUploadSceneImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentScene) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('仅支持 PNG、JPG、WebP 或 GIF 图片');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('场景图片大小不能超过 2MB');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentScene({ imageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadCharAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentChar) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('角色头像仅支持 PNG、JPG、WebP 或 GIF 格式');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('角色头像大小不能超过 2MB');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentChar({ avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadClueImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentClue) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('线索图片仅支持 PNG、JPG、WebP 或 GIF 格式');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('线索图片大小不能超过 2MB');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentClue({ imageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (!draft) {
    return (
      <div className="w-full px-6 py-12 text-center text-sm text-[#9EA2AE]">
        正在打开场景工坊…
      </div>
    );
  }

  return (
    <div className="animate-fade-in w-full px-5 py-5 lg:px-8">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#2A2F3D] pb-5 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => setScriptDrawerOpen(true)}
            aria-label="打开剧本列表抽屉"
            className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#3D4457] bg-[#151820] px-3 py-2 text-xs font-medium text-[#E7D3A5] transition-colors hover:border-[#C8A25A] hover:bg-[#1D212C] whitespace-nowrap"
          >
            <PanelLeftOpen className="h-4 w-4" />
            <span>剧本列表 ({scripts.length})</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-[#F2EDE4]">
              场景工坊
            </h1>
            <p className="mt-1 truncate text-xs text-[#9EA2AE]">
              当前剧本：{draft.title}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {saveNotice && (
            <span className="inline-flex items-center gap-1 text-xs text-[#9AD0AB]">
              <Check className="h-3.5 w-3.5" />
              {saveNotice}
            </span>
          )}
          {error && <span className="text-xs text-[#F2B5B5]">{error}</span>}
          {scripts.some((s) => s.id === draft.id) && (
            confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-[#B93838]/60 bg-[#B93838]/12 px-2 py-1.5">
                <span className="text-xs text-[#F2B5B5]">确定删除该剧本？</span>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="rounded bg-[#B93838] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#D14343]"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded border border-[#3D4457] px-2 py-0.5 text-[11px] text-[#C5C7CF] hover:text-[#F2EDE4]"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#3D4457] px-3 py-2 text-xs text-[#9EA2AE] hover:border-[#B93838] hover:text-[#F2B5B5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除剧本
              </button>
            )
          )}
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C8A25A] px-4 py-2 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存剧本'}
          </button>
        </div>
      </div>

      {/* Left Script Selector Drawer */}
      {scriptDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="剧本列表抽屉面板"
        >
          <div
            onClick={() => setScriptDrawerOpen(false)}
            className="absolute inset-0 bg-black/65 backdrop-blur-xs"
          />
          <aside className="animate-fade-in relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#2A2F3D] bg-[#12141B] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2A2F3D] px-4 py-3.5">
              <span className="text-sm font-semibold text-[#F2EDE4]">
                选择剧本
              </span>
              <button
                type="button"
                onClick={() => setScriptDrawerOpen(false)}
                aria-label="关闭剧本列表"
                className="rounded p-1 text-[#9EA2AE] transition-colors hover:bg-[#1D212C] hover:text-[#F2EDE4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[#2A2F3D] p-3">
              <button
                type="button"
                onClick={() => {
                  void loadScriptIntoEditor('__new__');
                  setScriptDrawerOpen(false);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#3D4457] bg-[#151820] py-2.5 text-xs font-medium text-[#C8A25A] transition-colors hover:border-[#C8A25A]"
              >
                <Plus className="h-4 w-4" />
                新建原创剧本
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {scripts.map((sc) => {
                const active = sc.id === draft.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      void loadScriptIntoEditor(sc.id);
                      setScriptDrawerOpen(false);
                    }}
                    className={`flex w-full flex-col rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#C8A25A] bg-[#C8A25A]/10'
                        : 'border-[#2A2F3D] bg-[#151820] hover:border-[#3D4457]'
                    }`}
                  >
                    <span className="truncate text-sm font-medium text-[#F2EDE4]">
                      {sc.title}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#9EA2AE] tabular-nums">
                      {sc.sceneCount}场景 · {sc.clueCount}线索
                      {sc.isCustom ? ' · 自定义' : ' · 内置'}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      <div className="mt-6">
        {/* Main Editor Area */}
        <div className="min-w-0 space-y-5">
          {/* Phase Flow Step Tabs */}
          {(() => {
            const flowSteps = [
              { id: 'meta', step: 1, label: '基本信息' },
              { id: 'characters', step: 2, label: `角色设定 (${draft.characters.length})` },
              { id: 'scenes', step: 3, label: '可视化场景与线索' },
              { id: 'truth', step: 4, label: '真相复盘' },
            ] as const;
            const currentIdx = flowSteps.findIndex((s) => s.id === activeTab);
            const prevStep = currentIdx > 0 ? flowSteps[currentIdx - 1] : null;
            const nextStep =
              currentIdx >= 0 && currentIdx < flowSteps.length - 1
                ? flowSteps[currentIdx + 1]
                : null;
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2F3D] pb-3">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#151820] p-1">
                  {flowSteps.map((tab, idx) => {
                    const active = activeTab === tab.id;
                    return (
                      <div key={tab.id} className="flex items-center">
                        <button
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#C8A25A] text-[#0D0E12]'
                              : 'text-[#9EA2AE] hover:bg-[#1D212C] hover:text-[#F2EDE4]'
                          }`}
                        >
                          <span
                            className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                              active
                                ? 'bg-[#0D0E12]/20 text-[#0D0E12]'
                                : 'bg-[#2A2F3D] text-[#C5C7CF]'
                            }`}
                          >
                            {tab.step}
                          </span>
                          <span>{tab.label}</span>
                        </button>
                        {idx < flowSteps.length - 1 && (
                          <ChevronRight className="mx-0.5 h-3.5 w-3.5 shrink-0 text-[#4A5164]" />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  {prevStep && (
                    <button
                      type="button"
                      onClick={() => setActiveTab(prevStep.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#3D4457] bg-[#151820] px-2.5 py-1.5 text-xs text-[#C5C7CF] transition-colors hover:border-[#C8A25A] hover:text-[#E7D3A5] whitespace-nowrap"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      上一步
                    </button>
                  )}
                  {nextStep && (
                    <button
                      type="button"
                      onClick={() => setActiveTab(nextStep.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#C8A25A]/15 border border-[#C8A25A]/60 px-2.5 py-1.5 text-xs font-medium text-[#E7D3A5] transition-colors hover:bg-[#C8A25A]/25 whitespace-nowrap"
                    >
                      下一步：{nextStep.label}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* SCENE & HOTSPOT VISUAL EDITOR */}
          {activeTab === 'scenes' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
              <div className="space-y-4">
                {/* Scene list bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {draft.scenes.map((sc) => (
                      <button
                        key={sc.id}
                        onClick={() => {
                          setSelectedSceneId(sc.id);
                          setSelectedClueId(sc.clues[0]?.id ?? '');
                          setSelectedPortalId(sc.portals?.[0]?.id ?? '');
                          setPendingPortalPos(null);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                          sc.id === currentScene?.id
                            ? 'border-[#C8A25A] bg-[#C8A25A]/12 text-[#F2EDE4]'
                            : 'border-[#2A2F3D] bg-[#151820] text-[#9EA2AE] hover:text-[#F2EDE4]'
                        }`}
                      >
                        {sc.isMainScene && (
                          <span className="rounded bg-[#C8A25A]/20 px-1 py-0.5 text-[10px] font-medium text-[#E7D3A5]">
                            主场景
                          </span>
                        )}
                        <span>{sc.name}</span>
                        {!sc.isMainScene && (
                          <span className="text-[10px] text-[#8D92A0]">
                            {sc.availableRound && sc.availableRound > 0
                              ? `第${sc.availableRound}轮`
                              : '全轮'}
                          </span>
                        )}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        const sid = `scene-${Date.now().toString(36)}`;
                        const newScene: SceneDef = {
                          id: sid,
                          name: `新场景 ${subScenes.length + 1}`,
                          subtitle: '附加搜证区',
                          description: '点击图片任意位置添加线索点。',
                          imageUrl: BUILTIN_ARTWORK.manorCellar,
                          ambientTone: 'candle',
                          availableRound: 1,
                          clues: [],
                        };
                        updateDraft((prev) => ({
                          ...prev,
                          scenes: [...prev.scenes, newScene],
                        }));
                        setSelectedSceneId(sid);
                        setSelectedClueId('');
                        setPendingPortalPos(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-dashed border-[#3D4457] px-2.5 py-1.5 text-xs text-[#C8A25A] hover:border-[#C8A25A]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      新增场景
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-md border border-[#2A2F3D] bg-[#151820] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setActiveFlowRound(0)}
                        className={`rounded px-2 py-1 transition-colors whitespace-nowrap ${
                          activeFlowRound === 0
                            ? 'bg-[#C8A25A] font-medium text-[#0D0E12]'
                            : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                        }`}
                      >
                        全部轮次
                      </button>
                      {Array.from(
                        { length: Math.max(1, draft.totalRounds || 1) },
                        (_, i) => i + 1
                      ).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setActiveFlowRound(r)}
                          className={`rounded px-2 py-1 transition-colors whitespace-nowrap ${
                            activeFlowRound === r
                              ? 'bg-[#C8A25A] font-medium text-[#0D0E12]'
                              : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                          }`}
                        >
                          第{r}轮
                        </button>
                      ))}
                    </div>

                    <button
                      onClick={() => {
                        setPreviewMode((p) => !p);
                        setPendingPortalPos(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                        previewMode
                          ? 'bg-[#C8A25A] font-medium text-[#0D0E12]'
                          : 'border border-[#3D4457] bg-[#151820] text-[#C5C7CF]'
                      }`}
                    >
                      {previewMode ? (
                        <>
                          <Crosshair className="h-3.5 w-3.5" />
                          返回布点编辑
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          预览玩家视角
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Interactive Canvas */}
                {currentScene && (
                  <div className="space-y-4">
                    <div
                      ref={canvasRef}
                      onClick={handleCanvasClick}
                      onPointerMove={handleCanvasPointerMove}
                      onPointerUp={() => {
                        setDraggingClueId(null);
                        setDraggingPortalId(null);
                      }}
                      onPointerLeave={() => {
                        setDraggingClueId(null);
                        setDraggingPortalId(null);
                      }}
                      className={`relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#2A2F3D] bg-[#0A0B0E] select-none ${
                        previewMode ? 'cursor-default' : 'cursor-crosshair'
                      }`}
                    >
                      <SafeImage
                        src={currentScene.imageUrl}
                        alt={currentScene.name}
                        className="pointer-events-none h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E12]/50 via-transparent to-transparent" />

                      {/* Return to main scene button on sub-scenes */}
                      {!currentScene.isMainScene && mainScene && (
                        <button
                          type="button"
                          data-hotspot-pin="true"
                          title="返回主场景"
                          aria-label="返回主场景"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSceneId(mainScene.id);
                            setSelectedPortalId(mainScene.portals?.[0]?.id ?? '');
                            setPendingPortalPos(null);
                          }}
                          className="absolute left-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[#C8A25A]/60 bg-[#0D0E12]/88 text-[#E7D3A5] backdrop-blur-sm transition-colors hover:border-[#C8A25A] hover:bg-[#171B24]"
                        >
                          <Home className="h-4 w-4" />
                        </button>
                      )}

                      {/* Main Scene Icon-Only Portal Pins */}
                      {currentScene.isMainScene &&
                        (currentScene.portals ?? []).map((portal) => {
                          const target = draft.scenes.find(
                            (s) => s.id === portal.targetSceneId
                          );
                          const selected = portal.id === selectedPortalId;
                          const roundUnlocked =
                            activeFlowRound === 0 ||
                            !target?.availableRound ||
                            target.availableRound === 0 ||
                            target.availableRound <= activeFlowRound;
                          const pinName = portal.label || target?.name || '未关联场景';
                          return (
                            <button
                              type="button"
                              key={portal.id}
                              data-hotspot-pin="true"
                              title={pinName}
                              aria-label={pinName}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setSelectedPortalId(portal.id);
                                if (!previewMode) {
                                  setDraggingPortalId(portal.id);
                                }
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (previewMode && target && roundUnlocked) {
                                  setSelectedSceneId(target.id);
                                  setSelectedClueId(target.clues[0]?.id ?? '');
                                }
                              }}
                              style={{ left: `${portal.x}%`, top: `${portal.y}%` }}
                              className={`group absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                                selected ? 'z-20 scale-110' : 'z-10 hover:z-20 hover:scale-105'
                              } ${
                                !roundUnlocked
                                  ? 'cursor-not-allowed opacity-45'
                                  : previewMode
                                    ? 'cursor-pointer'
                                    : 'cursor-grab active:cursor-grabbing'
                              }`}
                            >
                              <span
                                className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-xl backdrop-blur-sm transition-colors ${
                                  selected
                                    ? 'border-[#F2EDE4] bg-[#C8A25A] text-[#0D0E12]'
                                    : roundUnlocked
                                      ? 'border-[#C8A25A] bg-[#0D0E12]/90 text-[#F2EDE4] hover:bg-[#C8A25A] hover:text-[#0D0E12]'
                                      : 'border-[#3D4457] bg-[#0D0E12]/80 text-[#8D92A0]'
                                }`}
                              >
                                <MapPin className="h-4 w-4 shrink-0" />
                              </span>
                              <span className="pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded border border-[#2A2F3D] bg-[#0D0E12]/95 px-2 py-0.5 text-[11px] text-[#F2EDE4] opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                                {pinName}
                              </span>
                            </button>
                          );
                        })}

                      {/* Inline Add-Scene Portal Menu when clicking blank space on Main Scene */}
                      {currentScene.isMainScene && pendingPortalPos && !previewMode && (
                        <div
                          data-portal-menu="true"
                          style={{
                            left: `${Math.min(72, Math.max(8, pendingPortalPos.x))}%`,
                            top: `${Math.min(68, Math.max(12, pendingPortalPos.y))}%`,
                          }}
                          className="absolute z-40 w-56 rounded-lg border border-[#C8A25A]/70 bg-[#151820]/98 p-2.5 shadow-2xl backdrop-blur-sm"
                        >
                          <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[#E7D3A5]">
                            <span>在此处新增场景入口</span>
                            <button
                              type="button"
                              onClick={() => setPendingPortalPos(null)}
                              className="text-[#9EA2AE] hover:text-[#F2EDE4]"
                            >
                              取消
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleAddSubSceneAtPortal(
                                pendingPortalPos.x,
                                pendingPortalPos.y
                              )
                            }
                            className="flex w-full items-center gap-1.5 rounded bg-[#C8A25A] px-2.5 py-1.5 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            新建子场景并放置入口
                          </button>
                          {subScenes.length > 0 && (
                            <div className="mt-2 border-t border-[#2A2F3D] pt-2">
                              <div className="mb-1 text-[10px] text-[#9EA2AE]">
                                或关联已有场景：
                              </div>
                              <div className="max-h-32 space-y-1 overflow-y-auto">
                                {subScenes.map((sc) => (
                                  <button
                                    key={sc.id}
                                    type="button"
                                    onClick={() =>
                                      handleLinkExistingScenePortal(
                                        sc.id,
                                        pendingPortalPos.x,
                                        pendingPortalPos.y
                                      )
                                    }
                                    className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs text-[#F2EDE4] hover:bg-[#2A2F3D]"
                                  >
                                    <span className="truncate">{sc.name}</span>
                                    <span className="ml-2 shrink-0 text-[10px] text-[#9EA2AE]">
                                      {sc.availableRound && sc.availableRound > 0
                                        ? `第${sc.availableRound}轮`
                                        : '全轮'}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Sub-Scene Clue Pins */}
                      {!currentScene.isMainScene &&
                        currentScene.clues.map((clue, idx) => {
                          const selected = clue.id === selectedClueId;
                          return (
                            <button
                              type="button"
                              key={clue.id}
                              data-hotspot-pin="true"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setSelectedClueId(clue.id);
                                if (!previewMode) {
                                  setDraggingClueId(clue.id);
                                }
                              }}
                              style={{ left: `${clue.x}%`, top: `${clue.y}%` }}
                              className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                                selected ? 'z-20 scale-115' : 'z-10 hover:scale-105'
                              } ${
                                previewMode
                                  ? 'cursor-pointer'
                                  : 'cursor-grab active:cursor-grabbing'
                              }`}
                            >
                              <span
                                className={`relative flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold shadow-lg ${
                                  selected
                                    ? 'border-[#F2EDE4] bg-[#C8A25A] text-[#0D0E12]'
                                    : 'border-[#C8A25A] bg-[#0D0E12]/85 text-[#F2EDE4]'
                                }`}
                              >
                                {idx + 1}
                                {clue.isEncrypted && (
                                  <KeyRound className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-[#151820] p-0.5 text-[#E7D3A5]" />
                                )}
                                {!clue.isEncrypted && clue.isSecret && (
                                  <Lock className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-[#151820] p-0.5 text-[#F2B5B5]" />
                                )}
                                {clue.forcePublic && (
                                  <Globe className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-[#151820] p-0.5 text-[#9AD0AB]" />
                                )}
                                {clue.isSpecialItem && (
                                  <Package className="absolute -bottom-1 -left-1 h-3.5 w-3.5 rounded-full bg-[#151820] p-0.5 text-[#E7D3A5]" />
                                )}
                              </span>
                              <span className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-[#0D0E12]/90 px-1.5 py-0.5 text-[10px] text-[#F2EDE4]">
                                {clue.title}
                              </span>
                            </button>
                          );
                        })}

                    </div>

                    {/* Scene Details & Background Picker */}
                    <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#9EA2AE]">
                          场景名称
                        </label>
                        <input
                          type="text"
                          value={currentScene.name}
                          onChange={(e) =>
                            updateCurrentScene({ name: e.target.value })
                          }
                          className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#9EA2AE]">
                          副标题
                        </label>
                        <input
                          type="text"
                          value={currentScene.subtitle}
                          onChange={(e) =>
                            updateCurrentScene({ subtitle: e.target.value })
                          }
                          className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                        <label className="flex items-center gap-2 text-xs text-[#F2EDE4]">
                          <input
                            type="checkbox"
                            checked={Boolean(currentScene.isMainScene)}
                            onChange={(e) => {
                              updateCurrentScene({
                                isMainScene: e.target.checked,
                              });
                              setPendingPortalPos(null);
                            }}
                          />
                          设为主场景平面图（仅可放置场景入口，进入子场景后方可新增线索）
                        </label>

                        {!currentScene.isMainScene && (
                          <div className="flex items-center gap-2">
                            <label className="text-xs text-[#9EA2AE]">
                              所属搜证轮次：
                            </label>
                            <select
                              value={currentScene.availableRound ?? 0}
                              onChange={(e) =>
                                updateCurrentScene({
                                  availableRound: Number(e.target.value) || 0,
                                })
                              }
                              className="rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                            >
                              <option value={0}>全部轮次</option>
                              {Array.from(
                                { length: draft.totalRounds },
                                (_, i) => i + 1
                              ).map((r) => (
                                <option key={r} value={r}>
                                  第 {r} 轮搜证
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs text-[#9EA2AE]">
                          场景环境描述
                        </label>
                        <textarea
                          rows={2}
                          value={currentScene.description}
                          onChange={(e) =>
                            updateCurrentScene({ description: e.target.value })
                          }
                          className="w-full rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-xs leading-relaxed text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <div className="mb-2 flex items-center justify-between">
                          <label className="text-xs text-[#9EA2AE]">
                            选择背景图（预设画廊或上传本地图片）
                          </label>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1 text-xs text-[#C8A25A] hover:text-[#D8B571]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            上传图片
                          </button>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleUploadSceneImage}
                            className="hidden"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                          {ARTWORK_GALLERY.map((art) => (
                            <button
                              key={art.id}
                              type="button"
                              onClick={() =>
                                updateCurrentScene({ imageUrl: art.url })
                              }
                              className={`overflow-hidden rounded border transition-colors ${
                                currentScene.imageUrl === art.url
                                  ? 'border-[#C8A25A]'
                                  : 'border-[#2A2F3D] opacity-75 hover:opacity-100'
                              }`}
                            >
                              <SafeImage
                                src={art.url}
                                alt={art.label}
                                className="h-12 w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Inspector: Portal Inspector (Main Scene) OR Clue Inspector (Sub-Scene) */}
              {currentScene?.isMainScene ? (
                <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-4">
                  <div className="flex items-center justify-between border-b border-[#2A2F3D] pb-3">
                    <h3 className="text-sm font-medium text-[#F2EDE4]">
                      场景入口属性
                    </h3>
                    {currentPortal && (
                      <button
                        onClick={() => {
                          updateDraft((prev) => ({
                            ...prev,
                            scenes: prev.scenes.map((sc) =>
                              sc.id === currentScene.id
                                ? {
                                    ...sc,
                                    portals: (sc.portals ?? []).filter(
                                      (p) => p.id !== currentPortal.id
                                    ),
                                  }
                                : sc
                            ),
                          }));
                          setSelectedPortalId('');
                        }}
                        className="text-xs text-[#F2B5B5] hover:underline"
                      >
                        删除入口
                      </button>
                    )}
                  </div>

                  {currentPortal ? (
                    <div className="space-y-3.5 text-xs">
                      <div>
                        <label className="mb-1 block text-[#9EA2AE]">
                          入口显示名称
                        </label>
                        <input
                          type="text"
                          value={currentPortal.label}
                          onChange={(e) =>
                            updateCurrentPortal({ label: e.target.value })
                          }
                          className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[#9EA2AE]">
                          跳转目标场景
                        </label>
                        <select
                          value={currentPortal.targetSceneId}
                          onChange={(e) => {
                            const nextTarget = subScenes.find(
                              (s) => s.id === e.target.value
                            );
                            updateCurrentPortal({
                              targetSceneId: e.target.value,
                              label: nextTarget?.name || currentPortal.label,
                            });
                          }}
                          className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2 py-2 text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        >
                          {subScenes.map((sc) => (
                            <option key={sc.id} value={sc.id}>
                              {sc.name}
                              {sc.availableRound && sc.availableRound > 0
                                ? `（第${sc.availableRound}轮）`
                                : '（全轮）'}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#9EA2AE] tabular-nums">
                        <span>入口坐标</span>
                        <span className="font-mono">
                          X: {currentPortal.x}% · Y: {currentPortal.y}%
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const target = draft.scenes.find(
                            (s) => s.id === currentPortal.targetSceneId
                          );
                          if (target) {
                            setSelectedSceneId(target.id);
                            setSelectedClueId(target.clues[0]?.id ?? '');
                            setPendingPortalPos(null);
                          }
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#C8A25A] px-3 py-2 text-xs font-medium text-[#0D0E12] hover:bg-[#D8B571]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        进入该场景编辑线索
                      </button>
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs leading-relaxed text-[#9EA2AE]">
                      主场景为场景平面图，不可直接添加线索点。点击左侧图片空白处新增场景入口，点击入口后可跳转至对应场景布设线索。
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-4">
                  <div className="flex items-center justify-between border-b border-[#2A2F3D] pb-3">
                    <h3 className="text-sm font-medium text-[#F2EDE4]">
                      线索点属性
                    </h3>
                    {currentClue && (
                      <button
                        onClick={() => {
                          if (!currentScene) return;
                          updateDraft((prev) => ({
                            ...prev,
                            scenes: prev.scenes.map((sc) =>
                              sc.id === currentScene.id
                                ? {
                                    ...sc,
                                    clues: sc.clues.filter(
                                      (c) => c.id !== currentClue.id
                                    ),
                                  }
                                : sc
                            ),
                          }));
                          setSelectedClueId('');
                        }}
                        className="text-xs text-[#F2B5B5] hover:underline"
                      >
                        删除线索
                      </button>
                    )}
                  </div>

                  {currentClue ? (
                    <div className="space-y-3.5 text-xs">
                      <div>
                        <label className="mb-1 block text-[#9EA2AE]">
                          线索标题
                        </label>
                        <input
                          type="text"
                          value={currentClue.title}
                          onChange={(e) =>
                            updateCurrentClue({ title: e.target.value })
                          }
                          className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-[#9EA2AE]">分类</label>
                          <select
                            value={currentClue.category}
                            onChange={(e) =>
                              updateCurrentClue({
                                category: e.target.value as ClueCategory,
                              })
                            }
                            className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2 py-2 text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                          >
                            {(['物证', '文书', '目击', '机关', '人物'] as const).map(
                              (cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[#9EA2AE]">
                            消耗行动点
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={5}
                            value={currentClue.cost}
                            onChange={(e) =>
                              updateCurrentClue({
                                cost: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 font-mono text-[#F2EDE4] tabular-nums focus:border-[#C8A25A] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#9EA2AE] tabular-nums">
                        <span>坐标位置</span>
                        <span className="font-mono">
                          X: {currentClue.x}% · Y: {currentClue.y}%
                        </span>
                      </div>

                      <div>
                        <label className="mb-1 block text-[#9EA2AE]">
                          搜证前外观提示
                        </label>
                        <input
                          type="text"
                          value={currentClue.summary}
                          onChange={(e) =>
                            updateCurrentClue({ summary: e.target.value })
                          }
                          className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[#9EA2AE]">
                          搜证后完整线索内容
                        </label>
                        <textarea
                          rows={3}
                          value={currentClue.detail}
                          onChange={(e) =>
                            updateCurrentClue({ detail: e.target.value })
                          }
                          className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 leading-relaxed text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                      </div>

                      {/* Clue Image Upload */}
                      <div className="space-y-2 border-t border-[#2A2F3D] pt-3">
                        <label className="block text-[#9EA2AE]">
                          线索图片（可选）
                        </label>
                        {currentClue.imageUrl && (
                          <div className="overflow-hidden rounded-lg border border-[#2A2F3D] bg-[#0D0E12]">
                            <SafeImage
                              src={currentClue.imageUrl}
                              alt={currentClue.title}
                              className="max-h-40 w-full object-contain bg-[#0A0B0E]"
                            />
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => clueImageInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#C8A25A]/60 bg-[#C8A25A]/12 px-3 py-1.5 text-xs text-[#C8A25A] transition-colors hover:bg-[#C8A25A]/20"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {currentClue.imageUrl ? '更换图片' : '上传图片'}
                          </button>
                          {currentClue.imageUrl && (
                            <button
                              type="button"
                              onClick={() => updateCurrentClue({ imageUrl: '' })}
                              className="rounded-md border border-[#3D4457] px-3 py-1.5 text-xs text-[#9EA2AE] transition-colors hover:border-[#B93838] hover:text-[#F2B5B5]"
                            >
                              移除图片
                            </button>
                          )}
                          <input
                            ref={clueImageInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleUploadClueImage}
                            className="hidden"
                          />
                        </div>
                        <p className="text-[11px] text-[#8D92A0]">
                          支持 PNG / JPG / WebP / GIF，大小不超过 2MB；玩家搜证后可点击放大查看。
                        </p>
                      </div>

                      {/* Force Public */}
                      <div className="border-t border-[#2A2F3D] pt-3">
                        <label className="flex items-center gap-2 text-[#F2EDE4]">
                          <input
                            type="checkbox"
                            checked={Boolean(currentClue.forcePublic)}
                            onChange={(e) =>
                              updateCurrentClue({ forcePublic: e.target.checked })
                            }
                          />
                          强制公开（搜证后直接公开至线索墙）
                        </label>
                      </div>

                      {/* Character Restriction (cannot collect clues tied to own character) */}
                      <div className="space-y-2 border-t border-[#2A2F3D] pt-3">
                        <div className="text-[#F2EDE4]">
                          人物区分角色（对应角色玩家不可获取此线索）
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {draft.characters.map((ch) => {
                            const restricted = Boolean(
                              currentClue.restrictedCharacterIds?.includes(ch.id)
                            );
                            return (
                              <label
                                key={ch.id}
                                className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] cursor-pointer ${
                                  restricted
                                    ? 'border-[#B93838]/60 bg-[#B93838]/15 text-[#F2B5B5]'
                                    : 'border-[#2A2F3D] bg-[#0D0E12] text-[#9EA2AE] hover:text-[#F2EDE4]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={restricted}
                                  onChange={(e) => {
                                    const nextSet = new Set(
                                      currentClue.restrictedCharacterIds ?? []
                                    );
                                    if (e.target.checked) {
                                      nextSet.add(ch.id);
                                    } else {
                                      nextSet.delete(ch.id);
                                    }
                                    updateCurrentClue({
                                      restrictedCharacterIds: Array.from(nextSet),
                                    });
                                  }}
                                />
                                {ch.name}
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Special Item / Prop Configuration */}
                      <div className="border-t border-[#2A2F3D] pt-3">
                        <label className="flex items-center gap-2 text-[#F2EDE4]">
                          <input
                            type="checkbox"
                            checked={Boolean(currentClue.isSpecialItem)}
                            onChange={(e) =>
                              updateCurrentClue({
                                isSpecialItem: e.target.checked,
                                ...(e.target.checked &&
                                !currentClue.itemUsablePhases?.length
                                  ? {
                                      itemUsablePhases: ['searching', 'discussion'],
                                    }
                                  : {}),
                              })
                            }
                          />
                          特殊物品/道具（可保留并在特定阶段对玩家使用）
                        </label>
                        {currentClue.isSpecialItem && (
                          <div className="mt-2.5 space-y-2 rounded-md border border-[#C8A25A]/35 bg-[#0D0E12] p-2.5">
                            {(draft.specialItems ?? []).length > 0 && (
                              <div>
                                <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                  引用基本信息中的道具模板（可选）
                                </label>
                                <select
                                  value={currentClue.itemTemplateId ?? ''}
                                  onChange={(e) => {
                                    const tplId = e.target.value;
                                    const tpl = draft.specialItems?.find(
                                      (it) => it.id === tplId
                                    );
                                    updateCurrentClue({
                                      itemTemplateId: tplId || undefined,
                                      ...(tpl
                                        ? {
                                            itemName: tpl.name,
                                            itemEffectLabel: tpl.effectLabel,
                                            itemDescription: tpl.description,
                                            itemUsablePhases: [...tpl.usablePhases],
                                            itemCanTargetSelf: tpl.canTargetSelf,
                                          }
                                        : {}),
                                    });
                                  }}
                                  className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                                >
                                  <option value="">自定义道具配置</option>
                                  {(draft.specialItems ?? []).map((it) => (
                                    <option key={it.id} value={it.id}>
                                      {it.name}（状态：已{it.effectLabel.replace(/^已/, '')}）
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                道具名称
                              </label>
                              <input
                                type="text"
                                value={currentClue.itemName ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({ itemName: e.target.value })
                                }
                                placeholder={currentClue.title || '例如：迷魂香'}
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                使用后隐藏标签（复盘时显示：状态：已
                                {(currentClue.itemEffectLabel || '标记').replace(/^已/, '')}
                                ）
                              </label>
                              <input
                                type="text"
                                value={currentClue.itemEffectLabel ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    itemEffectLabel: e.target.value,
                                  })
                                }
                                placeholder="例如：下毒 / 查验 / 麻醉"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                可使用阶段
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {(
                                  [
                                    { id: 'reading', label: '阅卷' },
                                    { id: 'searching', label: '搜证' },
                                    { id: 'discussion', label: '讨论' },
                                    { id: 'voting', label: '投票' },
                                  ] as Array<{ id: GamePhase; label: string }>
                                ).map((ph) => {
                                  const checked = Boolean(
                                    currentClue.itemUsablePhases?.includes(ph.id)
                                  );
                                  return (
                                    <label
                                      key={ph.id}
                                      className="inline-flex items-center gap-1 rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1 text-[11px] text-[#F2EDE4]"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          const nextSet = new Set<GamePhase>(
                                            currentClue.itemUsablePhases ?? []
                                          );
                                          if (e.target.checked) {
                                            nextSet.add(ph.id);
                                          } else {
                                            nextSet.delete(ph.id);
                                          }
                                          updateCurrentClue({
                                            itemUsablePhases: Array.from(nextSet),
                                          });
                                        }}
                                      />
                                      {ph.label}
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                            <label className="flex items-center gap-2 text-[11px] text-[#C5C7CF]">
                              <input
                                type="checkbox"
                                checked={Boolean(currentClue.itemCanTargetSelf)}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    itemCanTargetSelf: e.target.checked,
                                  })
                                }
                              />
                              允许对自己使用
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Secret / Conditional Clue */}
                      <div className="border-t border-[#2A2F3D] pt-3">
                        <label className="flex items-center gap-2 text-[#F2EDE4]">
                          <input
                            type="checkbox"
                            checked={Boolean(currentClue.isSecret)}
                            onChange={(e) =>
                              updateCurrentClue({ isSecret: e.target.checked })
                            }
                          />
                          秘密/特定线索（需满足条件方可获得）
                        </label>
                        {currentClue.isSecret && (
                          <div className="mt-2.5 space-y-2 rounded-md border border-[#2A2F3D] bg-[#0D0E12] p-2.5">
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                限定角色（可选）
                              </label>
                              <select
                                value={currentClue.requiredCharacterId ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    requiredCharacterId: e.target.value || undefined,
                                  })
                                }
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              >
                                <option value="">不限角色</option>
                                {draft.characters.map((ch) => (
                                  <option key={ch.id} value={ch.id}>
                                    {ch.name}（{ch.title}）
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                前置线索（可选，需先获得该线索）
                              </label>
                              <select
                                value={currentClue.requiredClueId ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    requiredClueId: e.target.value || undefined,
                                  })
                                }
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              >
                                <option value="">无前置线索</option>
                                {allClues
                                  .filter((c) => c.id !== currentClue.id)
                                  .map((c) => (
                                    <option key={c.id} value={c.id}>
                                      [{c.sceneName}] {c.title}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                未满足条件时的提示
                              </label>
                              <input
                                type="text"
                                value={currentClue.conditionHint ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    conditionHint: e.target.value,
                                  })
                                }
                                placeholder="例如：需特定身份或先发现关键信物"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Encrypted Clue */}
                      <div className="border-t border-[#2A2F3D] pt-3">
                        <label className="flex items-center gap-2 text-[#F2EDE4]">
                          <input
                            type="checkbox"
                            checked={Boolean(currentClue.isEncrypted)}
                            onChange={(e) =>
                              updateCurrentClue({ isEncrypted: e.target.checked })
                            }
                          />
                          加密线索（需输入正确答案/密码解锁）
                        </label>
                        {currentClue.isEncrypted && (
                          <div className="mt-2.5 space-y-2 rounded-md border border-[#2A2F3D] bg-[#0D0E12] p-2.5">
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                解密谜题 / 提示（玩家可见）
                              </label>
                              <input
                                type="text"
                                value={currentClue.encryptHint ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    encryptHint: e.target.value,
                                  })
                                }
                                placeholder="例如：书桌上怀表停在的时刻（4位数字）"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                正确答案 / 解锁密码（仅服务端校验）
                              </label>
                              <input
                                type="text"
                                value={currentClue.encryptAnswer ?? ''}
                                onChange={(e) =>
                                  updateCurrentClue({
                                    encryptAnswer: e.target.value,
                                  })
                                }
                                placeholder="例如：2130"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 font-mono text-xs text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="border-t border-[#2A2F3D] pt-3">
                        <label className="flex items-center gap-2 text-[#F2EDE4]">
                          <input
                            type="checkbox"
                            checked={currentClue.isDeep}
                            onChange={(e) =>
                              updateCurrentClue({ isDeep: e.target.checked })
                            }
                          />
                          支持进一步深入调查
                        </label>
                        {currentClue.isDeep && (
                          <textarea
                            rows={3}
                            value={currentClue.deepText ?? ''}
                            onChange={(e) =>
                              updateCurrentClue({ deepText: e.target.value })
                            }
                            placeholder="填写深入调查后解锁的隐藏细节…"
                            className="mt-2 w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 leading-relaxed text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[#9EA2AE]">
                      在左侧场景图上点击任意线索点进行编辑，或点击空白处创建新线索。
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* CHARACTERS EDITOR */}
          {activeTab === 'characters' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[260px_1fr]">
              <div className="space-y-2">
                {draft.characters.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => setSelectedCharId(ch.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left ${
                      ch.id === currentChar?.id
                        ? 'border-[#C8A25A] bg-[#C8A25A]/10'
                        : 'border-[#2A2F3D] bg-[#151820]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <CharacterAvatar
                        name={ch.name}
                        color={ch.avatarColor}
                        avatarUrl={ch.avatarUrl}
                        sizeClass="h-8 w-8"
                        textClass="text-xs"
                      />
                      <div>
                        <div className="text-sm text-[#F2EDE4]">{ch.name}</div>
                        <div className="text-[11px] text-[#9EA2AE]">
                          {ch.title}
                        </div>
                      </div>
                    </div>
                    {ch.isMurderer && (
                      <span className="text-[11px] text-[#F2B5B5]">凶</span>
                    )}
                  </button>
                ))}
                <button
                  onClick={() => {
                    const cid = `char-${Date.now().toString(36)}`;
                    const newChar: CharacterDef = {
                      id: cid,
                      name: `新角色${draft.characters.length + 1}`,
                      title: '神秘来客',
                      gender: '未知',
                      age: 28,
                      avatarColor:
                        PLAYER_COLORS[
                          draft.characters.length % PLAYER_COLORS.length
                        ],
                      publicBio: '公开人物简介。',
                      secretStory: '不为人知的秘密剧本。',
                      tasks: ['完成个人目标'],
                      timeline: [{ time: '21:00', event: '前往案发现场附近' }],
                      isMurderer: false,
                    };
                    updateDraft((prev) => ({
                      ...prev,
                      characters: [...prev.characters, newChar],
                    }));
                    setSelectedCharId(cid);
                  }}
                  className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[#3D4457] py-2 text-xs text-[#C8A25A] hover:border-[#C8A25A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增角色
                </button>
              </div>

              {currentChar && (
                <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                  {/* Character Avatar Upload */}
                  <div className="flex flex-wrap items-center gap-4 border-b border-[#2A2F3D] pb-4">
                    <CharacterAvatar
                      name={currentChar.name}
                      color={currentChar.avatarColor}
                      avatarUrl={currentChar.avatarUrl}
                      sizeClass="h-14 w-14"
                      textClass="text-lg"
                    />
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-[#F2EDE4]">
                        角色头像图片
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => avatarFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#C8A25A]/60 bg-[#C8A25A]/12 px-3 py-1.5 text-xs text-[#C8A25A] transition-colors hover:bg-[#C8A25A]/20"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {currentChar.avatarUrl ? '更换头像' : '上传头像'}
                        </button>
                        {currentChar.avatarUrl && (
                          <button
                            type="button"
                            onClick={() => updateCurrentChar({ avatarUrl: '' })}
                            className="rounded-md border border-[#3D4457] px-3 py-1.5 text-xs text-[#9EA2AE] transition-colors hover:border-[#B93838] hover:text-[#F2B5B5]"
                          >
                            移除头像
                          </button>
                        )}
                        <input
                          ref={avatarFileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleUploadCharAvatar}
                          className="hidden"
                        />
                      </div>
                      <p className="text-[11px] text-[#8D92A0]">
                        支持 PNG / JPG / WebP / GIF，大小不超过 2MB；未上传时显示默认文字徽章。
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs text-[#9EA2AE]">
                        角色姓名
                      </label>
                      <input
                        type="text"
                        value={currentChar.name}
                        onChange={(e) =>
                          updateCurrentChar({ name: e.target.value })
                        }
                        className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[#9EA2AE]">
                        身份头衔
                      </label>
                      <input
                        type="text"
                        value={currentChar.title}
                        onChange={(e) =>
                          updateCurrentChar({ title: e.target.value })
                        }
                        className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-sm text-[#F2EDE4]">
                        <input
                          type="checkbox"
                          checked={currentChar.isMurderer}
                          onChange={(e) =>
                            updateCurrentChar({ isMurderer: e.target.checked })
                          }
                        />
                        设为真凶角色
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      公开简介（候场选角时可见）
                    </label>
                    <textarea
                      rows={2}
                      value={currentChar.publicBio}
                      onChange={(e) =>
                        updateCurrentChar({ publicBio: e.target.value })
                      }
                      className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      绝密个人故事（仅该角色玩家可见 · 支持字体颜色、排版与分页）
                    </label>
                    <RichTextEditor
                      value={currentChar.secretStory}
                      onChange={(html) =>
                        updateCurrentChar({ secretStory: html })
                      }
                      minHeight={180}
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs text-[#9EA2AE]">
                        个人任务
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentChar({
                            tasks: [...currentChar.tasks, '新个人任务'],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs text-[#C8A25A] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        新增任务
                      </button>
                    </div>
                    {currentChar.tasks.length === 0 ? (
                      <p className="rounded border border-dashed border-[#2A2F3D] py-4 text-center text-xs text-[#8D92A0]">
                        暂未配置个人任务。
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {currentChar.tasks.map((taskText, tIdx) => (
                          <div
                            key={tIdx}
                            className="flex items-center gap-2 rounded border border-[#2A2F3D] bg-[#0D0E12] p-2"
                          >
                            <input
                              type="text"
                              value={taskText}
                              onChange={(e) => {
                                const nextTasks = [...currentChar.tasks];
                                nextTasks[tIdx] = e.target.value;
                                updateCurrentChar({ tasks: nextTasks });
                              }}
                              placeholder="输入任务内容…"
                              className="min-w-0 flex-1 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextTasks = currentChar.tasks.filter(
                                  (_, i) => i !== tIdx
                                );
                                updateCurrentChar({ tasks: nextTasks });
                              }}
                              className="text-xs text-[#9EA2AE] hover:text-[#F2B5B5]"
                            >
                              删除
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Personal Action Timeline Editor */}
                  <div className="space-y-2.5 border-t border-[#2A2F3D] pt-4">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs text-[#9EA2AE]">
                        个人行动时间线
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentChar({
                            timeline: [
                              ...currentChar.timeline,
                              { time: '20:00', event: '' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs text-[#C8A25A] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        新增时间节点
                      </button>
                    </div>
                    {currentChar.timeline.length === 0 ? (
                      <p className="rounded border border-dashed border-[#2A2F3D] py-4 text-center text-xs text-[#8D92A0]">
                        暂未配置个人行动时间线。
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {currentChar.timeline.map((entry, tIdx) => (
                          <div
                            key={tIdx}
                            className="flex flex-wrap items-center gap-2 rounded border border-[#2A2F3D] bg-[#0D0E12] p-2"
                          >
                            <input
                              type="text"
                              value={entry.time}
                              onChange={(e) => {
                                const nextTimeline = currentChar.timeline.map(
                                  (item, i) =>
                                    i === tIdx
                                      ? { ...item, time: e.target.value }
                                      : item
                                );
                                updateCurrentChar({ timeline: nextTimeline });
                              }}
                              placeholder="如 20:30"
                              className="w-24 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 font-mono text-xs text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={entry.event}
                              onChange={(e) => {
                                const nextTimeline = currentChar.timeline.map(
                                  (item, i) =>
                                    i === tIdx
                                      ? { ...item, event: e.target.value }
                                      : item
                                );
                                updateCurrentChar({ timeline: nextTimeline });
                              }}
                              placeholder="填写该时间点的个人行动…"
                              className="min-w-0 flex-1 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextTimeline = currentChar.timeline.filter(
                                  (_, i) => i !== tIdx
                                );
                                updateCurrentChar({ timeline: nextTimeline });
                              }}
                              className="text-xs text-[#9EA2AE] hover:text-[#F2B5B5]"
                            >
                              删除
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* META TAB */}
          {activeTab === 'meta' && (
            <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#9EA2AE]">
                    剧本名称
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, title: e.target.value }))
                    }
                    className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#9EA2AE]">
                    副标题
                  </label>
                  <input
                    type="text"
                    value={draft.subtitle}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, subtitle: e.target.value }))
                    }
                    className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#9EA2AE]">
                    题材风格
                  </label>
                  <input
                    type="text"
                    value={draft.genre}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, genre: e.target.value }))
                    }
                    className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      推理难度
                    </label>
                    <select
                      value={draft.difficulty}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          difficulty: e.target.value as DifficultyLevel,
                        }))
                      }
                      className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                    >
                      <option value="新手">新手</option>
                      <option value="进阶">进阶</option>
                      <option value="硬核">硬核</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      预计时长
                    </label>
                    <input
                      type="text"
                      value={draft.duration}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, duration: e.target.value }))
                      }
                      className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#9EA2AE]">
                  故事梗概（支持字体颜色、排版与分页）
                </label>
                <RichTextEditor
                  value={draft.synopsis}
                  onChange={(html) =>
                    updateDraft((p) => ({ ...p, synopsis: html }))
                  }
                  minHeight={130}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#9EA2AE]">
                    被害人姓名
                  </label>
                  <input
                    type="text"
                    value={draft.victimName}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, victimName: e.target.value }))
                    }
                    className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      每轮行动点
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={draft.apPerRound}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          apPerRound: Number(e.target.value) || 4,
                        }))
                      }
                      className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 font-mono text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      搜证轮次
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={draft.totalRounds}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          totalRounds: Number(e.target.value) || 2,
                        }))
                      }
                      className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 font-mono text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4">
                <div className="text-xs font-medium text-[#E7D3A5]">
                  对局规则设定
                </div>

                <label className="flex items-center gap-2 text-xs text-[#F2EDE4]">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.carryOverAp)}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        carryOverAp: e.target.checked,
                      }))
                    }
                  />
                  每轮行动点可保留至下轮搜证
                </label>

                <div className="space-y-2 border-t border-[#2A2F3D] pt-3">
                  <div className="text-xs text-[#C5C7CF]">
                    各轮搜证额外自动添加行动点
                    <span className="ml-2 text-[11px] text-[#8D92A0]">
                      （进入该轮时自动发放，房主不可在对局中手动增减）
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                    {Array.from(
                      { length: draft.totalRounds },
                      (_, i) => i + 1
                    ).map((roundNum) => {
                      const currentBonus =
                        draft.roundBonusAp?.find((e) => e.round === roundNum)
                          ?.amount ?? 0;
                      return (
                        <div
                          key={roundNum}
                          className="flex items-center justify-between gap-2 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs"
                        >
                          <span className="whitespace-nowrap text-[#9EA2AE]">
                            第 {roundNum} 轮
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-[#C8A25A]">+</span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={currentBonus}
                              onChange={(e) => {
                                const amount = Math.max(
                                  0,
                                  Math.min(10, Math.floor(Number(e.target.value) || 0))
                                );
                                updateDraft((p) => {
                                  const others = (p.roundBonusAp ?? []).filter(
                                    (entry) => entry.round !== roundNum
                                  );
                                  return {
                                    ...p,
                                    roundBonusAp:
                                      amount > 0
                                        ? [...others, { round: roundNum, amount }].sort(
                                            (a, b) => a.round - b.round
                                          )
                                        : others,
                                  };
                                });
                              }}
                              className="w-12 rounded border border-[#2A2F3D] bg-[#0D0E12] px-1.5 py-0.5 text-center font-mono text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[#2A2F3D] pt-3">
                  <div className="text-xs text-[#C5C7CF]">
                    禁止玩家私聊的搜证轮次
                    <span className="ml-2 text-[11px] text-[#8D92A0]">
                      （勾选的轮次在讨论阶段禁止私聊，未勾选的轮次允许）
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {Array.from(
                      { length: draft.totalRounds },
                      (_, i) => i + 1
                    ).map((roundNum) => {
                      const disabled = Boolean(
                        draft.privateChatDisabledRounds?.includes(roundNum)
                      );
                      return (
                        <label
                          key={roundNum}
                          className="inline-flex items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4]"
                        >
                          <input
                            type="checkbox"
                            checked={disabled}
                            onChange={(e) => {
                              updateDraft((p) => {
                                const prevSet = new Set(
                                  p.privateChatDisabledRounds ?? []
                                );
                                if (e.target.checked) {
                                  prevSet.add(roundNum);
                                } else {
                                  prevSet.delete(roundNum);
                                }
                                return {
                                  ...p,
                                  privateChatDisabledRounds: Array.from(
                                    prevSet
                                  ).sort((a, b) => a - b),
                                };
                              });
                            }}
                          />
                          第 {roundNum} 轮禁止私聊
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Special Items Toggle & Templates */}
                <div className="space-y-3 border-t border-[#2A2F3D] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-[#F2EDE4]">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.enableSpecialItems)}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            enableSpecialItems: e.target.checked,
                          }))
                        }
                      />
                      启用特殊物品/道具系统（可在线索点挂载，使用后为目标挂上隐藏状态标签）
                    </label>
                    {draft.enableSpecialItems && (
                      <button
                        type="button"
                        onClick={() => {
                          const newItem: SpecialItemDef = {
                            id: `item-${Date.now().toString(36)}`,
                            name: `道具 ${(draft.specialItems?.length ?? 0) + 1}`,
                            effectLabel: '标记',
                            description: '',
                            usablePhases: ['searching', 'discussion'],
                            canTargetSelf: false,
                          };
                          updateDraft((p) => ({
                            ...p,
                            specialItems: [...(p.specialItems ?? []), newItem],
                          }));
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[#C8A25A] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        新增道具模板
                      </button>
                    )}
                  </div>

                  {draft.enableSpecialItems && (
                    <div className="space-y-2">
                      {(draft.specialItems ?? []).length === 0 ? (
                        <p className="text-[11px] text-[#8D92A0]">
                          暂未添加道具模板。你也可直接在线索点中勾选「特殊物品/道具」并填写名称与效果。
                        </p>
                      ) : (
                        (draft.specialItems ?? []).map((it) => {
                          const updateItem = (patch: Partial<SpecialItemDef>) => {
                            updateDraft((p) => ({
                              ...p,
                              specialItems: (p.specialItems ?? []).map((x) =>
                                x.id === it.id ? { ...x, ...patch } : x
                              ),
                            }));
                          };
                          return (
                            <div
                              key={it.id}
                              className="space-y-2 rounded border border-[#2A2F3D] bg-[#151820] p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={it.name}
                                  onChange={(e) =>
                                    updateItem({ name: e.target.value })
                                  }
                                  placeholder="道具名称"
                                  className="min-w-[120px] flex-1 rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={it.effectLabel}
                                  onChange={(e) =>
                                    updateItem({ effectLabel: e.target.value })
                                  }
                                  placeholder="效果词（如：下毒）"
                                  className="w-32 rounded border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                                />
                                <span className="rounded bg-[#2A2F3D] px-2 py-1 text-[11px] text-[#E7D3A5]">
                                  状态：已{(it.effectLabel || '标记').replace(/^已/, '')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraft((p) => ({
                                      ...p,
                                      specialItems: (p.specialItems ?? []).filter(
                                        (x) => x.id !== it.id
                                      ),
                                    }))
                                  }
                                  className="text-[11px] text-[#F2B5B5] hover:underline"
                                >
                                  删除
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] text-[#9EA2AE]">
                                  可用阶段：
                                </span>
                                {(
                                  [
                                    { id: 'reading', label: '阅卷' },
                                    { id: 'searching', label: '搜证' },
                                    { id: 'discussion', label: '讨论' },
                                    { id: 'voting', label: '投票' },
                                  ] as Array<{ id: GamePhase; label: string }>
                                ).map((ph) => (
                                  <label
                                    key={ph.id}
                                    className="inline-flex items-center gap-1 text-[11px] text-[#C5C7CF]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={it.usablePhases.includes(ph.id)}
                                      onChange={(e) => {
                                        const next = new Set<GamePhase>(
                                          it.usablePhases
                                        );
                                        if (e.target.checked) next.add(ph.id);
                                        else next.delete(ph.id);
                                        updateItem({
                                          usablePhases: Array.from(next),
                                        });
                                      }}
                                    />
                                    {ph.label}
                                  </label>
                                ))}
                                <label className="ml-2 inline-flex items-center gap-1 text-[11px] text-[#C5C7CF]">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(it.canTargetSelf)}
                                    onChange={(e) =>
                                      updateItem({ canTargetSelf: e.target.checked })
                                    }
                                  />
                                  可对自己使用
                                </label>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#9EA2AE]">
                  案发简报
                </label>
                <textarea
                  rows={2}
                  value={draft.victimSummary}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      victimSummary: e.target.value,
                    }))
                  }
                  className="w-full rounded border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2 text-sm text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* TRUTH TAB */}
          {activeTab === 'truth' && (
            <div className="space-y-6">
              <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                <div>
                  <label className="mb-1 block text-xs text-[#9EA2AE]">
                    真相总述（投票复盘后全员可见 · 支持字体颜色、排版与分页）
                  </label>
                  <RichTextEditor
                    value={draft.truthSummary}
                    onChange={(html) =>
                      updateDraft((p) => ({ ...p, truthSummary: html }))
                    }
                    minHeight={160}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      作案动机
                    </label>
                    <RichTextEditor
                      value={draft.motiveDetail}
                      onChange={(html) =>
                        updateDraft((p) => ({
                          ...p,
                          motiveDetail: html,
                        }))
                      }
                      minHeight={110}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#9EA2AE]">
                      作案手法
                    </label>
                    <RichTextEditor
                      value={draft.methodDetail}
                      onChange={(html) =>
                        updateDraft((p) => ({
                          ...p,
                          methodDetail: html,
                        }))
                      }
                      minHeight={110}
                    />
                  </div>
                </div>
              </div>

              {/* Full Truth Timeline Editor */}
              <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2F3D] pb-3">
                  <div>
                    <h3 className="text-sm font-medium text-[#F2EDE4]">
                      完整真相时间线
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#9EA2AE]">
                      投票复盘后向全员揭晓案件关键时间节点。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        truthTimeline: [
                          ...p.truthTimeline,
                          { time: '20:30', event: '' },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#C8A25A] bg-[#C8A25A]/12 px-3 py-1.5 text-xs font-medium text-[#C8A25A] hover:bg-[#C8A25A]/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增时间节点
                  </button>
                </div>

                {draft.truthTimeline.length === 0 ? (
                  <p className="rounded border border-dashed border-[#2A2F3D] py-6 text-center text-xs text-[#8D92A0]">
                    暂未配置完整真相时间线。
                  </p>
                ) : (
                  <div className="space-y-2">
                    {draft.truthTimeline.map((entry, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-2 rounded border border-[#2A2F3D] bg-[#0D0E12] p-2.5"
                      >
                        <input
                          type="text"
                          value={entry.time}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              truthTimeline: p.truthTimeline.map((item, i) =>
                                i === idx ? { ...item, time: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="如 20:30"
                          className="w-24 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 font-mono text-xs text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={entry.event}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              truthTimeline: p.truthTimeline.map((item, i) =>
                                i === idx ? { ...item, event: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="填写案发或真相关键事件…"
                          className="min-w-0 flex-1 rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              truthTimeline: p.truthTimeline.filter(
                                (_, i) => i !== idx
                              ),
                            }))
                          }
                          className="text-xs text-[#9EA2AE] hover:text-[#F2B5B5]"
                        >
                          删除
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Review Questions Configuration */}
              <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2F3D] pb-3">
                  <div>
                    <h3 className="text-sm font-medium text-[#F2EDE4]">
                      真相提问设定
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#9EA2AE]">
                      玩家可在讨论/投票阶段填写答案，复盘时自动校验正确性、发放积分，并可作为多结局触发条件。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextQ: ReviewQuestionDef = {
                        id: `q-${Date.now().toString(36)}`,
                        prompt: `问题 ${(draft.reviewQuestions?.length ?? 0) + 1}`,
                        answer: '',
                        hint: '',
                        points: 10,
                      };
                      updateDraft((p) => ({
                        ...p,
                        reviewQuestions: [...(p.reviewQuestions ?? []), nextQ],
                      }));
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#C8A25A] bg-[#C8A25A]/12 px-3 py-1.5 text-xs font-medium text-[#C8A25A] hover:bg-[#C8A25A]/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增问题
                  </button>
                </div>

                {(draft.reviewQuestions ?? []).length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#9EA2AE]">
                    尚未配置真相提问。添加问题后，多结局可选择「正确回答问题」作为解锁条件。
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(draft.reviewQuestions ?? []).map((q, qIdx) => {
                      const updateQ = (patch: Partial<ReviewQuestionDef>) => {
                        updateDraft((p) => ({
                          ...p,
                          reviewQuestions: (p.reviewQuestions ?? []).map((item) =>
                            item.id === q.id ? { ...item, ...patch } : item
                          ),
                        }));
                      };
                      return (
                        <div
                          key={q.id}
                          className="space-y-2.5 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#E7D3A5]">
                              问题 #{qIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((p) => ({
                                  ...p,
                                  reviewQuestions: (
                                    p.reviewQuestions ?? []
                                  ).filter((item) => item.id !== q.id),
                                }))
                              }
                              className="text-[#F2B5B5] hover:underline"
                            >
                              删除问题
                            </button>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                              问题内容
                            </label>
                            <input
                              type="text"
                              value={q.prompt}
                              onChange={(e) =>
                                updateQ({ prompt: e.target.value })
                              }
                              placeholder="例如：凶手使用的真正凶器是什么？"
                              className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                            />
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_96px]">
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                正确答案（服务端校验，不向玩家提前暴露）
                              </label>
                              <input
                                type="text"
                                value={q.answer}
                                onChange={(e) =>
                                  updateQ({ answer: e.target.value })
                                }
                                placeholder="例如：银质烛台"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#E7D3A5] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                提示（可选）
                              </label>
                              <input
                                type="text"
                                value={q.hint ?? ''}
                                onChange={(e) => updateQ({ hint: e.target.value })}
                                placeholder="可选作答提示"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                奖励积分
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={q.points ?? 10}
                                onChange={(e) =>
                                  updateQ({
                                    points: Math.max(
                                      0,
                                      Math.min(100, Math.floor(Number(e.target.value) || 0))
                                    ),
                                  })
                                }
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-center font-mono text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Multi-Ending Configuration (No priority, no default fallback) */}
              <div className="space-y-4 rounded-xl border border-[#2A2F3D] bg-[#151820] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2F3D] pb-3">
                  <div>
                    <h3 className="text-sm font-medium text-[#F2EDE4]">
                      多结局设定
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#9EA2AE]">
                      无优先级与默认兜底；只要满足某结局的全部触发条件（AND），该结局即可解锁（可同时解锁多个结局）。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextEnding: EndingDef = {
                        id: `ending-${Date.now().toString(36)}`,
                        title: `结局 ${(draft.endings?.length ?? 0) + 1}`,
                        subtitle: '',
                        description: '在这里撰写该结局的剧情描述…',
                        conditions: [{ type: 'murderer_caught' }],
                      };
                      updateDraft((p) => ({
                        ...p,
                        endings: [...(p.endings ?? []), nextEnding],
                      }));
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#C8A25A] bg-[#C8A25A]/12 px-3 py-1.5 text-xs font-medium text-[#C8A25A] hover:bg-[#C8A25A]/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增结局
                  </button>
                </div>

                {(draft.endings ?? []).length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#9EA2AE]">
                    尚未配置多结局。点击右上角「新增结局」，满足条件的结局将在复盘时全部解锁。
                  </p>
                ) : (
                  <div className="space-y-4">
                    {(draft.endings ?? []).map((ending, eIdx) => {
                      const updateEnding = (patch: Partial<EndingDef>) => {
                        updateDraft((p) => ({
                          ...p,
                          endings: (p.endings ?? []).map((item) =>
                            item.id === ending.id ? { ...item, ...patch } : item
                          ),
                        }));
                      };
                      const updateCondition = (
                        cIdx: number,
                        patch: Partial<EndingCondition>
                      ) => {
                        const nextConds = ending.conditions.map((c, idx) =>
                          idx === cIdx ? { ...c, ...patch } : c
                        );
                        updateEnding({ conditions: nextConds });
                      };
                      return (
                        <div
                          key={ending.id}
                          className="space-y-3 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-medium text-[#E7D3A5]">
                              结局 #{eIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((p) => ({
                                  ...p,
                                  endings: (p.endings ?? []).filter(
                                    (item) => item.id !== ending.id
                                  ),
                                }))
                              }
                              className="inline-flex items-center gap-1 text-xs text-[#F2B5B5] hover:underline"
                            >
                              <Trash2 className="h-3 w-3" />
                              删除结局
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                结局标题
                              </label>
                              <input
                                type="text"
                                value={ending.title}
                                onChange={(e) =>
                                  updateEnding({ title: e.target.value })
                                }
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                                副标题（可选）
                              </label>
                              <input
                                type="text"
                                value={ending.subtitle ?? ''}
                                onChange={(e) =>
                                  updateEnding({ subtitle: e.target.value })
                                }
                                placeholder="例如：真结局 / 隐藏结局"
                                className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] text-[#9EA2AE]">
                              结局剧情描述
                            </label>
                            <textarea
                              rows={2}
                              value={ending.description}
                              onChange={(e) =>
                                updateEnding({ description: e.target.value })
                              }
                              className="w-full rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs leading-relaxed text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                            />
                          </div>

                          <div className="space-y-2 border-t border-[#2A2F3D] pt-3">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-[#9EA2AE]">
                                触发条件（全部满足时解锁此结局）
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateEnding({
                                    conditions: [
                                      ...ending.conditions,
                                      { type: 'murderer_caught' },
                                    ],
                                  })
                                }
                                className="inline-flex items-center gap-1 text-[11px] text-[#C8A25A] hover:underline"
                              >
                                <Plus className="h-3 w-3" />
                                添加条件
                              </button>
                            </div>

                            {ending.conditions.map((cond, cIdx) => {
                              const needsChar =
                                cond.type === 'vote_character' ||
                                cond.type === 'character_accused' ||
                                cond.type === 'character_alive' ||
                                cond.type === 'character_dead';
                              return (
                                <div
                                  key={cIdx}
                                  className="flex flex-wrap items-center gap-2"
                                >
                                  <select
                                    value={cond.type}
                                    onChange={(e) => {
                                      const nextType = e.target
                                        .value as EndingConditionType;
                                      updateCondition(cIdx, {
                                        type: nextType,
                                        characterId:
                                          nextType === 'vote_character' ||
                                          nextType === 'character_accused' ||
                                          nextType === 'character_alive' ||
                                          nextType === 'character_dead'
                                            ? draft.characters[0]?.id
                                            : undefined,
                                        minCount:
                                          nextType === 'correct_votes_min'
                                            ? 1
                                            : undefined,
                                        questionId:
                                          nextType === 'answer_question_correct'
                                            ? ''
                                            : undefined,
                                      });
                                    }}
                                    className="rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                                  >
                                    <option value="murderer_caught">
                                      真凶被投出（抓获）
                                    </option>
                                    <option value="murderer_escaped">
                                      真凶逃脱（未抓获/平票）
                                    </option>
                                    <option value="character_accused">
                                      该角色被指认为真凶
                                    </option>
                                    <option value="vote_character">
                                      指定角色得票最高
                                    </option>
                                    <option value="character_alive">
                                      指定角色存活
                                    </option>
                                    <option value="character_dead">
                                      指定角色死亡
                                    </option>
                                    <option value="correct_votes_min">
                                      投中真凶人数 ≥ N
                                    </option>
                                    <option value="answer_question_correct">
                                      正确回答问题
                                    </option>
                                  </select>

                                  {needsChar && (
                                    <select
                                      value={cond.characterId ?? ''}
                                      onChange={(e) =>
                                        updateCondition(cIdx, {
                                          characterId: e.target.value,
                                        })
                                      }
                                      className="rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                                    >
                                      <option value="">选择角色</option>
                                      {draft.characters.map((ch) => (
                                        <option key={ch.id} value={ch.id}>
                                          {ch.name}
                                          {ch.isMurderer ? '（真凶）' : ''}
                                        </option>
                                      ))}
                                    </select>
                                  )}

                                  {cond.type === 'correct_votes_min' && (
                                    <input
                                      type="number"
                                      min={1}
                                      max={12}
                                      value={cond.minCount ?? 1}
                                      onChange={(e) =>
                                        updateCondition(cIdx, {
                                          minCount: Math.max(
                                            1,
                                            Math.floor(Number(e.target.value) || 1)
                                          ),
                                        })
                                      }
                                      className="w-16 rounded border border-[#2A2F3D] bg-[#151820] px-2 py-1.5 font-mono text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                                    />
                                  )}

                                  {cond.type === 'answer_question_correct' && (
                                    <select
                                      value={cond.questionId ?? ''}
                                      onChange={(e) =>
                                        updateCondition(cIdx, {
                                          questionId: e.target.value,
                                        })
                                      }
                                      className="rounded border border-[#2A2F3D] bg-[#151820] px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#C8A25A] focus:outline-none"
                                    >
                                      <option value="">任意已配置问题</option>
                                      {(draft.reviewQuestions ?? []).map(
                                        (q, idx) => (
                                          <option key={q.id} value={q.id}>
                                            问题 #{idx + 1}：{q.prompt.slice(0, 16)}
                                          </option>
                                        )
                                      )}
                                    </select>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateEnding({
                                        conditions: ending.conditions.filter(
                                          (_, idx) => idx !== cIdx
                                        ),
                                      })
                                    }
                                    className="text-[11px] text-[#9EA2AE] hover:text-[#F2B5B5]"
                                  >
                                    移除
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
