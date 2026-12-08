import React, { useState, useEffect } from 'react';
import { X, LogIn, Lock, User, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import type { StudentContext } from '../services/geminiLiveService';
import { apiGateway } from '../services/apiGateway';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: StudentContext) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [savePassword, setSavePassword] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [statusStep, setStatusStep] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Pre-fill with saved credentials if existing
  useEffect(() => {
    if (isOpen) {
      const creds = apiGateway.getCredentials();
      if (creds) {
        setUsername(creds.username || '');
        if (creds.password) setPassword(creds.password);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      setStatusStep('Mengautentikasi ke 3 portal UAJY (Kuliah, SIKMA, SIAKAD)...');
      
      const loginOutcomes = await apiGateway.loginAll(username, password);

      if (!loginOutcomes.kuliah && !loginOutcomes.siakad && !loginOutcomes.sikma) {
        throw new Error(
          'Login gagal pada seluruh portal UAJY. Periksa kembali NPM dan Password SITAS Anda.'
        );
      }

      setStatusStep('Sinkronisasi mata kuliah dan tugas dari Kuliah Moodle API...');

      // Save credentials in browser storage if checked
      if (savePassword) {
        apiGateway.saveCredentials(username, password);
      }

      // Fetch real courses list from Kuliah API
      const coursesRes = await apiGateway.makeRequest<{
        total: number;
        courses: Array<{ id: number; fullName: string; shortName: string; courseUrl: string }>;
      }>('https://kuliah.uajy-api.exxo.top/courses/list', 'GET', undefined, 'kuliah');

      // Fetch upcoming tasks from Kuliah API
      const tasksRes = await apiGateway.makeRequest<{
        total: number;
        tasks: Array<{
          id: number;
          name: string;
          activityName?: string;
          dueTimestamp?: number;
          dueFormatted?: string;
        }>;
      }>('https://kuliah.uajy-api.exxo.top/courses/tasks', 'GET', undefined, 'kuliah');

      // Resolve student full name from the login response (data.fullName) across portals
      const siakadData = loginOutcomes.results.siakad as { data?: { fullName?: string } };
      const sikmaData = loginOutcomes.results.sikma as { data?: { fullName?: string } };
      const kuliahData = loginOutcomes.results.kuliah as { data?: { fullName?: string } };

      const resolvedName =
        loginOutcomes.fullName ||
        siakadData?.data?.fullName ||
        sikmaData?.data?.fullName ||
        kuliahData?.data?.fullName ||
        `Mahasiswa (${username})`;

      const mappedCourses = (coursesRes.data?.courses || []).map((c) => ({
        id: String(c.id),
        name: c.fullName,
        url: c.courseUrl,
      }));

      const mappedTasks = (tasksRes.data?.tasks || []).map((t) => ({
        name: t.activityName || t.name,
        due: t.dueTimestamp ? new Date(t.dueTimestamp * 1000).toLocaleString('id-ID') : 'Deadline segera',
        url: `https://kuliah.uajy.ac.id/mod/assign/view.php?id=${t.id}`,
      }));

      const studentUser: StudentContext = {
        fullName: resolvedName,
        username,
        role: 'Mahasiswa UAJY',
        courses: mappedCourses,
        tasks: mappedTasks,
      };

      onLoginSuccess(studentUser);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
      setStatusStep('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-soft-enter">
      <div
        data-tour="login-modal-card"
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-[#185ba8] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-white/10 text-amber-300">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm tracking-wide">Masuk Akun Mahasiswa UAJY</h2>
              <p className="text-[11px] text-blue-100/80">
                Kuliah, SIKMA, dan SIAKAD Terpadu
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

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          <div className="p-3 bg-blue-50/80 border border-blue-200/80 rounded-xl text-blue-900 text-xs flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
            <div>
              <span className="font-bold">Otentikasi Multi-Portal:</span>
              <p className="text-[11px] text-blue-700/90 mt-0.5">
                Kredensial disimpan aman di browser lokal Anda dan digunakan untuk mengakses API Kuliah, SIKMA, dan SIAKAD.
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NPM / Akun Mahasiswa (SITAS)
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan NPM Anda"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/30 focus:border-[#185ba8]"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kata Sandi (Password)
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kata sandi akun SITAS UAJY"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/30 focus:border-[#185ba8]"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="savePasswordCheckbox"
                checked={savePassword}
                onChange={(e) => setSavePassword(e.target.checked)}
                className="w-4 h-4 text-[#185ba8] rounded-sm border-slate-300 focus:ring-[#185ba8]"
              />
              <label htmlFor="savePasswordCheckbox" className="text-xs text-slate-600 select-none cursor-pointer">
                Simpan kredensial di browser untuk auto-login API
              </label>
            </div>

            {statusStep && (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2 text-[11px] text-slate-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#185ba8]" />
                <span>{statusStep}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-2.5 bg-[#185ba8] hover:bg-[#134885] disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi Akun...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Masuk ke 3 Portal UAJY</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LoginModal;
