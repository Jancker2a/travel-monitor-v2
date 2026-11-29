import React, { useState } from "react";
import { Lock, Mail, User, Send, AlertCircle, Loader2, CheckCircle2 } from "lucide-react";
import { loginUser, registerUser } from "../services/api";
import { UserProfile } from "../types";
import { ResponsiveModal } from "./common/ResponsiveModal";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: UserProfile) => void;
  initialMode?: "login" | "register";
  reasonMessage?: string | null;
  hasAdmin?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  initialMode = "login",
  reasonMessage,
  hasAdmin = true,
}) => {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsLoading(true);

    try {
      if (mode === "login") {
        const res = await loginUser({ email, password });
        setSuccessMsg("Успешный вход!");
        setTimeout(() => {
          onAuthSuccess(res.user);
          onClose();
        }, 400);
      } else {
        const res = await registerUser({
          email,
          password,
          full_name: fullName.trim() || undefined,
          telegram_chat_id: telegramChatId.trim() || undefined,
        });
        setSuccessMsg("Аккаунт успешно создан!");
        setTimeout(() => {
          onAuthSuccess(res.user);
          onClose();
        }, 500);
      }
    } catch (err: any) {
      setError(err.message || "Произошла ошибка при авторизации");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === "login" ? "Вход в аккаунт" : "Создание аккаунта"}
      subtitle={
        mode === "login"
          ? "Управляйте персональными мониторингами и алертами"
          : "Отслеживайте любые поисковые запросы и ссылки с Fly.pl"
      }
      maxWidthClass="sm:max-w-md"
      bodyClassName="px-4 py-4 sm:px-6 sm:py-5 space-y-4"
    >
      {/* Mode Switcher Tabs */}
      <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-2xl">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            mode === "login"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Вход
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            mode === "register"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Регистрация
        </button>
      </div>

      {/* Action Reason Banner */}
      {reasonMessage && (
        <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2.5">
          <span className="text-base shrink-0">🔒</span>
          <div className="font-semibold leading-relaxed">{reasonMessage}</div>
        </div>
      )}

      {/* Admin Setup Banner if system has no admin yet */}
      {!hasAdmin && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
          <span className="text-base shrink-0">👑</span>
          <div>
            <div className="font-bold text-amber-950 mb-0.5">Инициализация Администратора</div>
            <div className="text-amber-800 leading-relaxed text-[11.5px]">
              В системе ещё не назначен Администратор. Зарегистрируйтесь, чтобы закрепить за собой статус Администратора и получить эксклюзивный доступ ко всем каноническим радарам.
            </div>
          </div>
        </div>
      )}

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === "register" && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Ваше имя
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Иван Петров"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Email <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="traveler@example.com"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Пароль <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="•••••••• (минимум 8 символов)"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>
        </div>

        {mode === "register" && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
              <span>Telegram Chat ID</span>
              <span className="text-[11px] font-semibold text-slate-400">Опционально</span>
            </label>
            <div className="relative">
              <Send className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="ID из @userinfobot для алертов"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full min-h-[44px] py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-black text-sm tracking-tight shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : mode === "login" ? (
            "Войти в систему"
          ) : (
            "Зарегистрироваться"
          )}
        </button>
      </form>
    </ResponsiveModal>
  );
};

