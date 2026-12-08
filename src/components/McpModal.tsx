import React, { useState, useEffect } from 'react';
import {
  X,
  Layers,
  Plus,
  Trash2,
  Edit2,
  AlertCircle,
  Power,
  RotateCcw,
  Check,
} from 'lucide-react';
import { apiGateway, type McpEndpointConfig } from '../services/apiGateway';

interface McpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const McpModal: React.FC<McpModalProps> = ({ isOpen, onClose }) => {
  const [endpoints, setEndpoints] = useState<McpEndpointConfig[]>([]);
  const [isAddingEndpoint, setIsAddingEndpoint] = useState<boolean>(false);
  const [newEndpointName, setNewEndpointName] = useState<string>('');
  const [newEndpointUrl, setNewEndpointUrl] = useState<string>('');
  const [newEndpointDesc, setNewEndpointDesc] = useState<string>('');
  const [editingEndpointId, setEditingEndpointId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editUrl, setEditUrl] = useState<string>('');
  const [editDesc, setEditDesc] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [endpointStatusMsg, setEndpointStatusMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setEndpoints(apiGateway.getMcpEndpoints());
    setIsAddingEndpoint(false);
    setEditingEndpointId(null);
    setConfirmDeleteId(null);
    setEndpointStatusMsg(null);

    apiGateway.syncDefaultEndpointsFromServer(false).then((synced) => {
      if (active) setEndpoints([...synced]);
    });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleEndpoint = (ep: McpEndpointConfig) => {
    const updated = apiGateway.toggleMcpEndpoint(ep.id, !ep.enabled);
    setEndpoints([...updated]);
  };

  const handleAddEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEndpointName.trim() || !newEndpointUrl.trim()) return;

