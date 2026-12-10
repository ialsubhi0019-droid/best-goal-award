import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Trophy,
  Play,
  Pause,
  CheckCircle2,
  BarChart3,
  ShieldCheck,
  LogOut,
  Share2,
  Plus,
  Trash2,
  Edit3,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Award,
  Video,
  AlertTriangle,
  Copy,
  Check,
  Crown,
  Sparkles,
  X,
  Home,
  Film,
  Settings,
  Percent,
  UploadCloud,
  Link2,
  Users
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  getRedirectResult,
  signOut
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  increment,
  addDoc,
  updateDoc,
  setDoc,
  getDoc,
  query,
  orderBy
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
  cloudinaryConfig,
  isCloudinaryConfigured
} from './firebase';

// ============================================================================
// 1. تحليل مصادر الفيديو (مقاطع مرفوعة مباشرة MP4 أو روابط YouTube / Drive)
// ============================================================================

function parseVideoSource(url) {
  if (!url || typeof url !== 'string') return { type: 'none', src: '' };
  const clean = url.trim();

  // YouTube (watch, shorts, youtu.be, embed)
  const ytMatch = clean.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch && ytMatch[1]) {
    return {
      type: 'iframe',
      src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&modestbranding=1&playsinline=1`
    };
  }

  // Vimeo
  const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'iframe',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}`
    };
  }

  // Google Drive preview
  const driveMatch = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return {
      type: 'iframe',
      src: `https://drive.google.com/file/d/${driveMatch[1]}/preview`
    };
  }

  // Direct MP4 / WebM / MOV / Cloudinary CDN video
  return { type: 'video', src: clean };
}

function ContestLogo({ customUrl, size = 'md' }) {
  const dims = size === 'lg' ? 'w-16 h-16' : size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  if (customUrl && customUrl.trim()) {
    return (
      <img
        src={customUrl.trim()}
        alt="شعار المسابقة"
        className={`${dims} rounded-2xl object-cover border-2 border-red-600 shadow-lg shadow-red-600/20`}
      />
    );
  }
  return (
    <div
      className={`${dims} rounded-2xl bg-gradient-to-br from-red-600 via-red-700 to-zinc-950 border border-red-500/40 flex items-center justify-center shadow-lg shadow-red-600/25 shrink-0`}
    >
      <Trophy className={size === 'lg' ? 'w-8 h-8 text-white' : 'w-5 h-5 text-white'} />
    </div>
  );
}

// ============================================================================
// 2. مشغل الفيديو الرياضي المدمج
// ============================================================================

function GoalVideoPlayer({ videoUrl, title }) {
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const parsed = useMemo(() => parseVideoSource(videoUrl), [videoUrl]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  if (parsed.type === 'none') {
    return (
      <div className="aspect-video w-full bg-zinc-950 flex flex-col items-center justify-center text-zinc-500 border-b border-zinc-800/80">
        <Video className="w-10 h-10 mb-2 text-zinc-700" />
        <span className="text-xs">لم يتم إرفاق مقطع فيديو بعد</span>
      </div>
    );
  }

  if (parsed.type === 'iframe') {
    return (
      <div className="relative aspect-video w-full bg-black overflow-hidden border-b border-zinc-800/80">
        <iframe
          src={parsed.src}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div className="relative aspect-video w-full bg-black overflow-hidden border-b border-zinc-800/80 group">
      <video
        ref={videoRef}
        src={parsed.src}
        playsInline
        preload="metadata"
        controls
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        className="w-full h-full object-contain bg-black"
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'إيقاف الفيديو' : 'تشغيل الفيديو'}
        className="absolute top-3 left-3 z-10 bg-black/75 hover:bg-red-600 text-white px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 backdrop-blur-md border border-white/15 transition"
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
        <span>{isPlaying ? 'إيقاف' : 'تشغيل'}</span>
      </button>
    </div>
  );
}

// ============================================================================
// 3. التطبيق الرئيسي (بدون أي أهداف افتراضية — جاهز لإضافة أهدافك الحقيقية)
// ============================================================================

const DEFAULT_SETTINGS = {
  title: 'جائزة أفضل هدف',
  subtitle: 'صوّت لأجمل هدف',
  description:
    'المسابقة الجماهيرية الرسمية لاختيار أجمل هدف في بطولات كرة القدم المحلية. شاهد الأهداف المرشحة بعناية وامنح صوتك للهدف الأجمل.',
  logoUrl: '',
  isOpen: true,
  hideResults: false,
  totalVotes: 0,
  winnerGoalId: ''
};

export default function App() {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'nominees' | 'results' | 'admin'

  // المصادقة بحساب Google (مجانية 100%)
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);

  // بيانات المسابقة الحقيقية من Firestore (تبدأ فارغة 0 أهداف)
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [goals, setGoals] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);

  // حالة تصويت المستخدم الحالي
  const [userVoteGoalId, setUserVoteGoalId] = useState(null);
  const [voteChecking, setVoteChecking] = useState(false); 

  // نافذة تأكيد التصويت
  const [confirmGoal, setConfirmGoal] = useState(null);
  const [submittingVote, setSubmittingVote] = useState(false);

  // التنبيهات ونسخ الرابط
  const [toast, setToast] = useState(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
// كاشف المتصفحات الداخلية (سناب شات، واتساب، إنستغرام، تيك توك)
  const [inAppBrowserModal, setInAppBrowserModal] = useState(false);
 // كاشف المتصفحات الداخلية (سناب شات، واتساب، إنستغرام، تيك توك، ومتصفحات الآيفون والأندرويد المدمجة)
  const [inAppBrowserModal, setInAppBrowserModal] = useState(false);
  const inAppBrowserName = useMemo(() => {
    if (typeof navigator === 'undefined') return '';
    const ua = navigator.userAgent || '';
    if (/Snapchat/i.test(ua)) return 'Snapchat';
    if (/WhatsApp/i.test(ua)) return 'WhatsApp';
    if (/Instagram/i.test(ua)) return 'Instagram';
    if (/FBAN|FBAV/i.test(ua)) return 'Facebook';
    if (/Musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'TikTok';
    if (/Twitter/i.test(ua)) return 'X (Twitter)';
    if (/Telegram/i.test(ua)) return 'Telegram';
    // كشف المتصفح الداخلي في الآيفون (واتساب وسناب شات لا يكتبان اسمهما دائماً في الآيفون)
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isRealIOSBrowser = /Safari\//i.test(ua) || /CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIOS && !isRealIOSBrowser) return 'تطبيق التواصل';
    // كشف المتصفح الداخلي في الأندرويد (Android WebView)
    if (/Android/i.test(ua) && /; wv\)/i.test(ua)) return 'تطبيق التواصل';
    return '';
  }, []);
  // حالات لوحة المدير + رفع الفيديو المباشر من الجهاز
  const [goalForm, setGoalForm] = useState({
    number: '',
    playerName: '',
    teamName: '',
    teamLogo: '',
    videoUrl: ''
  });
  const [videoInputMode, setVideoInputMode] = useState('upload'); // 'upload' | 'link'
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const fileInputRef = useRef(null);

  const [editingGoalId, setEditingGoalId] = useState(null);
  const [savingGoal, setSavingGoal] = useState(false);

  const [settingsForm, setSettingsForm] = useState({
    title: DEFAULT_SETTINGS.title,
    subtitle: DEFAULT_SETTINGS.subtitle,
    description: DEFAULT_SETTINGS.description,
    logoUrl: ''
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // --------------------------------------------------------------------------
  // مراقبة تسجيل الدخول عبر Google
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser && db) {
        setAdminChecking(true);
        try {
          const tokenRes = await currentUser.getIdTokenResult();
          if (tokenRes?.claims?.admin === true) {
            setIsAdmin(true);
          } else {
            const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
            setIsAdmin(adminDoc.exists());
          }
        } catch {
          setIsAdmin(false);
        } finally {
          setAdminChecking(false);
        }

        setVoteChecking(true);
        try {
          const voteSnap = await getDoc(doc(db, 'votes', currentUser.uid));
          if (voteSnap.exists()) {
            setUserVoteGoalId(voteSnap.data().goalId || 'voted');
          } else {
            setUserVoteGoalId(null);
          }
        } catch {
          setUserVoteGoalId(null);
        } finally {
          setVoteChecking(false);
        }
      } else {
        setIsAdmin(false);
        setUserVoteGoalId(null);
      }
    });

    return () => unsub();
  }, []);

  // --------------------------------------------------------------------------
  // الاستماع المباشر للأهداف والإعدادات من قاعدة البيانات
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setDataLoading(false);
      return;
    }

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'contest'),
      (snap) => {
        if (snap.exists()) {
          const data = { ...DEFAULT_SETTINGS, ...snap.data() };
          setSettings(data);
          setSettingsForm({
            title: data.title || DEFAULT_SETTINGS.title,
            subtitle: data.subtitle || DEFAULT_SETTINGS.subtitle,
            description: data.description || DEFAULT_SETTINGS.description,
            logoUrl: data.logoUrl || ''
          });
        } else {
          setSettings(DEFAULT_SETTINGS);
        }
      },
      (err) => console.error('Settings listener error:', err)
    );

    const goalsQuery = query(collection(db, 'goals'), orderBy('number', 'asc'));
    const unsubGoals = onSnapshot(
      goalsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          votesCount: Number(d.data().votesCount || 0)
        }));
        setGoals(list);
        setDataLoading(false);
      },
      (err) => {
        console.error('Goals listener error:', err);
        setDataLoading(false);
      }
    );

    return () => {
      unsubSettings();
      unsubGoals();
    };
  }, []);

  // --------------------------------------------------------------------------
  // تسجيل الدخول والخروج عبر Google فقط
  // --------------------------------------------------------------------------
