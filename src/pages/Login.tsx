import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Lock, User, ArrowRight, AlertCircle, CheckCircle } from 'lucide-react';

export const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (res.ok) {
        setSuccess(true);
        // Small delay to show success state
        setTimeout(() => {
          navigate('/admin');
        }, 1000);
      } else {
        const data = await res.json();
        setError(res.status === 429 ? data.error : 'Невалидно потребителско име или парола');
      }
    } catch (err) {
      setError('Възникна грешка при свързване със сървъра');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-night flex items-center justify-center px-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md"
      >
        <div className="bg-surface backdrop-blur-2xl p-10 rounded-3xl border border-line shadow-2xl">
          <div className="text-center mb-10">
            <div className="inline-flex p-4 rounded-3xl bg-gradient-to-br from-indigo-500/20 to-cyan-500/20 border border-line mb-6">
              {success ? <CheckCircle className="text-green-400" size={32} /> : <Lock className="text-cyan" size={32} />}
            </div>
            <h1 className="font-display font-semibold text-3xl text-ink tracking-tight">
              {success ? 'Успешен вход!' : 'Вход в панела'}
            </h1>
            <p className="text-muted mt-2">
              {success ? 'Пренасочване към админ панела...' : 'Само за администратор'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted ml-1">Потребител</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-surface border border-line rounded-2xl py-4 pl-12 pr-4 text-ink focus:outline-none focus:border-cyan/50 transition-all"
                  placeholder="Въведете име..."
                  required
                  disabled={success}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-muted ml-1">Парола</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-surface border border-line rounded-2xl py-4 pl-12 pr-4 text-ink focus:outline-none focus:border-cyan/50 transition-all"
                  placeholder="Въведете парола..."
                  required
                  disabled={success}
                />
              </div>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 text-red-400 text-sm bg-red-400/10 p-4 rounded-2xl border border-red-400/20"
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </motion.div>
            )}

            <button
              type="submit"
              disabled={loading || success}
              className={`w-full font-bold py-4 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 group disabled:opacity-50 ${
                success 
                  ? 'bg-green-500 text-ink shadow-green-500/20' 
                  : 'bg-cyan hover:brightness-110 text-night shadow-cyan/20'
              }`}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : success ? (
                <CheckCircle size={18} />
              ) : (
                <>
                  <span>Вход</span>
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};