    setIsBusy(true);
    setEndpointStatusMsg('Menganalisis endpoint MCP / OpenAPI...');
    try {
      const added = await apiGateway.addMcpEndpoint({
        name: newEndpointName.trim(),
        url: newEndpointUrl.trim(),
        description: newEndpointDesc.trim() || undefined,
      });
      setEndpoints(apiGateway.getMcpEndpoints());
      setIsAddingEndpoint(false);
      setNewEndpointName('');
      setNewEndpointUrl('');
      setNewEndpointDesc('');
      const toolInfo =
        typeof added.discoveredToolsCount === 'number'
          ? ` (${added.discoveredToolsCount} tool terdeteksi)`
          : '';
      setEndpointStatusMsg(`Endpoint "${added.name}" berhasil ditambahkan${toolInfo}.`);
      setTimeout(() => setEndpointStatusMsg(null), 3500);
    } catch (err) {
      setEndpointStatusMsg('Gagal menambahkan endpoint: ' + String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim() || !editUrl.trim()) return;
    setIsBusy(true);
    setEndpointStatusMsg('Memperbarui endpoint MCP...');
    try {
      await apiGateway.updateMcpEndpoint(id, {
        name: editName.trim(),
        url: editUrl.trim(),
        description: editDesc.trim(),
      });
      setEndpoints(apiGateway.getMcpEndpoints());
      setEditingEndpointId(null);
      setEndpointStatusMsg('Endpoint berhasil diperbarui.');
      setTimeout(() => setEndpointStatusMsg(null), 3000);
    } catch (err) {
      setEndpointStatusMsg('Gagal memperbarui: ' + String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = (id: string) => {
    const updated = apiGateway.deleteMcpEndpoint(id);
    setEndpoints([...updated]);
    setConfirmDeleteId(null);
    setEndpointStatusMsg('Endpoint dihapus dari daftar MCP.');
    setTimeout(() => setEndpointStatusMsg(null), 2500);
  };

  const handleResetDefaults = async () => {
    setIsBusy(true);
    setEndpointStatusMsg('Memuat ulang daftar default MCP dari konfigurasi server...');
    try {
      const restored = await apiGateway.syncDefaultEndpointsFromServer(true);
      setEndpoints([...restored]);
      setEditingEndpointId(null);
      setConfirmDeleteId(null);
      setEndpointStatusMsg('Daftar MCP dikembalikan ke konfigurasi default server.');
      setTimeout(() => setEndpointStatusMsg(null), 3000);
    } finally {
      setIsBusy(false);
    }
  };

  const activeCount = endpoints.filter((e) => e.enabled).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-tour="mcp-modal-card"
        className="bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22)] w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh] animate-soft-enter"
      >
        {/* Soft Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#185ba8]/[0.08] text-[#185ba8] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-[15px] text-slate-900 tracking-tight">
                Daftar Server MCP &amp; Alat
              </h2>
              <p className="text-xs text-slate-500">
                Kelola endpoint MCP secara agnostik—tambah, ubah URL, aktifkan, atau hapus kapan saja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel MCP"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 min-h-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-800 tabular-nums">
                MCP Endpoints ({activeCount}/{endpoints.length} Aktif)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Seluruh endpoint aktif otomatis dipindai sebagai tools untuk Gemini Live.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleResetDefaults}
                title="Muat ulang daftar default dari konfigurasi server (MCP_SERVERS)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100/80 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Default Server</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAddingEndpoint(!isAddingEndpoint)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#185ba8] hover:bg-[#134a8a] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah MCP</span>
              </button>
            </div>
          </div>

          {endpointStatusMsg && (
            <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 text-slate-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#185ba8]" />
              <span>{endpointStatusMsg}</span>
            </div>
          )}

          {/* Add Agnostic MCP Endpoint Form */}
          {isAddingEndpoint && (
            <form
              onSubmit={handleAddEndpoint}
              className="p-4 bg-slate-50/90 border border-slate-200/80 rounded-2xl space-y-2.5"
            >
              <p className="text-xs font-semibold text-slate-800">Tambah Endpoint MCP Baru</p>
              <input
                type="text"
                required
                placeholder="Nama Layanan (contoh: Kuliah MCP atau Library API)"
                value={newEndpointName}
                onChange={(e) => setNewEndpointName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
              />
              <input
                type="url"
                required
                placeholder="https://server-mcp-anda.example.com/mcp"
                value={newEndpointUrl}
                onChange={(e) => setNewEndpointUrl(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
              />
              <input
                type="text"
                placeholder="Deskripsi singkat (opsional)"
                value={newEndpointDesc}
                onChange={(e) => setNewEndpointDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
              />
              <p className="text-[11px] text-slate-500">
                Mendukung protokol standar MCP Streamable HTTP (<span className="font-mono">/mcp</span>) maupun skema <span className="font-mono">?nxp</span>.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsAddingEndpoint(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-1.5 bg-[#185ba8] hover:bg-[#134a8a] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isBusy ? 'Menyimpan...' : 'Simpan & Analisis'}
                </button>
              </div>
            </form>
          )}

          {/* Agnostic Endpoints List */}
          {endpoints.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60">
              <p className="text-xs font-semibold text-slate-700">Belum ada server MCP terdaftar</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Klik &ldquo;Tambah MCP&rdquo; untuk mendaftarkan URL server MCP apa pun, atau klik &ldquo;Default Server&rdquo;.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {endpoints.map((ep) => {
                const isEditing = editingEndpointId === ep.id;
                const isConfirmingDelete = confirmDeleteId === ep.id;

                return (
                  <div
                    key={ep.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      ep.enabled
                        ? 'bg-white border-slate-200/85'
                        : 'bg-slate-50/75 border-slate-200/60 opacity-65'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Nama layanan"
                          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
                        />
                        <input
                          type="url"
                          value={editUrl}
                          onChange={(e) => setEditUrl(e.target.value)}
                          placeholder="URL endpoint MCP"
                          className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Deskripsi singkat"
                          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingEndpointId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveEdit(ep.id)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-[#185ba8] hover:bg-[#134a8a] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Simpan</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <h5 className="text-xs font-semibold text-slate-900 truncate">
                              {ep.name}
                            </h5>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                ep.enabled ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {ep.enabled ? 'Aktif' : 'Nonaktif'}
                            </span>
                            {typeof ep.discoveredToolsCount === 'number' && (
                              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                · {ep.discoveredToolsCount} tools
                              </span>
                            )}
                          </div>
                          {ep.description && (
                            <p className="text-[11px] text-slate-500 line-clamp-1">
                              {ep.description}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 font-mono truncate">
                            {ep.schemaUrl || ep.baseUrl}
                          </p>
                        </div>

                        {/* Controls: All endpoints are agnostic (edit, delete, toggle) */}
                        <div className="flex items-center gap-1 shrink-0">
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(ep.id)}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setEditingEndpointId(ep.id);
                                  setEditName(ep.name);
                                  setEditUrl(ep.schemaUrl || ep.baseUrl);
                                  setEditDesc(ep.description || '');
                                }}
                                title="Ubah Endpoint"
                                aria-label={`Ubah ${ep.name}`}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(ep.id)}
                                title="Hapus Endpoint"
                                aria-label={`Hapus ${ep.name}`}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleEndpoint(ep)}
                                title={ep.enabled ? 'Nonaktifkan Endpoint' : 'Aktifkan Endpoint'}
                                aria-label={ep.enabled ? `Nonaktifkan ${ep.name}` : `Aktifkan ${ep.name}`}
                                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                                  ep.enabled
                                    ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                                    : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50/80 border-t border-slate-100 px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500 truncate">
            Konfigurasi server opsional: <code className="font-mono text-slate-700">MCP_SERVERS</code>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#185ba8] hover:bg-[#134a8a] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};

export default McpModal;