const handleGoogleLogin = async () => {
    if (inAppBrowserName) {
      setInAppBrowserModal(true);
      return;
    }
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      showToast('يرجى وضع مفاتيح Firebase في ملف src/firebase.js لتفعيل الموقع.', 'error');
      return;
    }
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('تم تسجيل الدخول بنجاح!', 'success');
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      let msg = `تعذر تسجيل الدخول (${code || 'خطأ غير معروف'}).`;
      if (code === 'auth/unauthorized-domain') {
        msg = 'رابط الموقع غير مضاف في Firebase (Authorized domains). أضف رابط Vercel في إعدادات Firebase.';
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        msg = 'المتصفح منع نافذة الدخول. افتح الرابط في متصفح Safari أو Chrome مباشرة (وليس داخل واتساب أو سناب شات).';
      } else if (code === 'auth/operation-not-allowed') {
        msg = 'تسجيل الدخول بحساب Google غير مفعّل في لوحة Firebase Authentication.';
      }
      setAuthError(msg);
      showToast(msg, 'error');
    }
  };
  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    setUser(null);
    setIsAdmin(false);
    setUserVoteGoalId(null);
    showToast('تم تسجيل الخروج بنجاح', 'success');
  };
  // --------------------------------------------------------------------------
  // رفع مقطع فيديو مباشرة من الجوال أو الكمبيوتر (Cloudinary المجاني - 0 ريال)
  // --------------------------------------------------------------------------
  const handleDirectVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      showToast('يرجى اختيار ملف فيديو صالح (MP4 أو MOV أو WebM).', 'error');
      return;
    }

    // حد 100 ميجابايت للخطة المجانية في Cloudinary
    const maxBytes = 100 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast('حجم المقطع يتجاوز 100 ميجابايت. يرجى ضغط الفيديو أو تقصير مدته.', 'error');
      return;
    }

    if (!isCloudinaryConfigured) {
      showToast(
        'لتفعيل الرفع المباشر مجاناً: ضع Cloud Name و Upload Preset في ملف src/firebase.js.',
        'error'
      );
      return;
    }

    setUploadingVideo(true);
    setUploadProgress(0);
    setUploadedFileName(file.name);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', cloudinaryConfig.uploadPreset);
    formData.append('folder', 'best-goal-award');

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/video/upload`,
      true
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        setUploadProgress(percent);
      }
    };

    xhr.onload = () => {
      setUploadingVideo(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const response = JSON.parse(xhr.responseText);
          if (response.secure_url) {
            setGoalForm((prev) => ({ ...prev, videoUrl: response.secure_url }));
            showToast('تم رفع مقطع الفيديو بنجاح! يمكنك معاينته ونشر الهدف الآن.', 'success');
          } else {
            showToast('حدث خطأ أثناء معالجة رابط الفيديو المرفوع.', 'error');
          }
        } catch {
          showToast('تعذر قراءة استجابة خادم الفيديو.', 'error');
        }
      } else {
        showToast('فشل رفع الفيديو. تأكد من أن Upload Preset مضبوط على وضع Unsigned.', 'error');
      }
    };

    xhr.onerror = () => {
      setUploadingVideo(false);
      showToast('حدث خطأ في الاتصال بالإنترنت أثناء رفع الفيديو.', 'error');
    };

    xhr.send(formData);
  };

  // --------------------------------------------------------------------------
  // التصويت الذري الآمن (صوت واحد فقط لكل حساب Google)
  // --------------------------------------------------------------------------
  const initiateVote = (goal) => {
    if (!settings.isOpen) {
      showToast('عذراً، التصويت مغلق حالياً من قبل إدارة المسابقة.', 'error');
      return;
    }
   if (!user) {
      showToast('يرجى تسجيل الدخول بحساب Google أولاً لتتمكن من التصويت.', 'error');
      handleGoogleLogin();
      return;
    }
    if (userVoteGoalId) {
      showToast('لقد سبق لك المشاركة والتصويت في هذه المسابقة. يُسمح بصوت واحد فقط لكل حساب.', 'error');
      return;
    }
    setConfirmGoal(goal);
  };

  const confirmAndSubmitVote = async () => {
    if (!confirmGoal || !user || !db || submittingVote || userVoteGoalId) return;
    setSubmittingVote(true);

    try {
      const voteRef = doc(db, 'votes', user.uid);
      const goalRef = doc(db, 'goals', confirmGoal.id);
      const contestRef = doc(db, 'settings', 'contest');

      await runTransaction(db, async (transaction) => {
        const [voteSnap, goalSnap, contestSnap] = await Promise.all([
          transaction.get(voteRef),
          transaction.get(goalRef),
          transaction.get(contestRef)
        ]);

        if (contestSnap.exists() && contestSnap.data().isOpen === false) {
          throw new Error('CONTEST_CLOSED');
        }
        if (voteSnap.exists()) {
          throw new Error('ALREADY_VOTED');
        }
        if (!goalSnap.exists()) {
          throw new Error('GOAL_NOT_FOUND');
        }

        const currentGoalVotes = Number(goalSnap.data().votesCount || 0);
        const currentTotalVotes = contestSnap.exists()
          ? Number(contestSnap.data().totalVotes || 0)
          : 0;

        transaction.set(voteRef, {
          goalId: confirmGoal.id,
          createdAt: serverTimestamp()
        });

        transaction.update(goalRef, {
          votesCount: currentGoalVotes + 1
        });

        if (contestSnap.exists()) {
          transaction.update(contestRef, {
            totalVotes: currentTotalVotes + 1
          });
        } else {
          transaction.set(contestRef, {
            ...DEFAULT_SETTINGS,
            totalVotes: 1
          });
        }
      });

      setUserVoteGoalId(confirmGoal.id);
      setConfirmGoal(null);
      showToast('تم تسجيل صوتك بنجاح، شكراً لمشاركتك', 'success');
    } catch (err) {
      setConfirmGoal(null);
      if (err?.message === 'ALREADY_VOTED') {
        setUserVoteGoalId('voted');
        showToast('لقد سبق لك المشاركة والتصويت في هذه المسابقة.', 'error');
      } else if (err?.message === 'CONTEST_CLOSED') {
        showToast('تم إغلاق باب التصويت في المسابقة.', 'error');
      } else {
        console.error('Vote transaction error:', err);
        showToast('تعذر تسجيل الصوت. تأكد من تفعيل قواعد Firestore Rules.', 'error');
      }
    } finally {
      setSubmittingVote(false);
    }
  };

  // --------------------------------------------------------------------------
  // مشاركة الرابط المباشر (WhatsApp / Snapchat / Copy)
  // --------------------------------------------------------------------------
  const handleShareWhatsApp = () => {
    const shareUrl = window.location.href;
    const text = `🏆 *${settings.title}*\n${settings.subtitle} ⚽🔥\nشاهد الأهداف المرشحة وشارك بصوتك الآن:\n${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCopyLink = async () => {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast('تم نسخ رابط المسابقة! جاهز للإرسال عبر Snapchat أو WhatsApp.', 'success');
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      showToast('انسخ الرابط من شريط المتصفح العلوي لمشاركته.', 'info');
    }
  };

  const handleNativeShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: settings.title,
          text: `${settings.subtitle} ⚽🔥 - صوّت لأجمل هدف الآن`,
          url: shareUrl
        });
        return;
      } catch {
        // المستخدم أغلق نافذة المشاركة
      }
    }
    handleCopyLink();
  };

  // --------------------------------------------------------------------------
  // حساب النسب المئوية والترتيب المباشر
  // --------------------------------------------------------------------------
  const sortedGoals = useMemo(() => {
    return [...goals].sort((a, b) => b.votesCount - a.votesCount);
  }, [goals]);

  const computedTotalVotes = useMemo(() => {
    const sumFromGoals = goals.reduce((acc, g) => acc + Number(g.votesCount || 0), 0);
    return Math.max(sumFromGoals, Number(settings.totalVotes || 0));
  }, [goals, settings.totalVotes]);

  const leadingGoal = sortedGoals.length > 0 && sortedGoals[0].votesCount > 0 ? sortedGoals[0] : null;
  const winnerGoal = useMemo(
    () => goals.find((g) => g.id === settings.winnerGoalId) || null,
    [goals, settings.winnerGoalId]
  );

  const nextSuggestedNumber = useMemo(() => {
    if (goals.length === 0) return 1;
    const maxNum = Math.max(...goals.map((g) => Number(g.number || 0)));
    return maxNum + 1;
  }, [goals]);

  // --------------------------------------------------------------------------
  // وظائف لوحة تحكم المدير
  // --------------------------------------------------------------------------
  const handleSaveGoal = async (e) => {
    e.preventDefault();
    if (!isAdmin || !db) return;

    if (uploadingVideo) {
      showToast('يرجى الانتظار حتى يكتمل رفع مقطع الفيديو أولاً.', 'error');
      return;
    }

    const num = Number(goalForm.number || nextSuggestedNumber);
    if (!num || !goalForm.playerName.trim() || !goalForm.teamName.trim()) {
      showToast('يرجى إدخال رقم الهدف واسم اللاعب واسم الفريق.', 'error');
      return;
    }
    if (!goalForm.videoUrl.trim()) {
      showToast('يرجى رفع مقطع الفيديو أو وضع رابطه قبل النشر.', 'error');
      return;
    }

    setSavingGoal(true);
    try {
      const payload = {
        number: num,
        playerName: goalForm.playerName.trim(),
        teamName: goalForm.teamName.trim(),
        teamLogo: goalForm.teamLogo.trim(),
        videoUrl: goalForm.videoUrl.trim()
      };

      if (editingGoalId) {
        await updateDoc(doc(db, 'goals', editingGoalId), payload);
        showToast('تم تحديث بيانات الهدف بنجاح.', 'success');
      } else {
        await addDoc(collection(db, 'goals'), {
          ...payload,
          votesCount: 0,
          createdAt: serverTimestamp()
        });
        const contestRef = doc(db, 'settings', 'contest');
        const cSnap = await getDoc(contestRef);
        if (!cSnap.exists()) {
          await setDoc(contestRef, DEFAULT_SETTINGS);
        }
        showToast('تم نشر الهدف في المسابقة بنجاح!', 'success');
      }

      setGoalForm({ number: '', playerName: '', teamName: '', teamLogo: '', videoUrl: '' });
      setUploadedFileName('');
      setUploadProgress(0);
      setEditingGoalId(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      console.error(err);
      showToast('حدث خطأ أثناء حفظ الهدف. تأكد من صلاحيات المدير في Firestore.', 'error');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleEditGoalClick = (goal) => {
    setEditingGoalId(goal.id);
    setGoalForm({
      number: String(goal.number || ''),
      playerName: goal.playerName || '',
      teamName: goal.teamName || '',
      teamLogo: goal.teamLogo || '',
      videoUrl: goal.videoUrl || ''
    });
    setUploadedFileName('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteGoal = async (goal) => {
    if (!isAdmin || !db) return;
    const msg =
      goal.votesCount > 0 && settings.isOpen
        ? `تنبيه: هذا الهدف حصل على نسبة من الأصوات والمسابقة لا تزال مفتوحة. حذفه سيعيد احتساب النسب المئوية بدقة. هل تريد المتابعة؟`
        : `هل أنت متأكد من حذف الهدف رقم #${goal.number} للاعب ${goal.playerName}؟`;

    if (!window.confirm(msg)) return;

    try {
      await runTransaction(db, async (transaction) => {
        const goalRef = doc(db, 'goals', goal.id);
        const contestRef = doc(db, 'settings', 'contest');
        const [gSnap, cSnap] = await Promise.all([
          transaction.get(goalRef),
          transaction.get(contestRef)
        ]);
        if (!gSnap.exists()) return;
        const removedVotes = Number(gSnap.data().votesCount || 0);
        transaction.delete(goalRef);
        if (cSnap.exists()) {
          const prevTotal = Number(cSnap.data().totalVotes || 0);
          const updates = {
            totalVotes: Math.max(0, prevTotal - removedVotes)
          };
          if (cSnap.data().winnerGoalId === goal.id) {
            updates.winnerGoalId = '';
          }
          transaction.update(contestRef, updates);
        }
      });
      showToast('تم حذف الهدف وتحديث النسب المئوية بنجاح.', 'success');
    } catch (err) {
      console.error(err);
      showToast('تعذر حذف الهدف.', 'error');
    }
  };

  const handleToggleSetting = async (field, value) => {
    if (!isAdmin || !db) return;
    try {
      await setDoc(
        doc(db, 'settings', 'contest'),
        { ...settings, [field]: value },
        { merge: true }
      );
      showToast('تم تحديث حالة المسابقة بنجاح.', 'success');
    } catch (err) {
      console.error(err);
      showToast('تعذر تحديث الإعدادات.', 'error');
    }
  };

  const handleSaveContestInfo = async (e) => {
    e.preventDefault();
    if (!isAdmin || !db) return;
    setSavingSettings(true);
    try {
      await setDoc(
        doc(db, 'settings', 'contest'),
        {
          ...settings,
          title: settingsForm.title.trim() || DEFAULT_SETTINGS.title,
          subtitle: settingsForm.subtitle.trim() || DEFAULT_SETTINGS.subtitle,
          description: settingsForm.description.trim() || DEFAULT_SETTINGS.description,
          logoUrl: settingsForm.logoUrl.trim()
        },
        { merge: true }
      );
      showToast('تم حفظ هوية وشعار المسابقة بنجاح.', 'success');
    } catch (err) {
      console.error(err);
      showToast('تعذر حفظ البيانات.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeclareWinner = async (goalId) => {
    if (!isAdmin || !db) return;
    if (settings.isOpen && goalId) {
      showToast('يرجى إغلاق التصويت أولاً قبل إعلان الفائز الرسمي.', 'error');
      return;
    }
    try {
      await setDoc(
        doc(db, 'settings', 'contest'),
        { ...settings, winnerGoalId: goalId },
        { merge: true }
      );
      showToast(goalId ? 'تم إعلان الفائز الرسمي بالمسابقة!' : 'تم إلغاء إعلان الفائز.', 'success');
    } catch (err) {
      console.error(err);
      showToast('تعذر تحديث حالة الفائز.', 'error');
    }
  };

  const copyUidToClipboard = () => {
    if (!user?.uid) return;
    navigator.clipboard.writeText(user.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2500);
  };

  // ==========================================================================
  // واجهة المستخدم (UI)
  // ==========================================================================
  return (
    <div dir="rtl" className="min-h-screen bg-[#09090B] text-white flex flex-col pb-24 md:pb-10">
      {/* تنبيه الربط الأولي في حال عدم إدخال مفاتيح Firebase بعد */}
      {!isFirebaseConfigured && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-3 text-center text-xs sm:text-sm text-amber-200">
          <span className="font-bold">خطوة الإعداد المجاني (0 ريال):</span> ضع مفاتيح مشروعك في{' '}
          <code className="bg-black/50 px-1.5 py-0.5 rounded text-amber-300 font-mono">src/firebase.js</code> لتفعيل التصويت ورفع المقاطع.
        </div>
      )}

      {/* إشعار عائم */}
      {toast && (
        <div className="fixed top-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50">
          <div
            className={`rounded-2xl p-4 shadow-2xl border backdrop-blur-xl flex items-start gap-3 ${
              toast.type === 'error'
                ? 'bg-red-950/95 border-red-500/50 text-red-100'
                : 'bg-zinc-900/95 border-emerald-500/50 text-white'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <p className="text-sm font-semibold leading-relaxed flex-1">{toast.message}</p>
            <button onClick={() => setToast(null)} className="text-zinc-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
{/* نافذة التوجيه الذكية عند الفتح من داخل سناب شات أو واتساب */}
      {inAppBrowserModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121215] border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-amber-400" />
            </div>
            <h3 className="text-xl font-black text-white mb-2">
              افتح الرابط في المتصفح للتصويت
            </h3>
            <p className="text-zinc-300 text-sm leading-relaxed mb-4">
              أنت تتصفح الموقع الآن من داخل تطبيق <strong className="text-amber-400">{inAppBrowserName}</strong>، وتطبيقات التواصل تمنع تسجيل الدخول بحساب Google بداخلها.
            </p>
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 mb-5 text-right text-xs sm:text-sm text-zinc-300 space-y-2">
              <div className="font-bold text-white">للتصويت خلال 3 ثوانٍ:</div>
              <div>1. اضغط على النقاط الثلاث <strong className="text-white">(•••)</strong> أو علامة <strong className="text-white">البوصلة</strong> في زاوية الشاشة.</div>
              <div>2. اختر <strong className="text-emerald-400">«الفتح في Safari»</strong> أو <strong className="text-emerald-400">«الفتح في Chrome»</strong>.</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setInAppBrowserModal(false)}
                className="py-3 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm transition"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  handleCopyLink();
                  setInAppBrowserModal(false);
                }}
                className="py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm shadow-lg shadow-red-600/25 transition flex items-center justify-center gap-2"
              >
                <Copy className="w-4 h-4" />
                <span>نسخ الرابط</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* نافذة تأكيد التصويت */}
      {confirmGoal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121215] border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-red-600/15 border border-red-500/30 flex items-center justify-center mx-auto mb-4">
              <Award className="w-8 h-8 text-red-500" />
            </div>
            <h3 className="text-xl font-black text-center mb-2">تأكيد تصويتك</h3>
            <p className="text-zinc-400 text-sm text-center mb-5 leading-relaxed">
              هل أنت متأكد من اختيار هذا الهدف؟
              <br />
              <span className="text-red-400 font-bold">يُسمح بصوت واحد فقط ولا يمكن تعديله بعد التأكيد.</span>
            </p>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 mb-6 text-center">
              <span className="inline-block bg-red-600 text-white text-xs font-black px-3 py-1 rounded-full mb-2">
                الهدف رقم #{confirmGoal.number}
              </span>
              <div className="text-lg font-extrabold text-white">{confirmGoal.playerName}</div>
              <div className="text-sm text-zinc-400">{confirmGoal.teamName}</div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submittingVote}
                onClick={() => setConfirmGoal(null)}
                className="py-3 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm transition"
              >
                تراجع
              </button>
              <button
                type="button"
                disabled={submittingVote}
                onClick={confirmAndSubmitVote}
                className="py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-black text-sm shadow-lg shadow-red-600/25 transition flex items-center justify-center gap-2"
              >
                {submittingVote ? 'جاري التسجيل...' : 'تأكيد التصويت'}
              </button>
            </div>
          </div>
        </div>
      )}

          {/* الهيدر العلوي */}
          <header className="sticky top-0 z-40 bg-[#09090B]/90 backdrop-blur-xl border-b border-zinc-800/80">
            <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
              <button
                onClick={() => setActiveTab('home')}
                className="flex items-center gap-3 text-right focus:outline-none"
              >
                <ContestLogo customUrl={settings.logoUrl} size="sm" />
                <div>
                  <h1 className="font-black text-base sm:text-lg tracking-tight text-white leading-none">
                    {settings.title}
                  </h1>
                  <span className="text-[11px] text-red-500 font-bold">{settings.subtitle}</span>
                </div>
              </button>
    
              {/* قائمة سطح المكتب */}
              <nav className="hidden md:flex items-center gap-1 bg-zinc-900/90 p-1 rounded-xl border border-zinc-800">
                <button
                  onClick={() => setActiveTab('home')}
                  className={`px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                    activeTab === 'home' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  الرئيسية
                </button>
                <button
                  onClick={() => setActiveTab('nominees')}
                  className={`px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                    activeTab === 'nominees' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  الأهداف المرشحة
                </button>
                <button
                  onClick={() => setActiveTab('results')}
                  className={`px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                    activeTab === 'results' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  نسب التصويت
                </button>
                {isAdmin && (
                  <button
                    onClick={() => setActiveTab('admin')}
                    className={`px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                      activeTab === 'admin' ? 'bg-red-600 text-white' : 'text-amber-400 hover:text-amber-300'
                    }`}
                  >
                    لوحة المدير
                  </button>
            )}
          </nav>

          {/* زر تسجيل الدخول بحساب Google */}
          <div className="flex items-center gap-2">
            {authLoading ? (
              <div className="h-9 w-24 rounded-xl bg-zinc-900 animate-pulse" />
            ) : user ? (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold text-zinc-200 max-w-[110px] truncate">
                    {user.displayName || 'حساب موثق'}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  title="تسجيل الخروج"
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleGoogleLogin}
                className="bg-white hover:bg-zinc-100 text-zinc-950 font-extrabold text-xs sm:text-sm px-3.5 py-2 rounded-xl flex items-center gap-2 shadow-md transition active:scale-95"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>دخول Google</span>
              </button>
            )}
          
          </div>
        </div>
      </header>

      {/* المحتوى الرئيسي */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 pt-6">
        {authError && (
          <div className="mb-5 bg-red-950/70 border border-red-500/40 rounded-2xl p-4 text-sm text-red-200 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        {/* بانر الفائز الرسمي */}
        {winnerGoal && activeTab !== 'admin' && (
          <div className="mb-6 rounded-3xl bg-gradient-to-l from-red-600 via-red-700 to-zinc-950 p-5 sm:p-6 border border-red-400/40 shadow-2xl shadow-red-600/20">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-center sm:text-right">
                <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                  <Crown className="w-8 h-8 text-amber-300" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-black bg-black/40 text-amber-300 px-3 py-1 rounded-full mb-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    الفائز الرسمي بجائزة أفضل هدف
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black text-white">
                    الهدف #{winnerGoal.number} — {winnerGoal.playerName}
                  </h2>
                  <p className="text-red-100 text-sm font-semibold">{winnerGoal.teamName}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('results')}
                className="bg-white text-zinc-950 font-black text-xs sm:text-sm px-5 py-2.5 rounded-xl hover:bg-zinc-100 transition shrink-0"
              >
                عرض النسب النهائية
              </button>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* 1. الصفحة الرئيسية                                                 */}
        {/* ================================================================== */}
        {activeTab === 'home' && (
          <div className="space-y-8">
            <section className="relative rounded-3xl bg-gradient-to-b from-zinc-900 to-[#121215] border border-zinc-800/90 p-6 sm:p-10 overflow-hidden shadow-2xl">
              <div className="absolute -top-24 -left-24 w-72 h-72 bg-red-600/20 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-red-600/10 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10 flex flex-col items-center text-center max-w-2xl mx-auto">
                <ContestLogo customUrl={settings.logoUrl} size="lg" />

                <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-zinc-950 border border-zinc-800 text-xs font-bold">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      settings.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                    }`}
                  />
                  <span className={settings.isOpen ? 'text-emerald-400' : 'text-red-400'}>
                    {settings.isOpen ? 'التصويت مفتوح الآن' : 'التصويت مغلق حالياً'}
                  </span>
                </div>

                <h1 className="mt-4 text-3xl sm:text-5xl font-black tracking-tight text-white">
                  {settings.title}
                </h1>
                <p className="mt-2 text-lg sm:text-2xl font-extrabold text-red-500">
                  {settings.subtitle}
                </p>
                <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
                  {settings.description}
                </p>

                {/* بطاقات ملخص المسابقة (بدون إظهار عدد المشاركين أو بياناتهم للجمهور) */}
                <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full max-w-md mt-7">
                  <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-4">
                    <div className="text-2xl sm:text-3xl font-black text-white">{goals.length}</div>
                    <div className="text-xs text-zinc-400 font-bold mt-1">الأهداف المرشحة</div>
                  </div>
                  <button
                    onClick={() => setActiveTab('results')}
                    className="bg-zinc-950/90 hover:border-red-500/50 border border-zinc-800 rounded-2xl p-4 transition flex flex-col items-center justify-center"
                  >
                    <div className="text-xl sm:text-2xl font-black text-red-500 flex items-center gap-1">
                      <Percent className="w-5 h-5" />
                      <span>مباشر</span>
                    </div>
                    <div className="text-xs text-zinc-400 font-bold mt-1">نسب التصويت</div>
                  </button>
                </div>

                {/* حالة تصويت الزائر */}
                <div className="mt-6 w-full max-w-md">
                  {user ? (
                    voteChecking ? (
                      <div className="text-xs text-zinc-400">جاري التحقق من حالة تصويتك...</div>
                    ) : userVoteGoalId ? (
                      <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-2xl p-3.5 text-sm text-emerald-200 font-bold flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        <span>تم تسجيل صوتك بنجاح، شكراً لمشاركتك!</span>
                      </div>
                    ) : (
                      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 text-xs sm:text-sm text-zinc-300 font-semibold">
                        حسابك موثق وجاهز — اختر هدفك المفضل من القائمة أدناه واضغط «صوّت لهذا الهدف».
                      </div>
                    )
                  ) : (
                    <button
                      onClick={handleGoogleLogin}
                      className="w-full py-3.5 px-6 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-sm sm:text-base shadow-xl shadow-red-600/25 transition flex items-center justify-center gap-2"
                    >
                      <span>تسجيل الدخول باستخدام Google للتصويت</span>
                    </button>
                  )}
                </div>

                {/* أزرار إرسال ومشاركة الرابط بلمسة واحدة */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    onClick={handleShareWhatsApp}
                    className="px-4 py-2 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2 transition"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>إرسال عبر WhatsApp</span>
                  </button>
                  <button
                    onClick={handleNativeShare}
                    className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-2 transition"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة عبر Snapchat</span>
                  </button>
                  <button
                    onClick={handleCopyLink}
                    className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-2 transition"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'تم نسخ الرابط' : 'نسخ الرابط'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* قائمة الأهداف المرشحة */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-white">الأهداف المرشحة</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">شاهد الأهداف ثم صوّت لهدف واحد فقط</p>
                </div>
                <button
                  onClick={() => setActiveTab('results')}
                  className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>عرض نسب التصويت</span>
                </button>
              </div>

              {dataLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {[1, 2].map((n) => (
                    <div key={n} className="h-80 rounded-3xl bg-zinc-900/70 animate-pulse border border-zinc-800" />
                  ))}
                </div>
              ) : goals.length === 0 ? (
                <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-10 text-center">
                  <Film className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-white">لا توجد أهداف مضافة حالياً</h3>
                  <p className="text-sm text-zinc-400 mt-1 mb-5">
                    الموقع جاهز ونظيف! يمكنك الآن الدخول إلى لوحة المدير لرفع مقاطع الأهداف المرشحة.
                  </p>
                 {isAdmin && (
                    <button
                      onClick={() => setActiveTab('admin')}
                      className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm px-5 py-2.5 rounded-xl transition"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>الذهاب للوحة المدير لرفع الأهداف</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {goals.map((goal) => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      isUserChoice={userVoteGoalId === goal.id}
                      hasUserVoted={Boolean(userVoteGoalId)}
                      isContestOpen={settings.isOpen}
                      isWinner={settings.winnerGoalId === goal.id}
                      onVote={() => initiateVote(goal)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================== */}
        {/* 2. صفحة الأهداف المرشحة                                            */}
        {/* ================================================================== */}
        {activeTab === 'nominees' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#121215] border border-zinc-800 rounded-3xl p-5">
              <div>
                <h2 className="text-2xl font-black text-white">الأهداف المرشحة ({goals.length})</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                  شغّل الفيديو داخل البطاقة واضغط «صوّت لهذا الهدف» لاختيار الأجمل.
                </p>
              </div>
              {!user && (
                <button
                  onClick={handleGoogleLogin}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition shrink-0"
                >
                  تسجيل الدخول للتصويت
                </button>
              )}
            </div>

            {goals.length === 0 ? (
              <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-10 text-center text-zinc-400">
                لا توجد أهداف مرشحة حالياً. ارفع الأهداف من لوحة المدير للبدء.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {goals.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    isUserChoice={userVoteGoalId === goal.id}
                    hasUserVoted={Boolean(userVoteGoalId)}
                    isContestOpen={settings.isOpen}
                    isWinner={settings.winnerGoalId === goal.id}
                    onVote={() => initiateVote(goal)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* 3. صفحة النتائج المباشرة (تُظهر النسب المئوية فقط للجمهور)         */}
        {/* ================================================================== */}
        {activeTab === 'results' && (
          <div className="space-y-6">
            <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-red-500 mb-1">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                  <span>تحديث تلقائي مباشر</span>
                </div>
                <h2 className="text-2xl font-black text-white">نسب التصويت المباشرة</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  ترتيب الأهداف بناءً على النسبة المئوية لأصوات الجمهور
                </p>
              </div>

              <button
                onClick={handleShareWhatsApp}
                className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-300 font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 transition shrink-0"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة النتيجة</span>
              </button>
            </div>

            {settings.hideResults && !isAdmin ? (
              <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-10 text-center max-w-lg mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-red-600/15 border border-red-500/30 flex items-center justify-center mx-auto mb-4">
                  <EyeOff className="w-8 h-8 text-red-500" />
                </div>
                <h3 className="text-xl font-black text-white mb-2">نسب التصويت مخفية مؤقتاً</h3>
                <p className="text-sm text-zinc-400 leading-relaxed mb-6">
                  قررت إدارة المسابقة إخفاء النسب مؤقتاً لإضفاء الحماس حتى موعد إعلان الفائز، بينما يستمر استقبال أصواتكم بشكل طبيعي.
                </p>
                <button
                  onClick={() => setActiveTab('nominees')}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-sm px-6 py-3 rounded-xl transition"
                >
                  الانتقال للتصويت
                </button>
              </div>
            ) : sortedGoals.length === 0 ? (
              <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-10 text-center text-zinc-400">
                لا توجد أهداف لعرض نسبها حالياً.
              </div>
            ) : (
              <div className="space-y-4">
                {sortedGoals.map((goal, index) => {
                  const pct =
                    computedTotalVotes > 0
                      ? ((goal.votesCount / computedTotalVotes) * 100).toFixed(1)
                      : '0.0';
                  const isLeader = index === 0 && goal.votesCount > 0;

                  return (
                    <div
                      key={goal.id}
                      className={`rounded-3xl p-5 border transition ${
                        isLeader
                          ? 'bg-gradient-to-l from-red-950/40 via-[#121215] to-[#121215] border-red-500/60 shadow-xl shadow-red-600/10'
                          : 'bg-[#121215] border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl font-black text-base flex items-center justify-center shrink-0 ${
                              isLeader
                                ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
                            }`}
                          >
                            {index + 1}
                          </div>

                          {goal.teamLogo && (
                            <img
                              src={goal.teamLogo}
                              alt={goal.teamName}
                              className="w-10 h-10 rounded-full object-cover border border-zinc-700 bg-zinc-900"
                            />
                          )}

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-black text-base sm:text-lg text-white">
                                {goal.playerName}
                              </span>
                              <span className="text-xs font-bold bg-zinc-900 border border-zinc-700 text-zinc-300 px-2.5 py-0.5 rounded-full">
                                هدف #{goal.number}
                              </span>
                              {isLeader && (
                                <span className="inline-flex items-center gap-1 text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 rounded-full">
                                  <Crown className="w-3.5 h-3.5" />
                                  المتصدر
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5">{goal.teamName}</div>
                          </div>
                        </div>

                        {/* إظهار النسبة المئوية فقط للجمهور بدون كشف عدد الأصوات أو المشاركين */}
                        <div className="text-left shrink-0">
                          <div className="text-2xl sm:text-3xl font-black text-white">{pct}%</div>
                          <div className="text-[11px] text-zinc-400 font-bold">نسبة التصويت</div>
                        </div>
                      </div>

                      <div className="w-full h-3.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800/80 p-0.5">
                        <div
                          style={{ width: `${Math.min(100, Number(pct))}%` }}
                          className={`h-full rounded-full transition-all duration-700 ${
                            isLeader
                              ? 'bg-gradient-to-l from-red-500 to-red-700'
                              : 'bg-zinc-600'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* 4. لوحة تحكم المدير الآمنة + رفع المقاطع مباشرة من الجهاز         */}
        {/* ================================================================== */}
        {activeTab === 'admin' && (
          <div className="space-y-6">
            {!user ? (
              <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-8 text-center max-w-md mx-auto">
                <ShieldCheck className="w-12 h-12 text-red-500 mx-auto mb-3" />
                <h2 className="text-xl font-black mb-2">لوحة تحكم المدير</h2>
                <p className="text-sm text-zinc-400 mb-5">
                  الوصول مقتصر على حساب المدير المصرح له على الخادم. يرجى تسجيل الدخول بحساب Google أولاً.
                </p>
                <button
                  onClick={handleGoogleLogin}
                  className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm"
                >
                  تسجيل الدخول باستخدام Google
                </button>
              </div>
            ) : adminChecking ? (
              <div className="text-center py-12 text-zinc-400">جاري التحقق من صلاحيات الخادم...</div>
    ) : !isAdmin ? (
              <div className="bg-[#121215] border border-red-500/40 rounded-3xl p-6 sm:p-8 max-w-xl mx-auto text-center">
                <Lock className="w-10 h-10 text-red-400 mx-auto mb-3" />
                <h2 className="text-xl font-black text-red-400">عذراً، هذه الصفحة مخصصة للإدارة فقط</h2>
              </div>
            ) : (
              /* لوحة المدير الكاملة */
              <div className="space-y-6">
                {/* شريط مشاركة الرابط السريع للمدير */}
                <div className="bg-gradient-to-l from-zinc-900 to-[#121215] border border-zinc-800 rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-black text-white">رابط المسابقة جاهز للإرسال للجمهور</h3>
                    <p className="text-xs text-zinc-400 mt-0.5 break-all" dir="ltr">
                      {window.location.origin}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={handleShareWhatsApp}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>إرسال واتساب</span>
                    </button>
                    <button
                      onClick={handleCopyLink}
                      className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                    </button>
                  </div>
                </div>

                {/* إحصائيات الإدارة */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl p-4">
                    <div className="text-xs text-zinc-400">إجمالي الأصوات (للمدير فقط)</div>
                    <div className="text-2xl font-black text-white mt-1">{computedTotalVotes}</div>
                  </div>
                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl p-4">
                    <div className="text-xs text-zinc-400">عدد الأهداف</div>
                    <div className="text-2xl font-black text-white mt-1">{goals.length}</div>
                  </div>
                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl p-4">
                    <div className="text-xs text-zinc-400">الهدف المتصدر</div>
                    <div className="text-base font-black text-red-500 mt-1 truncate">
                      {leadingGoal ? `#${leadingGoal.number} ${leadingGoal.playerName}` : 'لا يوجد بعد'}
                    </div>
                  </div>
                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl p-4">
                    <div className="text-xs text-zinc-400">حالة التصويت</div>
                    <div className={`text-base font-black mt-1 ${settings.isOpen ? 'text-emerald-400' : 'text-red-400'}`}>
                      {settings.isOpen ? 'مفتوح للجمهور' : 'مغلق'}
                    </div>
                  </div>
                </div>

                {/* مفاتيح التحكم الفوري */}
                <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-5 sm:p-6">
                  <h3 className="text-lg font-black mb-4 flex items-center gap-2">
                    <Settings className="w-5 h-5 text-red-500" />
                    <span>التحكم الفوري في المسابقة</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      onClick={() => handleToggleSetting('isOpen', !settings.isOpen)}
                      className={`p-4 rounded-2xl border font-bold text-sm flex items-center justify-between transition ${
                        settings.isOpen
                          ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                          : 'bg-red-950/30 border-red-500/40 text-red-200'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {settings.isOpen ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                        <span>{settings.isOpen ? 'التصويت مفتوح (اضغط للإغلاق)' : 'التصويت مغلق (اضغط للفتح)'}</span>
                      </span>
                    </button>

                    <button
                      onClick={() => handleToggleSetting('hideResults', !settings.hideResults)}
                      className={`p-4 rounded-2xl border font-bold text-sm flex items-center justify-between transition ${
                        settings.hideResults
                          ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-200'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {settings.hideResults ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        <span>
                          {settings.hideResults
                            ? 'النسب مخفية عن الجمهور (اضغط للإظهار)'
                            : 'النسب ظاهرة للجمهور (اضغط للإخفاء)'}
                        </span>
                      </span>
                    </button>
                  </div>
                </div>

                {/* نموذج إضافة / تعديل هدف مع خيار رفع مقطع الفيديو مباشرة من الجهاز */}
                <form
                  onSubmit={handleSaveGoal}
                  className="bg-[#121215] border border-zinc-800 rounded-3xl p-5 sm:p-6 space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-black flex items-center gap-2">
                      <Plus className="w-5 h-5 text-red-500" />
                      <span>{editingGoalId ? 'تعديل بيانات الهدف' : 'رفع هدف مرشح جديد'}</span>
                    </h3>
                    {editingGoalId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoalId(null);
                          setGoalForm({ number: '', playerName: '', teamName: '', teamLogo: '', videoUrl: '' });
                          setUploadedFileName('');
                        }}
                        className="text-xs text-zinc-400 hover:text-white"
                      >
                        إلغاء التعديل
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-400 mb-1.5">رقم الهدف *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder={`مثال: ${nextSuggestedNumber}`}
                        value={goalForm.number}
                        onChange={(e) => setGoalForm({ ...goalForm, number: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-400 mb-1.5">اسم اللاعب *</label>
                      <input
                        type="text"
                        required
                        placeholder="أدخل اسم اللاعب"
                        value={goalForm.playerName}
                        onChange={(e) => setGoalForm({ ...goalForm, playerName: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-400 mb-1.5">اسم الفريق *</label>
                      <input
                        type="text"
                        required
                        placeholder="أدخل اسم الفريق"
                        value={goalForm.teamName}
                        onChange={(e) => setGoalForm({ ...goalForm, teamName: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                      />
                    </div>
                  </div>

                  {/* اختيار طريقة إرفاق الفيديو: رفع ملف مباشر من الجهاز أو لصق رابط */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-xs font-bold text-zinc-300">مقطع فيديو الهدف *</label>
                      <div className="inline-flex bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setVideoInputMode('upload')}
                          className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                            videoInputMode === 'upload'
                              ? 'bg-red-600 text-white'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          <span>رفع مقطع من الجهاز</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoInputMode('link')}
                          className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                            videoInputMode === 'link'
                              ? 'bg-red-600 text-white'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>لصق رابط فيديو</span>
                        </button>
                      </div>
                    </div>

                    {videoInputMode === 'upload' ? (
                      <div className="border-2 border-dashed border-zinc-800 hover:border-red-500/60 rounded-2xl p-6 bg-zinc-950/70 text-center transition">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="video/*"
                          onChange={handleDirectVideoUpload}
                          disabled={uploadingVideo}
                          className="hidden"
                          id="goal-video-upload"
                        />
                        <label
                          htmlFor="goal-video-upload"
                          className="cursor-pointer flex flex-col items-center justify-center"
                        >
                          <div className="w-12 h-12 rounded-2xl bg-red-600/15 border border-red-500/30 flex items-center justify-center mb-3">
                            <UploadCloud className="w-6 h-6 text-red-500" />
                          </div>
                          <span className="text-sm font-black text-white">
                            {uploadingVideo
                              ? `جاري رفع المقطع... ${uploadProgress}%`
                              : uploadedFileName
                              ? `تم اختيار: ${uploadedFileName}`
                              : 'اضغط هنا لاختيار مقطع الفيديو من الاستوديو أو الجهاز'}
                          </span>
                          <span className="text-xs text-zinc-400 mt-1">
                            يدعم صيغ MP4, MOV, WebM (حتى 100 ميجابايت للمقطع الواحد)
                          </span>
                        </label>

                        {uploadingVideo && (
                          <div className="w-full max-w-md mx-auto mt-4">
                            <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                              <div
                                style={{ width: `${uploadProgress}%` }}
                                className="h-full bg-red-600 transition-all duration-200"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <input
                        type="url"
                        dir="ltr"
                        placeholder="https://youtube.com/watch?v=... أو رابط الفيديو المباشر"
                        value={goalForm.videoUrl}
                        onChange={(e) => setGoalForm({ ...goalForm, videoUrl: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none text-left"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                      رابط شعار الفريق (اختياري)
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      placeholder="https://example.com/team-logo.png"
                      value={goalForm.teamLogo}
                      onChange={(e) => setGoalForm({ ...goalForm, teamLogo: e.target.value })}
                      className="w-full bg-zinc-950 border border-zinc-800 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none text-left"
                    />
                  </div>

                  {/* معاينة فورية للفيديو قبل النشر */}
                  {goalForm.videoUrl.trim() && (
                    <div className="max-w-md rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950">
                      <div className="px-3 py-1.5 text-[11px] font-bold text-emerald-400 bg-zinc-900/80 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>معاينة الفيديو الجاهز للنشر:</span>
                      </div>
                      <GoalVideoPlayer videoUrl={goalForm.videoUrl} title="معاينة الهدف" />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingGoal || uploadingVideo}
                    className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-black text-sm px-6 py-3 rounded-xl transition"
                  >
                    {savingGoal
                      ? 'جاري النشر...'
                      : editingGoalId
                      ? 'حفظ التعديلات'
                      : 'نشر الهدف في المسابقة'}
                  </button>
                </form>

                {/* متابعة الأهداف وإعلان الفائز */}
                <div className="bg-[#121215] border border-zinc-800 rounded-3xl p-5 sm:p-6">
                  <h3 className="text-lg font-black mb-4">متابعة الأهداف المرشحة والنسب</h3>
                  {sortedGoals.length === 0 ? (
                    <p className="text-sm text-zinc-400">لا توجد أهداف مضافة بعد.</p>
                  ) : (
                    <div className="space-y-3">
                      {sortedGoals.map((goal) => {
                        const pct =
                          computedTotalVotes > 0
                            ? ((goal.votesCount / computedTotalVotes) * 100).toFixed(1)
                            : '0.0';
                        const isDeclaredWinner = settings.winnerGoalId === goal.id;

                        return (
                          <div
                            key={goal.id}
                            className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="bg-red-600 text-white text-xs font-black px-2.5 py-0.5 rounded-full">
                                  #{goal.number}
                                </span>
                                <span className="font-bold text-white">{goal.playerName}</span>
                                <span className="text-xs text-zinc-400">({goal.teamName})</span>
                                {isDeclaredWinner && (
                                  <span className="text-xs font-black bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full">
                                    الفائز المعلن
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-zinc-400 mt-1.5">
                                النسبة: <strong className="text-red-400">{pct}%</strong> — عدد الأصوات (للمدير):{' '}
                                <strong className="text-white">{goal.votesCount}</strong>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => handleDeclareWinner(isDeclaredWinner ? '' : goal.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1 ${
                                  isDeclaredWinner
                                    ? 'bg-amber-500 text-zinc-950 border-amber-400'
                                    : 'bg-zinc-900 hover:bg-zinc-800 text-amber-300 border-zinc-700'
                                }`}
                              >
                                <Crown className="w-3.5 h-3.5" />
                                <span>{isDeclaredWinner ? 'إلغاء التتويج' : 'إعلان كفائز'}</span>
                              </button>
                              <button
                                onClick={() => handleEditGoalClick(goal)}
                                className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800"
                                title="تعديل"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteGoal(goal)}
                                className="p-2 rounded-xl bg-red-950/50 hover:bg-red-900/60 text-red-400 border border-red-500/30"
                                title="حذف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* تخصيص عنوان وشعار المسابقة */}
                <form
                  onSubmit={handleSaveContestInfo}
                  className="bg-[#121215] border border-zinc-800 rounded-3xl p-5 sm:p-6 space-y-4"
                >
                  <h3 className="text-lg font-black">تخصيص هوية وشعار المسابقة</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-400 mb-1.5">اسم المسابقة</label>
                      <input
                        type="text"
                        value={settingsForm.title}
                        onChange={(e) => setSettingsForm({ ...settingsForm, title: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-400 mb-1.5">العبارة الرئيسية</label>
                      <input
                        type="text"
                        value={settingsForm.subtitle}
                        onChange={(e) => setSettingsForm({ ...settingsForm, subtitle: e.target.value })}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                      رابط الشعار المخصص (اتركه فارغاً لاستخدام الشعار الافتراضي)
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      placeholder="https://example.com/my-award-logo.png"
                      value={settingsForm.logoUrl}
                      onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-400 mb-1.5">وصف المسابقة</label>
                    <textarea
                      rows="2"
                      value={settingsForm.description}
                      onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="bg-white hover:bg-zinc-200 text-zinc-950 font-black text-sm px-6 py-2.5 rounded-xl transition"
                  >
                    {savingSettings ? 'جاري الحفظ...' : 'حفظ الهوية والشعار'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </main>

      {/* قسم رعاة التميز */}
   <section className="max-w-5xl w-full mx-auto px-4 mt-12">
     <div className="text-center mb-6">
       <span className="inline-block text-amber-400 text-xs font-bold bg-amber-500/10 border border-amber-500/30 px-4 py-1.5 rounded-full mb-2">
         شركاء النجاح
       </span>
       <h2 className="text-2xl sm:text-3xl font-black text-white">
         رعاة التميز
       </h2>
     </div>

     <div className="bg-[#121215] border border-amber-500/30 rounded-3xl p-3 sm:p-5 shadow-[0_0_40px_rgba(245,158,11,0.12)]">
       <div className="overflow-hidden rounded-2xl border border-zinc-800/80">
         <img
           src="https://res.cloudinary.com/rskjobor/image/upload/f_auto/q_auto/WhatsApp_Image_2026-12-08_at_8.18.02_PM.jpg"
           alt="رعاة التميز"
           className="w-full h-auto object-cover block"
           loading="lazy"
         />
       </div>
     </div>
   </section>

      {/* الفوتر */}
      <footer className="max-w-5xl w-full mx-auto px-4 mt-12 pt-6 border-t border-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
        <div>© {new Date().getFullYear()} {settings.title} — جميع الحقوق محفوظة</div>
        <button
          onClick={() => setActiveTab('admin')}
          className="text-zinc-500 hover:text-zinc-300 transition flex items-center gap-1"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>الإدارة</span>
        </button>
      </footer>

      {/* شريط التنقل السفلي للجوال */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#09090B]/95 backdrop-blur-xl border-t border-zinc-800 px-2 py-2">
        <div className="grid grid-cols-3 gap-1 max-w-md mx-auto">
          <button
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-bold transition ${
              activeTab === 'home' ? 'text-red-500 bg-red-600/10' : 'text-zinc-400'
            }`}
          >
            <Home className="w-5 h-5 mb-0.5" />
            <span>الرئيسية</span>
          </button>
          <button
            onClick={() => setActiveTab('nominees')}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-bold transition ${
              activeTab === 'nominees' ? 'text-red-500 bg-red-600/10' : 'text-zinc-400'
            }`}
          >
            <Film className="w-5 h-5 mb-0.5" />
            <span>الأهداف</span>
          </button>
          <button
            onClick={() => setActiveTab('results')}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-bold transition ${
              activeTab === 'results' ? 'text-red-500 bg-red-600/10' : 'text-zinc-400'
            }`}
          >
            <BarChart3 className="w-5 h-5 mb-0.5" />
            <span>النسب</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

// ============================================================================
// 4. مكون بطاقة الهدف الرياضي
// ============================================================================

function GoalCard({ goal, isUserChoice, hasUserVoted, isContestOpen, isWinner, onVote }) {
  return (
    <article
      className={`rounded-3xl bg-[#121215] border overflow-hidden flex flex-col transition shadow-xl ${
        isWinner
          ? 'border-amber-400/70 shadow-amber-500/10'
          : isUserChoice
          ? 'border-emerald-500/60 shadow-emerald-500/10'
          : 'border-zinc-800 hover:border-zinc-700'
      }`}
    >
      <div className="relative">
        <GoalVideoPlayer videoUrl={goal.videoUrl} title={`هدف ${goal.playerName}`} />

        <div className="absolute top-3 right-3 z-10 bg-red-600 text-white font-black text-xs px-3 py-1.5 rounded-full shadow-lg">
          هدف #{goal.number}
        </div>

        {isWinner && (
          <div className="absolute bottom-3 right-3 z-10 bg-amber-400 text-zinc-950 font-black text-xs px-3 py-1 rounded-full flex items-center gap-1 shadow-lg">
            <Crown className="w-3.5 h-3.5" />
            <span>الهدف الفائز</span>
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {goal.teamLogo ? (
              <img
                src={goal.teamLogo}
                alt={goal.teamName}
                className="w-11 h-11 rounded-full object-cover border border-zinc-700 bg-zinc-900 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-red-500" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-black text-lg text-white truncate">{goal.playerName}</h3>
              <p className="text-xs sm:text-sm text-zinc-400 font-semibold truncate">{goal.teamName}</p>
            </div>
          </div>
        </div>

        {isUserChoice ? (
          <div className="w-full py-3 px-4 rounded-2xl bg-emerald-600/15 border border-emerald-500/40 text-emerald-300 font-black text-sm flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>تم التصويت لهذا الهدف</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={!isContestOpen || hasUserVoted}
            onClick={onVote}
            className={`w-full py-3.5 px-4 rounded-2xl font-black text-sm transition flex items-center justify-center gap-2 ${
              !isContestOpen
                ? 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed'
                : hasUserVoted
                ? 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed'
                : 'bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white shadow-lg shadow-red-600/20'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>
              {!isContestOpen
                ? 'التصويت مغلق'
                : hasUserVoted
                ? 'تم استخدام صوتك'
                : 'صوّت لهذا الهدف'}
            </span>
          </button>
        )}
      </div>
    </article>
  );
}
