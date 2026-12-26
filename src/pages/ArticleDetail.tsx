import { articleTitle, NOT_FOUND } from '../lib/meta';
import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar, Tag, ArrowLeft, Music, Video, MessageSquare, Send, User, Instagram, Reply, ThumbsUp, ThumbsDown, Smile } from 'lucide-react';
import type { Theme } from 'emoji-picker-react';
import { useTheme } from '../lib/theme';
const EmojiPicker = React.lazy(() => import('emoji-picker-react'));

interface Article {
  id: string;
  title: string;
  content: string;
  category: string;
  tag: string | null;
  media_url: string | null;
  media_type: string | null;
  likes: number;
  dislikes: number;
  created_at: string;
}

interface Comment {
  id: string;
  article_id: string;
  parent_id: string | null;
  name: string;
  instagram: string | null;
  content: string;
  likes: number;
  dislikes: number;
  is_owner?: boolean;
  is_admin?: boolean;
  can_moderate?: boolean;
  created_at: string;
}

export const ArticleDetail = () => {
  const { id } = useParams();
  const light = useTheme((state) => state.theme.light);
  const [article, setArticle] = useState<Article | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Comment form state
  const [commentName, setCommentName] = useState('');
  const [commentInsta, setCommentInsta] = useState('');
  const [commentContent, setCommentContent] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showEditEmojiPicker, setShowEditEmojiPicker] = useState(false);

  useEffect(() => {
    fetchArticle();
    fetchComments();
  }, [id]);

  const fetchArticle = () => {
    fetch(`/api/articles/${id}`)
      .then(res => (res.ok ? res.json() : null))
      .then(found => {
        setArticle(found);
        document.title = found ? articleTitle(found.title) : NOT_FOUND.title;
      })
      .catch(() => setArticle(null))
      .finally(() => setLoading(false));
  };

  const fetchComments = () => {
    fetch(`/api/articles/${id}/comments`)
      .then(res => res.json())
      .then(setComments);
  };

  const handleVote = async (type: 'like' | 'dislike', targetId: string, isComment = false) => {
    const endpoint = isComment ? `/api/comments/${targetId}/vote` : `/api/articles/${targetId}/vote`;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type })
      });
      if (res.ok) {
        if (isComment) fetchComments();
        else fetchArticle();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentContent.trim()) return;

    setIsSubmitting(true);
    try {
      // Find the actual parent (if we're replying to a reply, the parent is the root comment)
      const parentComment = comments.find(c => c.id === replyTo);
      const actualParentId = parentComment?.parent_id || replyTo;

      const res = await fetch(`/api/articles/${id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: commentName || 'Анонимен',
          instagram: commentInsta,
          content: commentContent,
          parent_id: actualParentId
        })
      });

      if (res.ok) {
        setCommentContent('');
        setCommentName('');
        setCommentInsta('');
        setReplyTo(null);
        fetchComments();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReplyClick = (comment: Comment) => {
    // If it's a reply, we want to open the form under its root parent
    const targetId = comment.parent_id || comment.id;
    
    setEditingCommentId(null); // Close edit mode if open

    if (replyTo === targetId) {
      setReplyTo(null);
      setCommentContent('');
    } else {
      setReplyTo(targetId);
      // If replying to a reply, tag the person
      if (comment.parent_id) {
        setCommentContent(`@${comment.name} `);
      } else {
        setCommentContent('');
      }
    }
  };

  const handleEditClick = (comment: Comment) => {
    setReplyTo(null);
    setEditingCommentId(comment.id);
    setEditContent(comment.content);
  };

  const handleUpdateComment = async (id: string) => {
    if (!editContent.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent })
      });
      if (res.ok) {
        setEditingCommentId(null);
        setShowEditEmojiPicker(false);
        fetchComments();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (id: string) => {
    if (!window.confirm('Изтриеш ли го, отива там, където те праща баща ти, като му объркаш кафето')) return;
    try {
      const res = await fetch(`/api/user-comments/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchComments();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const renderCommentForm = (isReply = false, targetName?: string) => (
    <motion.div 
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className={`${isReply ? 'mt-4 mb-8' : 'mb-12'} bg-surface rounded-3xl border border-line p-6 md:p-8`}
    >
      <h3 className="text-lg font-bold text-ink mb-6 flex items-center gap-2">
        {isReply ? <Reply size={18} className="text-cyan" /> : <MessageSquare size={18} className="text-cyan" />}
        {isReply ? `Отговор на ${targetName || 'коментар'}` : 'Остави коментар'}
        {isReply && (
          <button 
            onClick={() => setReplyTo(null)}
            className="text-xs text-muted hover:text-ink ml-auto underline"
          >
            Отказ
          </button>
        )}
      </h3>
      <form onSubmit={handlePostComment} className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-[10px] font-medium text-muted uppercase tracking-widest ml-1">Име (или анонимен)</label>
            <input
              type="text"
              placeholder="Твоето име"
              value={commentName}
              onChange={(e) => setCommentName(e.target.value)}
              className="w-full bg-surface border border-line rounded-xl py-3 px-4 text-ink focus:outline-none focus:border-cyan/50 transition-all"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-medium text-muted uppercase tracking-widest ml-1">Instagram (ако искаш де)</label>
            <input
              type="text"
              placeholder="@username"
              value={commentInsta}
              onChange={(e) => setCommentInsta(e.target.value)}
              className="w-full bg-surface border border-line rounded-xl py-3 px-4 text-ink focus:outline-none focus:border-cyan/50 transition-all"
            />
          </div>
        </div>
        <div className="space-y-2 relative">
          <div className="flex justify-between items-center">
            <label className="text-[10px] font-medium text-muted uppercase tracking-widest ml-1">Съобщение</label>
            <button
              type="button"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className="text-muted hover:text-cyan transition-colors p-1"
              title="Добави емоджи"
            >
              <Smile size={18} />
            </button>
          </div>
          <textarea
            placeholder="Напиши своя коментар тук..."
            value={commentContent}
            onChange={(e) => setCommentContent(e.target.value)}
            rows={4}
            className="w-full bg-surface border border-line rounded-xl py-3 px-4 text-ink focus:outline-none focus:border-cyan/50 transition-all resize-none"
            required
            autoFocus={isReply}
          />
          {showEmojiPicker && (
            <div className="absolute bottom-full right-0 z-50 mb-2">
              <React.Suspense fallback={null}><EmojiPicker
                theme={((light ? 'light' : 'dark') as Theme)}
                onEmojiClick={(emojiData) => {
                  setCommentContent(prev => prev + emojiData.emoji);
                  setShowEmojiPicker(false);
                }}
              /></React.Suspense>
            </div>
          )}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="bg-cyan hover:brightness-110 text-night font-bold py-3 px-8 rounded-xl transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {isSubmitting ? (
            <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <Send size={18} />
              <span>Публикувай</span>
            </>
          )}
        </button>
      </form>
    </motion.div>
  );

  const renderComments = () => {
    const rootComments = comments.filter(c => !c.parent_id);
    
    return (
      <div className="space-y-10">
        {rootComments.map(root => {
          const replies = comments.filter(c => c.parent_id === root.id);
          
          return (
            <div key={root.id} className="space-y-6">
              {/* Main Comment */}
              <div className="bg-surface rounded-3xl p-6 md:p-8 border border-line hover:border-ink/20 transition-all">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-cyan/10 flex items-center justify-center text-cyan">
                      <User size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink">{root.name}</span>
                        {root.is_admin && (
                          <span className="bg-cyan/10 text-cyan text-[8px] px-1.5 py-0.5 rounded border border-cyan/20 font-bold uppercase tracking-tighter">Admin</span>
                        )}
                        {root.instagram && (
                          <a 
                            href={`https://instagram.com/${root.instagram.replace('@', '')}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-pink-500 hover:text-pink-400 transition-colors"
                          >
                            <Instagram size={14} />
                          </a>
                        )}
                      </div>
                      <span className="text-[10px] text-muted uppercase tracking-widest">
                        {new Date(root.created_at).toLocaleString('bg-BG')}
                      </span>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleReplyClick(root)}
                    className={`transition-colors flex items-center gap-1 text-xs uppercase tracking-widest ${replyTo === root.id ? 'text-cyan' : 'text-muted hover:text-cyan'}`}
                  >
                    <Reply size={14} />
                    Отговор
                  </button>
                </div>
                
                {editingCommentId === root.id ? (
                  <div className="space-y-4 mb-4 relative">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-medium text-muted uppercase tracking-widest">Редактиране</span>
                      <button
                        type="button"
                        onClick={() => setShowEditEmojiPicker(!showEditEmojiPicker)}
                        className="text-muted hover:text-cyan transition-colors p-1"
                      >
                        <Smile size={16} />
                      </button>
                    </div>
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full bg-surface border border-line rounded-xl py-3 px-4 text-ink focus:outline-none focus:border-cyan/50 transition-all resize-none"
                      rows={3}
                    />
                    {showEditEmojiPicker && (
                      <div className="absolute bottom-full right-0 z-50 mb-2">
                        <React.Suspense fallback={null}><EmojiPicker
                          theme={((light ? 'light' : 'dark') as Theme)}
                          onEmojiClick={(emojiData) => {
                            setEditContent(prev => prev + emojiData.emoji);
                            setShowEditEmojiPicker(false);
                          }}
                        /></React.Suspense>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleUpdateComment(root.id)}
                        className="bg-cyan hover:brightness-110 text-night text-xs font-bold py-2 px-4 rounded-lg transition-all"
                      >
                        Запази
                      </button>
                      <button 
                        onClick={() => setEditingCommentId(null)}
                        className="bg-ink/10 hover:bg-ink/20 text-ink text-xs font-bold py-2 px-4 rounded-lg transition-all"
                      >
                        Отказ
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-ink/90 leading-relaxed whitespace-pre-wrap mb-4">{root.content}</p>
                )}
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => handleVote('like', root.id, true)}
                      className="flex items-center gap-1.5 text-xs text-muted hover:text-cyan transition-colors"
                    >
                      <ThumbsUp size={14} />
                      <span>{root.likes}</span>
                    </button>
                    <button 
                      onClick={() => handleVote('dislike', root.id, true)}
                      className="flex items-center gap-1.5 text-xs text-muted hover:text-red-400 transition-colors"
                    >
                      <ThumbsDown size={14} />
                      <span>{root.dislikes}</span>
                    </button>
                  </div>

                  {(root.is_owner || root.can_moderate) && (
                    <div className="flex items-center gap-3">
                      <button 
                        onClick={() => handleEditClick(root)}
                        className="text-[10px] uppercase tracking-widest text-muted hover:text-ink transition-colors"
                      >
                        Редактирай
                      </button>
                      <button 
                        onClick={() => handleDeleteComment(root.id)}
                        className="text-[10px] uppercase tracking-widest text-muted hover:text-red-400 transition-colors"
                      >
                        Изтрий
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Replies (Indented) */}
              {replies.length > 0 && (
                <div className="ml-6 md:ml-12 space-y-4 border-l border-line pl-6">
                  {replies.map(reply => (
                    <div key={reply.id} className="bg-surface rounded-2xl p-5 md:p-6 border border-line hover:border-ink/20 transition-all">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                            <User size={16} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                               <span className="font-bold text-sm text-ink">{reply.name}</span>
                               {reply.is_admin && (
                                 <span className="bg-cyan/10 text-cyan text-[8px] px-1.5 py-0.5 rounded border border-cyan/20 font-bold uppercase tracking-tighter">Admin</span>
                               )}
                               {reply.instagram && (
                                <a 
                                  href={`https://instagram.com/${reply.instagram.replace('@', '')}`} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-pink-500 hover:text-pink-400 transition-colors"
                                >
                                  <Instagram size={12} />
                                </a>
                              )}
                            </div>
                            <span className="text-[9px] text-muted uppercase tracking-widest">
                              {new Date(reply.created_at).toLocaleString('bg-BG')}
                            </span>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleReplyClick(reply)}
                          className="text-muted hover:text-cyan transition-colors flex items-center gap-1 text-[10px] uppercase tracking-widest"
                        >
                          <Reply size={12} />
                          Отговор
                        </button>
                      </div>
                      
                      {editingCommentId === reply.id ? (
                        <div className="space-y-3 mb-3">
                          <textarea
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full bg-surface border border-line rounded-xl py-2 px-3 text-sm text-ink focus:outline-none focus:border-cyan/50 transition-all resize-none"
                            rows={2}
                          />
                          <div className="flex gap-2">
                            <button 
                              onClick={() => handleUpdateComment(reply.id)}
                              className="bg-cyan hover:brightness-110 text-night text-[10px] font-bold py-1.5 px-3 rounded-lg transition-all"
                            >
                              Запази
                            </button>
                            <button 
                              onClick={() => setEditingCommentId(null)}
                              className="bg-ink/10 hover:bg-ink/20 text-ink text-[10px] font-bold py-1.5 px-3 rounded-lg transition-all"
                            >
                              Отказ
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-ink/90 text-sm leading-relaxed whitespace-pre-wrap mb-3">
                          {reply.content.startsWith('@') ? (
                            <>
                              <span className="text-cyan font-medium">{reply.content.split(' ')[0]}</span>
                              {reply.content.substring(reply.content.indexOf(' '))}
                            </>
                          ) : reply.content}
                        </p>
                      )}

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => handleVote('like', reply.id, true)}
                            className="flex items-center gap-1 text-[10px] text-muted hover:text-cyan transition-colors"
                          >
                            <ThumbsUp size={12} />
                            <span>{reply.likes}</span>
                          </button>
                          <button 
                            onClick={() => handleVote('dislike', reply.id, true)}
                            className="flex items-center gap-1 text-[10px] text-muted hover:text-red-400 transition-colors"
                          >
                            <ThumbsDown size={12} />
                            <span>{reply.dislikes}</span>
                          </button>
                        </div>

                        {(reply.is_owner || reply.can_moderate) && (
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={() => handleEditClick(reply)}
                              className="text-[9px] uppercase tracking-widest text-muted hover:text-ink transition-colors"
                            >
                              Редактирай
                            </button>
                            <button 
                              onClick={() => handleDeleteComment(reply.id)}
                              className="text-[9px] uppercase tracking-widest text-muted hover:text-red-400 transition-colors"
                            >
                              Изтрий
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Reply Form for this thread */}
              <AnimatePresence>
                {replyTo === root.id && renderCommentForm(true, root.name)}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) return (
    <div className="min-h-screen bg-night flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-cyan border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!article) return (
    <div className="min-h-screen bg-night flex flex-col items-center justify-center text-ink">
      <h1 className="text-2xl font-bold mb-4">Статията не е намерена</h1>
      <Link to="/" className="text-cyan hover:underline flex items-center gap-2">
        <ArrowLeft size={18} /> Обратно към началото
      </Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-night pt-32 md:pt-40 pb-20 px-4 md:px-6 relative overflow-hidden">
      {/* Print Styles */}
      <style>{`
        @media print {
          nav, .no-print { display: none !important; }
          body { background: white !important; color: black !important; }
          .print-container { background: white !important; color: black !important; padding: 0 !important; border: none !important; }
          .text-ink { color: black !important; }
          .text-muted { color: #666 !important; }
          .bg-surface { background: transparent !important; }
          .border { border: none !important; }
        }
        .article-content h1 { font-size: 2.5rem; font-weight: 800; margin-bottom: 1.5rem; color: var(--color-ink); line-height: 1.2; letter-spacing: -0.02em; }
        .article-content h2 { font-size: 1.8rem; font-weight: 700; margin-top: 2rem; margin-bottom: 1rem; color: var(--color-ink); line-height: 1.3; }
        .article-content h3 { font-size: 1.4rem; font-weight: 600; margin-top: 1.5rem; margin-bottom: 0.75rem; color: var(--color-ink); }
        .article-content p { 
          margin-bottom: 1.5rem; 
          line-height: 1.8; 
          color: color-mix(in oklab, var(--color-ink) 82%, var(--color-night)); 
          text-align: justify;
          hyphens: auto;
          overflow-wrap: break-word;
        }
        .article-content ul, .article-content ol { 
          margin-bottom: 1.5rem; 
          padding-left: 1.5rem; 
          color: color-mix(in oklab, var(--color-ink) 82%, var(--color-night)); 
          line-height: 1.8;
          text-align: justify;
        }
        .article-content h1, .article-content h2, .article-content h3 { overflow-wrap: break-word; }
        .article-content ul { list-style-type: disc; }
        .article-content ol { list-style-type: decimal; }
        .article-content a { color: var(--color-cyan); text-decoration: underline; }
        .article-content .ql-size-8 { font-size: 8px; }
        .article-content .ql-size-9 { font-size: 9px; }
        .article-content .ql-size-10 { font-size: 10px; }
        .article-content .ql-size-11 { font-size: 11px; }
        .article-content .ql-size-12 { font-size: 12px; }
        .article-content .ql-size-13 { font-size: 13px; }
        .article-content .ql-size-14 { font-size: 14px; }
        .article-content .ql-size-15 { font-size: 15px; }
        .article-content .ql-size-16 { font-size: 16px; }
        .article-content .ql-size-18 { font-size: 18px; }
        .article-content .ql-size-20 { font-size: 20px; }
        .article-content .ql-size-22 { font-size: 22px; }
        .article-content .ql-size-24 { font-size: 24px; }
        .article-content .ql-size-26 { font-size: 26px; }
        .article-content .ql-size-28 { font-size: 28px; }
        .article-content .ql-size-30 { font-size: 30px; }
        .article-content .ql-size-36 { font-size: 36px; }
        .article-content .ql-size-40 { font-size: 40px; }
        .article-content .ql-size-48 { font-size: 48px; }
        .article-content .ql-size-50 { font-size: 50px; }
        .article-content .ql-size-60 { font-size: 60px; }
        .article-content .ql-size-64 { font-size: 64px; }
        .article-content .ql-size-72 { font-size: 72px; }
        .article-content .ql-size-80 { font-size: 80px; }
        .article-content .ql-size-96 { font-size: 96px; }
        .article-content img { max-width: 100%; height: auto; border-radius: 1rem; margin: 1.5rem 0; }
        .article-content iframe { width: 100%; aspect-ratio: 16/9; border-radius: 1rem; margin: 1.5rem 0; }
        .article-content video { max-width: 100%; border-radius: 1rem; margin: 1.5rem 0; }
        .article-content .ql-align-center { text-align: center; }
        .article-content .ql-align-right { text-align: right; }
        .article-content .ql-align-justify { text-align: justify; }
        .article-content .ql-align-left { text-align: left; }
      `}</style>

      <div className="max-w-4xl mx-auto relative z-10">
        <div className="flex justify-between items-center mb-8 no-print">
          <Link 
            to={article.category === 'blog' ? '/blog' : '/useful'} 
            className="flex items-center gap-2 text-muted hover:text-ink transition-colors"
          >
            <ArrowLeft size={18} />
            <span>Назад</span>
          </Link>
        </div>

        <motion.article 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="print-container bg-surface rounded-3xl border border-line overflow-hidden shadow-2xl mb-12"
        >
          {article.media_url && (
            <div className="w-full aspect-video bg-black overflow-hidden no-print">
              {article.media_type === 'image' && (
                <img 
                  src={article.media_url} 
                  alt={article.title} 
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              )}
              {article.media_type === 'video' && (
                <video 
                  src={article.media_url} 
                  controls 
                  className="w-full h-full object-contain"
                />
              )}
              {article.media_type === 'audio' && (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-900/20 to-cyan-900/20">
                  <Music size={64} className="text-cyan/50" />
                  <audio src={article.media_url} controls className="absolute bottom-8 left-8 right-8 w-[calc(100%-64px)]" />
                </div>
              )}
            </div>
          )}

          <div className="p-5 sm:p-8 md:p-12">
            <div className="flex items-center gap-4 font-mono text-xs text-gold mb-6 uppercase tracking-[0.08em]">
              <div className="flex items-center gap-1">
                <Calendar size={14} />
                <span>{new Date(article.created_at).toLocaleDateString('bg-BG')}</span>
              </div>
              <div className="flex items-center gap-1">
                <Tag size={14} />
                <span>{article.category}</span>
              </div>
              {article.tag && (
                <div className="flex items-center gap-1 text-cyan">
                  <span>•</span>
                  <span>{article.tag}</span>
                </div>
              )}
            </div>

            <h1 className="font-display font-semibold text-3xl sm:text-4xl md:text-5xl text-ink mb-8 tracking-[-0.02em] leading-[1.1]">
              {article.title}
            </h1>

            <div 
              className="article-content"
              dangerouslySetInnerHTML={{ __html: article.content }}
            />

            {/* Article Voting */}
            <div className="mt-12 pt-8 border-t border-line flex items-center gap-6 no-print">
              <span className="text-sm font-medium text-muted">Имаше ли файда?</span>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => handleVote('like', article.id)}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-surface border border-line hover:border-cyan/50 hover:bg-cyan/5 transition-all text-muted hover:text-cyan"
                >
                  <ThumbsUp size={18} />
                  <span className="font-bold">{article.likes}</span>
                </button>
                <button 
                  onClick={() => handleVote('dislike', article.id)}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-surface border border-line hover:border-red-500/50 hover:bg-red-500/5 transition-all text-muted hover:text-red-400"
                >
                  <ThumbsDown size={18} />
                  <span className="font-bold">{article.dislikes}</span>
                </button>
              </div>
            </div>
          </div>
        </motion.article>

        {/* Comments Section */}
        <section className="no-print">
          <div className="flex items-center gap-3 mb-8">
            <MessageSquare size={24} className="text-cyan" />
            <h2 className="text-2xl font-bold text-ink">Коментари ({comments.length})</h2>
          </div>

          {/* Comment Form */}
          {!replyTo && renderCommentForm()}

          {/* Comments List */}
          {comments.length === 0 ? (
            <div className="text-center py-12 bg-surface rounded-3xl border border-line">
              <p className="text-muted">Представи си, че съм Ивайло от айде бг и те карам да драснеш долу в коментарите. Сега спри да си представяш - действай!</p>
            </div>
          ) : (
            renderComments()
          )}
        </section>
      </div>
    </div>
  );
};
