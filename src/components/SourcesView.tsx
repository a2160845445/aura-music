import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { SourceInstanceConfig } from '../types/music';
import { api } from '../services/api';
import { usePlayer } from '../store/PlayerContext';

export const SourcesView: React.FC = () => {
  const {
    sources,
    schemas,
    hubSettings,
    updateHubSettings,
    setSources,
    showToast,
  } = usePlayer();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draftSettings, setDraftSettings] = useState<Record<string, Record<string, string>>>({});
  const [pingState, setPingState] = useState<
    Record<string, { loading?: boolean; ok?: boolean; latencyMs?: number; message?: string }>
  >({});

  // 新增自定义源表单
  const [adding, setAdding] = useState(false);
  const [newType, setNewType] = useState<SourceInstanceConfig['type']>('custom-json');
  const [newName, setNewName] = useState('');
  const [newBadge, setNewBadge] = useState('');
  const [newColor, setNewColor] = useState('#FA243C');
  const [newSettings, setNewSettings] = useState<Record<string, string>>({});

  const getSchema = (type: SourceInstanceConfig['type']) =>
    schemas.find((s) => s.type === type);

  const handleToggle = async (src: SourceInstanceConfig) => {
    try {
      const res = await api.updateSource(src.id, { enabled: !src.enabled });
      setSources(res.sources);
      showToast(`${src.name} 已${!src.enabled ? '启用' : '停用'}`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleExpand = (src: SourceInstanceConfig) => {
    if (expandedId === src.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(src.id);
    setDraftSettings((prev) => ({
      ...prev,
      [src.id]: { ...src.settings },
    }));
  };

  const handleSaveSettings = async (src: SourceInstanceConfig) => {
    try {
      const settings = draftSettings[src.id] || src.settings;
      const res = await api.updateSource(src.id, { settings });
      setSources(res.sources);
      showToast(`已保存「${src.name}」配置`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handlePing = async (src: SourceInstanceConfig) => {
    setPingState((prev) => ({ ...prev, [src.id]: { loading: true } }));
    try {
      const res = await api.pingSource(src.id);
      setPingState((prev) => ({ ...prev, [src.id]: { loading: false, ...res } }));
    } catch (err) {
      setPingState((prev) => ({
        ...prev,
        [src.id]: { loading: false, ok: false, latencyMs: 0, message: (err as Error).message },
      }));
    }
  };

  const handleDelete = async (src: SourceInstanceConfig) => {
    try {
      const res = await api.deleteSource(src.id);
      setSources(res.sources);
      showToast(`已删除音源「${src.name}」`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.addSource({
        type: newType,
        name: newName.trim() || undefined,
        badge: newBadge.trim() || undefined,
        color: newColor,
        enabled: true,
        settings: newSettings,
      });
      setSources(res.sources);
      setAdding(false);
      setNewName('');
      setNewBadge('');
      setNewSettings({});
      showToast(`已添加新音源「${res.source.name}」`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  return (
    <div className="px-4 sm:px-6 md:px-8 py-4 md:py-6 max-w-5xl mx-auto space-y-6 md:space-y-7">
      {/* 头部 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h1 className="text-[24px] sm:text-[32px] font-bold tracking-tight">音源与接口中心</h1>
          <p className="text-[13.5px] text-[var(--text-secondary)] mt-0.5">
            仅接入官方开放 API 与合法授权音源，支持一键启用/停用或接入你有权使用的自定义 HTTP JSON 接口
          </p>
        </div>
        <button
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13.5px] font-semibold shadow-sm transition-all active:scale-95 shrink-0"
        >
          <Plus size={16} />
          <span>添加音乐接口</span>
        </button>
      </div>

      {/* 智能聚合网关设置 */}
      <div className="rounded-2xl p-5 bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-[var(--accent)]" />
            <h2 className="text-[16px] font-bold">聚合搜索策略</h2>
          </div>
          <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
            合法开放音源聚合
          </span>
        </div>

        <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] cursor-pointer">
          <div>
            <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              跨音源搜索结果自动去重
            </div>
            <div className="text-[12px] text-[var(--text-secondary)] mt-0.5">
              在「全部音源」下按歌名与主歌手合并重复曲目，优先保留完整开放播放源与高清封面
            </div>
          </div>
          <input
            type="checkbox"
            checked={hubSettings.deduplicateSearch}
            onChange={(e) => void updateHubSettings({ deduplicateSearch: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[var(--accent)]"
          />
        </label>
      </div>

      {/* 新增自定义音源表单 */}
      {adding && (
        <form
          onSubmit={handleAddSource}
          className="rounded-2xl p-6 bg-[var(--bg-card)] border border-[var(--accent)]/40 shadow-lg space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-bold">接入新的音乐接口</h2>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              取消
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                协议适配器类型
              </label>
              <select
                value={newType}
                onChange={(e) => {
                  setNewType(e.target.value as SourceInstanceConfig['type']);
                  setNewSettings({});
                }}
                className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
              >
                <option value="custom-json">自定义 HTTP JSON 接口</option>
                <option value="audius">Audius 独立音乐（开放 API）</option>
                <option value="internet-archive">Internet Archive 开放音频</option>
                <option value="radio-browser">Radio Browser 全球开放电台</option>
                <option value="itunes">Apple / iTunes 官方 30 秒试听</option>
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                显示名称
              </label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：我的私有音乐库"
                className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
              />
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                  短徽章
                </label>
                <input
                  value={newBadge}
                  onChange={(e) => setNewBadge(e.target.value)}
                  placeholder="如：私有库"
                  className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                  标识色
                </label>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="h-[38px] w-12 rounded-lg border border-[var(--border-hairline)] bg-transparent cursor-pointer"
                />
              </div>
            </div>
          </div>

          {getSchema(newType)?.configSchema.map((field) => (
            <div key={field.key}>
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                {field.label}
              </label>
              {field.type === 'select' ? (
                <select
                  value={newSettings[field.key] ?? field.defaultValue ?? ''}
                  onChange={(e) =>
                    setNewSettings((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                >
                  {field.options?.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type === 'password' ? 'password' : 'text'}
                  value={newSettings[field.key] ?? field.defaultValue ?? ''}
                  onChange={(e) =>
                    setNewSettings((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  placeholder={field.placeholder}
                  className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                />
              )}
              {field.description && (
                <p className="text-[11.5px] text-[var(--text-tertiary)] mt-1">{field.description}</p>
              )}
            </div>
          ))}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-semibold"
            >
              <Save size={14} />
              <span>保存并启用</span>
            </button>
          </div>
        </form>
      )}

      {/* 音源列表 */}
      <div className="space-y-3">
        {sources.map((src) => {
          const schema = getSchema(src.type);
          const expanded = expandedId === src.id;
          const ping = pingState[src.id];
          const hasConfigFields = Boolean(schema?.configSchema?.length);

          return (
            <div
              key={src.id}
              className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-sm overflow-hidden transition-all"
            >
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-[11px] font-bold shrink-0 shadow-sm"
                    style={{ backgroundColor: src.color }}
                  >
                    {src.badge.slice(0, 4)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[15px] font-bold text-[var(--text-primary)]">
                        {src.name}
                      </h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                        {src.type}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      {src.description}
                    </p>
                    {ping && !ping.loading && (
                      <div
                        className={`inline-flex items-center gap-1.5 mt-2 text-[12px] font-medium ${
                          ping.ok ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {ping.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                        <span>
                          {ping.message}
                          {ping.ok && ping.latencyMs ? ` (${ping.latencyMs}ms)` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    onClick={() => void handlePing(src)}
                    disabled={ping?.loading}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors disabled:opacity-60"
                  >
                    {ping?.loading ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Activity size={13} />
                    )}
                    <span>测速</span>
                  </button>

                  {hasConfigFields && (
                    <button
                      onClick={() => handleExpand(src)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors"
                    >
                      <span>配置</span>
                      {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}

                  {!src.builtin && (
                    <button
                      onClick={() => void handleDelete(src)}
                      className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      title="删除音源"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}

                  <button
                    onClick={() => void handleToggle(src)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      src.enabled ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                    }`}
                    title={src.enabled ? '停用此音源' : '启用此音源'}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        src.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {expanded && hasConfigFields && (
                <div className="px-5 pb-5 pt-3 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 space-y-3">
                  {schema?.configSchema.map((field) => {
                    const val =
                      draftSettings[src.id]?.[field.key] ??
                      src.settings?.[field.key] ??
                      field.defaultValue ??
                      '';
                    return (
                      <div key={field.key}>
                        <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                          {field.label}
                        </label>
                        {field.type === 'select' ? (
                          <select
                            value={val}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                [src.id]: { ...(prev[src.id] || src.settings), [field.key]: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                          >
                            {field.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={field.type === 'password' ? 'password' : 'text'}
                            value={val}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                [src.id]: { ...(prev[src.id] || src.settings), [field.key]: e.target.value },
                              }))
                            }
                            placeholder={field.placeholder}
                            className="w-full px-3 py-2 rounded-lg text-[13px] bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                          />
                        )}
                        {field.description && (
                          <p className="text-[11.5px] text-[var(--text-tertiary)] mt-1">
                            {field.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                  <div className="flex justify-end pt-1">
                    <button
                      onClick={() => void handleSaveSettings(src)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-semibold"
                    >
                      <Save size={13} />
                      <span>保存配置</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 开发者合规扩展提示 */}
      <div className="rounded-2xl p-4 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-start gap-3 text-[12.5px] text-[var(--text-secondary)]">
        <Code2 size={17} className="text-[var(--accent)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          所有内置音源均基于官方开放 API 或公有领域/CC 授权目录。接入「自定义 HTTP JSON 接口」时，请确保仅对接您拥有合法访问权限的服务，并遵守对应服务条款。
        </p>
      </div>
    </div>
  );
};
