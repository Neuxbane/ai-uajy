import React, { useState, useEffect } from 'react';
import {
  X,
  Layers,
  Plus,
  Trash2,
  Edit2,
  AlertCircle,
  Power,
  Sparkles,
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
  const [editingEndpointId, setEditingEndpointId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editUrl, setEditUrl] = useState<string>('');
  const [endpointStatusMsg, setEndpointStatusMsg] = useState<string | null>(null);

  const loadEndpoints = () => {
    const eps = apiGateway.getMcpEndpoints();
    setEndpoints(eps);
  };

  useEffect(() => {
    if (isOpen) {
      loadEndpoints();
      setIsAddingEndpoint(false);
      setEditingEndpointId(null);
      setEndpointStatusMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Toggle Endpoint Active/Inactive
  const handleToggleEndpoint = (ep: McpEndpointConfig) => {
    const updated = apiGateway.toggleMcpEndpoint(ep.id, !ep.enabled);
    setEndpoints([...updated]);
  };

  // Add Custom Endpoint
  const handleAddCustomEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEndpointName.trim() || !newEndpointUrl.trim()) return;

    setEndpointStatusMsg('Menganalisis skema OpenAPI/Swagger endpoint...');
    try {
      const added = await apiGateway.addMcpEndpoint({
        name: newEndpointName.trim(),
        url: newEndpointUrl.trim(),
      });
      setEndpoints(apiGateway.getMcpEndpoints());
      setIsAddingEndpoint(false);
      setNewEndpointName('');
      setNewEndpointUrl('');
      setEndpointStatusMsg(`Endpoint "${added.name}" berhasil dianalisis dan diaktifkan.`);
      setTimeout(() => setEndpointStatusMsg(null), 3000);
    } catch (err) {
      setEndpointStatusMsg('Gagal menambahkan endpoint: ' + String(err));
    }
  };

  // Save Edit Endpoint
  const handleSaveEdit = async (id: string) => {
    if (!editName.trim() || !editUrl.trim()) return;
    setEndpointStatusMsg('Memperbarui endpoint...');
    try {
      await apiGateway.updateMcpEndpoint(id, { name: editName.trim(), url: editUrl.trim() });
      setEndpoints(apiGateway.getMcpEndpoints());
      setEditingEndpointId(null);
      setEndpointStatusMsg('Endpoint berhasil diperbarui.');
      setTimeout(() => setEndpointStatusMsg(null), 3000);
    } catch (err) {
      setEndpointStatusMsg('Gagal memperbarui: ' + String(err));
    }
  };

  // Delete Custom Endpoint
  const handleDeleteEndpoint = (id: string, name: string) => {
    if (!confirm(`Hapus custom endpoint "${name}"?`)) return;
    const updated = apiGateway.deleteMcpEndpoint(id);
    setEndpoints([...updated]);
  };

  const activeCount = endpoints.filter((e) => e.enabled).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-tour="mcp-modal-card"
        className="bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22)] w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh] animate-soft-enter"
      >
        {/* Modal Header */}
        <div className="bg-[#185ba8] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-amber-300">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm tracking-wide">Integrasi & Alat MCP</h2>
              <p className="text-[11px] text-blue-100/80">
                Model Context Protocol: Hubungkan portal UAJY & API kustom ke AI
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-blue-200 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Daftar MCP Endpoints ({activeCount}/{endpoints.length} Aktif)
              </h3>
              <p className="text-[11px] text-slate-500">
                Endpoint yang aktif akan diekspos secara otomatis sebagai tools ke Gemini AI.
              </p>
            </div>

            <button
              onClick={() => setIsAddingEndpoint(!isAddingEndpoint)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#185ba8] hover:bg-[#134885] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Endpoint
            </button>
          </div>

          {endpointStatusMsg && (
            <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-blue-600" />
              <span>{endpointStatusMsg}</span>
            </div>
          )}

          {/* Add Custom Endpoint Form */}
          {isAddingEndpoint && (
            <form
              onSubmit={handleAddCustomEndpoint}
              className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 animate-in fade-in"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                <span>Tambah Custom MCP Endpoint</span>
              </div>
              <input
                type="text"
                required
                placeholder="Nama Layanan (contoh: Library API)"
                value={newEndpointName}
                onChange={(e) => setNewEndpointName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#185ba8]"
              />
              <input
                type="url"
                required
                placeholder="https://api.example.com?nxp"
                value={newEndpointUrl}
                onChange={(e) => setNewEndpointUrl(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#185ba8]"
              />
              <p className="text-[10px] text-slate-400">
                Sistem akan membaca skema OpenAPI/Swagger `?nxp` dan mendeteksi fungsi tools secara otomatis.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsAddingEndpoint(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#185ba8] hover:bg-[#134885] text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Simpan & Analisis
                </button>
              </div>
            </form>
          )}

          {/* Endpoints List */}
          <div className="space-y-3">
            {endpoints.map((ep) => {
              const isEditing = editingEndpointId === ep.id;

              return (
                <div
                  key={ep.id}
                  className={`p-4 rounded-2xl border transition-all ${
                    ep.enabled
                      ? 'bg-white border-slate-200 shadow-xs'
                      : 'bg-slate-50/80 border-slate-200 opacity-60'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-1 text-xs border border-slate-300 rounded-lg"
                      />
                      <input
                        type="url"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        className="w-full px-3 py-1 text-xs border border-slate-300 rounded-lg"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setEditingEndpointId(null)}
                          className="px-3 py-1 text-xs text-slate-600 rounded-lg cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          onClick={() => handleSaveEdit(ep.id)}
                          className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              ep.enabled ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                          <h5 className="text-xs font-bold text-slate-900 truncate">
                            {ep.name}
                          </h5>
                          {ep.isBuiltIn ? (
                            <span className="text-[10px] bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded-md">
                              Default UAJY
                            </span>
                          ) : (
                            <span className="text-[10px] bg-purple-50 text-purple-700 font-semibold px-2 py-0.5 rounded-md">
                              Custom MCP
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {ep.description}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {ep.schemaUrl || ep.baseUrl}
                        </p>
                      </div>

                      {/* Controls */}
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Custom Endpoint Edit & Delete */}
                        {!ep.isBuiltIn && (
                          <>
                            <button
                              onClick={() => {
                                setEditingEndpointId(ep.id);
                                setEditName(ep.name);
                                setEditUrl(ep.schemaUrl || ep.baseUrl);
                              }}
                              title="Edit Endpoint"
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteEndpoint(ep.id, ep.name)}
                              title="Hapus Endpoint"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {/* Power Toggle Button */}
                        <button
                          onClick={() => handleToggleEndpoint(ep)}
                          title={ep.enabled ? 'Nonaktifkan Endpoint' : 'Aktifkan Endpoint'}
                          className={`p-2 rounded-xl transition-all cursor-pointer ${
                            ep.enabled
                              ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};

export default McpModal;
