import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Diamond,
  Flame,
  Heart,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Tv,
  Upload,
  Wallet,
  X,
  Zap
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.js';
import { INSTAPAY_NUMBER } from './DonationsModal.jsx';

export const CREDIT_PLANS = [
  {
    id: 'no_ads_40',
    name: 'إزالة الإعلانات (شهرياً) 🚫',
    priceEgp: 40,
    credits: 100,
    isMonthly: true,
    perks: 'إزالة كل الإعلانات من التطبيق والريلز والمتاجر لمدة شهر كامل + 100 كريدت هدية!'
  },
  {
    id: 'vip_chat_100',
    name: 'لقب واسم VIP في الشات (شهرياً) 👑',
    priceEgp: 100,
    credits: 200,
    isMonthly: true,
    popular: true,
    perks: 'إزالة كل الإعلانات + تاج 👑 VIP دهبي + اسم ملون ومميز في الشات العام وكل الغرف والمتاجر لمدة شهر + 200 كريدت!'
  },
  {
    id: 'starter_100',
    name: 'باقة البداية',
    priceEgp: 100,
    credits: 1500,
    perks: 'أوفر 50% من المفرد (بدل 1,000 كريدت) • 150 رسالة أو 60 صورة AI'
  },
  {
    id: 'pro_500',
    name: 'باقة المحترفين',
    priceEgp: 500,
    credits: 9000,
    popular: true,
    perks: 'أوفر 80% من المفرد (بدل 5,000 كريدت) • 900 رسالة + صور وألعاب 2D/3D'
  },
  {
    id: 'creator_1000',
    name: 'باقة المبدعين',
    priceEgp: 1000,
    credits: 22000,
    perks: 'أكتر من ضعف المفرد (+120% بونص بدل 10,000 كريدت) • 2,200 رسالة + أولوية سرعة'
  },
  {
    id: 'vip_1500',
    name: 'باقة الأساطير VIP',
    priceEgp: 1500,
    credits: 45000,
    perks: '3 أضعاف المفرد! (+200% بونص بدل 15,000 كريدت) • 4,500 رسالة + دعم مباشر'
  },
  {
    id: 'lifetime_5000',
    name: 'باقة الملوك مدى الحياة 👑',
    priceEgp: 5000,
    credits: 999999,
    isLifetime: true,
    perks: 'استخدام غير محدود مدى الحياة ∞ — رسائل وصور وألعاب ولايف فويس بلا حدود أبداً!'
  }
];

const EXTRA_PRESETS = [
  { units: 1, credits: 100, priceEgp: 10 },
  { units: 2, credits: 200, priceEgp: 20 },
  { units: 3, credits: 300, priceEgp: 30 },
  { units: 5, credits: 500, priceEgp: 50 }
];

export default function PricingModal({
  user,
  isOwner,
  quota,
  buildApiHeaders,
  onClose,
  onRefreshQuota,
  onQuotaUpdate,
  onOpenRewardAd,
  onOpenDonations
}) {
  const [purchaseType, setPurchaseType] = useState('extra'); // extra (100 credits = 10 EGP) | plans
  const [extraUnits, setExtraUnits] = useState(1); // 1 unit = 100 credits = 10 EGP
  const [selectedPlan, setSelectedPlan] = useState(CREDIT_PLANS[1]);
  const [transferRef, setTransferRef] = useState('');
  const [copiedNum, setCopiedNum] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingReceipt, setVerifyingReceipt] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState('');
  const [payMethod, setPayMethod] = useState('card'); // card (Visa/MC/Meeza) | instapay
  const [cardEnabled, setCardEnabled] = useState(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);
  const [tab, setTab] = useState('shop'); // shop | admin
  const [requests, setRequests] = useState([]);
  const receiptInputRef = useRef(null);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d) => setCardEnabled(Boolean(d?.cardEnabled)))
      .catch(() => setCardEnabled(false));
  }, []);

  const handleCopyInstaPay = async () => {
    try {
      await navigator.clipboard.writeText(INSTAPAY_NUMBER);
      setCopiedNum(true);
      setTimeout(() => setCopiedNum(false), 1800);
    } catch {
      // Ignore
    }
  };

  const extraCredits = extraUnits * 100;
  const extraPriceEgp = extraUnits * 10;

  const activeOrder =
    purchaseType === 'extra'
      ? { id: 'extra_credits', credits: extraCredits, priceEgp: extraPriceEgp, label: 'كريدت زيادة' }
      : { id: selectedPlan.id, credits: selectedPlan.credits, priceEgp: selectedPlan.priceEgp, label: selectedPlan.name };

  const handleVisaCheckout = async () => {
    if (!user) {
      setNoticeError(true);
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان الكريدت ينزل على حسابك فور الدفع.');
      return;
    }
    setCardBusy(true);
    setNoticeError(false);
    setNotice('💳 جاري فتح بوابة الدفع الآمنة (فيزا / ماستركارد / ميزة)...');
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/paymob/create-checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          kind: 'credits',
          planId: activeOrder.id,
          amountEgp: activeOrder.priceEgp
        })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data?.checkoutUrl) {
        setNoticeError(true);
        setNotice(data?.error || 'تعذر فتح بوابة الفيزا حالياً — تقدر تدفع فوراً بإنستاباي!');
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch {
      setNoticeError(true);
      setNotice('تعذر الاتصال ببوابة الدفع، جرب تاني بعد ثواني.');
    } finally {
      setCardBusy(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    const q = isOwner
      ? query(collection(db, 'upgradeRequests'))
      : query(collection(db, 'upgradeRequests'), where('ownerId', '==', user.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setRequests(items);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'upgradeRequests');
        } catch {
          // Ignore UI error
        }
      }
    );
    return () => unsub();
  }, [user, isOwner]);

  const handleReceiptPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!user) {
      setNoticeError(true);
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان نفحص التحويل ونضيف الكريدت لحسابك.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setNoticeError(true);
      setNotice('ارفع صورة سكرين شوت لإيصال إنستاباي.');
      return;
    }

    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
    if (!base64) return;

    setReceiptPreview(dataUrl);
    setVerifyingReceipt(true);
    setNoticeError(false);
    setNotice('🤖 جاري فحص سكرين شوت إنستاباي بالذكاء الاصطناعي والتأكد من التحويل...');

    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/verify-instapay', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
          expectedAmountEgp: activeOrder.priceEgp,
          planId: activeOrder.id,
          kind: 'credits'
        })
      });
      const data = await r.json().catch(() => ({}));

      if (!r.ok || !data?.verified) {
        setNoticeError(true);
        setNotice(data?.error || 'لم نتمكن من تأكيد إيصال إنستاباي. تأكد إنه واضح ومحوّل على 01149893734.');
        return;
      }

      if (data?.quota) onQuotaUpdate?.(data.quota);
      setNoticeError(false);
      setNotice(data.message || `تم التفعيل الفوري! +${activeOrder.credits} كريدت 🎉`);

      // Also save audit record in Firestore for developer log
      const now = Date.now();
      const refTag = `${data.autoApproved ? 'AI-AUTO' : 'AI-CHECK'}: ${data.referenceNumber || 'receipt'}`.slice(0, 110);
      addDoc(collection(db, 'upgradeRequests'), {
        ownerId: user.uid,
        userEmail: user.email || '',
        userName: (user.displayName || 'مستخدم').slice(0, 110),
        planId: activeOrder.id,
        amountEgp: activeOrder.priceEgp,
        credits: activeOrder.credits,
        paymentMethod: 'instapay',
        transferRef: refTag,
        status: 'pending',
        createdAt: now,
        updatedAt: now
      }).catch(() => {});
    } catch {
      setNoticeError(true);
      setNotice('حصلت مشكلة أثناء فحص الصورة، جرب تاني.');
    } finally {
      setVerifyingReceipt(false);
    }
  };

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      setNoticeError(true);
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان تشحن كريدت لحسابك.');
      return;
    }
    const cleanRef = transferRef.trim();
    if (cleanRef.length < 3) {
      setNoticeError(true);
      setNotice('اكتب اسم حساب إنستاباي أو رقم التليفون اللي حوّلت منه على 01149893734.');
      return;
    }

    setSubmitting(true);
    setNoticeError(false);
    setNotice('');
    try {
      const now = Date.now();
      await addDoc(collection(db, 'upgradeRequests'), {
        ownerId: user.uid,
        userEmail: user.email || '',
        userName: (user.displayName || 'مستخدم').slice(0, 110),
        planId: activeOrder.id,
        amountEgp: activeOrder.priceEgp,
        credits: activeOrder.credits,
        paymentMethod: 'instapay',
        transferRef: cleanRef.slice(0, 110),
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });

      // Trigger instant Telegram alert for Karim
      if (buildApiHeaders) {
        buildApiHeaders(true)
          .then((headers) =>
            fetch('/api/notify-telegram', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                kind: 'credits',
                amountEgp: activeOrder.priceEgp,
                credits: activeOrder.credits,
                transferRef: cleanRef
              })
            })
          )
          .catch(() => {});
      }

      setTransferRef('');
      setNotice('تم إرسال طلب الشحن وإشعار للمطوّر كريم فوراً! تقدر كمان ترفع سكرين شوت الإيصال فوق للتفعيل التلقائي في ثواني ⚡');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'upgradeRequests');
      } catch {
        setNoticeError(true);
        setNotice('حصلت مشكلة أثناء إرسال الطلب، جرب تاني.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveRequest = async (reqItem) => {
    if (!isOwner) return;
    try {
      const now = Math.max(Date.now(), Number(reqItem.createdAt || 0));
      const walletRef = doc(db, 'wallets', reqItem.ownerId);
      const reqRef = doc(db, 'upgradeRequests', reqItem.id);
      const snap = await getDoc(walletRef);
      const currentBonus = snap.exists() ? Math.trunc(Number(snap.data()?.bonusCredits || 0)) : 0;
      const existingPlan = snap.exists() ? snap.data()?.plan || 'free' : 'free';
      const nextPlan = reqItem.planId === 'extra_credits' ? existingPlan : reqItem.planId;
      const addedCredits = Math.trunc(Number(reqItem.credits || 0));

      const batch = writeBatch(db);
      batch.set(walletRef, {
        uid: reqItem.ownerId,
        email: reqItem.userEmail || '',
        plan: nextPlan,
        bonusCredits: Math.min(1000000, Math.max(0, currentBonus + addedCredits)),
        updatedAt: now
      });
      batch.update(reqRef, {
        status: 'approved',
        updatedAt: now
      });
      await batch.commit();
      onRefreshQuota?.();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `upgradeRequests/${reqItem.id}`);
      } catch {
        setNotice('تعذر تفعيل الطلب.');
      }
    }
  };

  return (
    <div className="modal-backdrop cyber-pricing-backdrop" onClick={onClose}>
      <div className="modal pricing-modal cyber-pricing-modal" dir="rtl" onClick={(e) => e.stopPropagation()}>
        {/* Top Bar: Wallet | Title | Back */}
        <div className="pr-topbar">
          <span className="pr-circle-ico gold">
            <Wallet size={18} />
          </span>
          <div className="pr-title-center">
            <h3>شحن الكريدت والباقات</h3>
            <span>شحن سريع • آمن • بأسعار مميزة</span>
          </div>
          <button type="button" className="pr-circle-ico" onClick={onClose} aria-label="رجوع">
            <ArrowRight size={18} />
          </button>
        </div>

        <div className="pr-scroll-body">
          {/* Neon Hero Card */}
          <div className="pr-hero-card">
            <div className="pr-hero-text">
              <strong>زيد رصيدك الآن</strong>
              <span>واستمتع بكل مميزات</span>
              <em className="pr-hero-brand">ChatEGY</em>
            </div>
            <div className="pr-hero-visual" aria-hidden="true">
              <Crown size={28} className="pr-v-crown" />
              <div className="pr-v-wallet">
                <Wallet size={36} />
                <span>ChatEGY</span>
              </div>
              <Diamond size={18} className="pr-v-gem1" />
              <Coins size={22} className="pr-v-coins" />
            </div>
          </div>

          {/* Current Balance Neon Card */}
          <div className="pr-balance-card">
            <div className="pr-bal-info">
              <span className="pr-bal-label">
                <Zap size={13} color="#facc15" /> رصيدك الحالي
              </span>
              <strong className="pr-bal-val">
                {quota?.isUnlimited ? '∞ غير محدود' : `${quota?.credits || 0} كريدت`}
              </strong>
              <small>الرسالة = 10 كريدت • صورة AI = 25 كريدت • فيديو AI = 50 كريدت</small>
            </div>
            <div className="pr-bal-emblem">
              <Crown size={18} color="#fde047" />
              <Diamond size={26} color="#c084fc" />
            </div>
          </div>

          {/* Rewarded Video Ad Banner (kept intact!) */}
          <div className="reward-ad-banner pr-neon-banner">
            <div>
              <strong>🎬 كريدت مجاني بمشاهدة فيديو إعلاني</strong>
              <small>
                شاهد فيديو قصير واحصل فوراً على <strong>+10 كريدت</strong> مجاناً
                {typeof quota?.adsWatchedToday === 'number' && quota.adsWatchedToday > 0
                  ? ` (شاهدت ${quota.adsWatchedToday} إعلان اليوم — بلا حدود!)`
                  : ' (بلا حدود يومياً!)'}
              </small>
            </div>
            <button
              type="button"
              className="wb-next-btn"
              onClick={() => {
                onClose?.();
                onOpenRewardAd?.();
              }}
            >
              <Tv size={14} /> شاهد فيديو (+10)
            </button>
          </div>

          {isOwner && (
            <div className="pricing-tabs">
              <button
                type="button"
                className={`wb-btn ${tab === 'shop' ? 'active' : ''}`}
                onClick={() => setTab('shop')}
              >
                <Crown size={14} /> الكريدت والباقات
              </button>
              <button
                type="button"
                className={`wb-btn ${tab === 'admin' ? 'active' : ''}`}
                onClick={() => setTab('admin')}
              >
                <ShieldCheck size={14} /> لوحة المطوّر ({requests.filter((r) => r.status === 'pending').length} طلب)
              </button>
            </div>
          )}

          {tab === 'shop' ? (
            <>
              <div className="pr-section-divider">
                <span className="pr-div-line" />
                <strong>
                  <Diamond size={15} color="#c084fc" /> باقات الشحن
                </strong>
                <span className="pr-div-line" />
              </div>

              <div className="pricing-tabs">
                <button
                  type="button"
                  className={`wb-btn ${purchaseType === 'extra' ? 'active' : ''}`}
                  onClick={() => setPurchaseType('extra')}
                >
                  <Coins size={14} /> كريدت زيادة (100 بـ 10 ج.م)
                </button>
                <button
                  type="button"
                  className={`wb-btn ${purchaseType === 'plans' ? 'active' : ''}`}
                  onClick={() => setPurchaseType('plans')}
                >
                  <Crown size={14} /> الباقات الكبيرة (100 – 5000 ج.م)
                </button>
              </div>

              {purchaseType === 'extra' ? (
                <div className="extra-credits-box pr-extra-wrap">
                  <div className="pr-presets-grid">
                    {EXTRA_PRESETS.slice().reverse().map((p) => {
                      const isPopular = p.credits === 500;
                      const isSelected = extraUnits === p.units;
                      return (
                        <button
                          key={p.units}
                          type="button"
                          className={`pr-pack-card ${isPopular ? 'popular' : ''} ${isSelected ? 'selected' : ''}`}
                          onClick={() => setExtraUnits(p.units)}
                        >
                          {isPopular && (
                            <span className="pr-popular-tag">
                              <Flame size={11} /> الأكثر طلباً
                            </span>
                          )}
                          <div className="pr-pack-row">
                            <div className="pr-pack-meta">
                              <strong>+{p.credits} كريدت</strong>
                              <span>{p.priceEgp} ج.م</span>
                            </div>
                            <div className="pr-pack-ico">
                              <Coins size={24} color="#facc15" />
                              <Diamond size={18} color="#c084fc" />
                            </div>
                          </div>
                          <span className={`pr-pack-cta ${isPopular ? 'gold' : ''}`}>
                            <Zap size={12} /> {isSelected ? 'مختار ✓' : 'شحن الآن'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                <div className="extra-stepper">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setExtraUnits((u) => Math.max(1, u - 1))}
                    aria-label="تقليل 100 كريدت"
                  >
                    <Minus size={16} />
                  </button>
                  <div className="extra-stepper-val">
                    <strong>+{extraCredits.toLocaleString()} كريدت زيادة</strong>
                    <span>الإجمالي: {extraPriceEgp.toLocaleString()} ج.م</span>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setExtraUnits((u) => Math.min(100, u + 1))}
                    aria-label="زيادة 100 كريدت"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="plans-grid">
                {CREDIT_PLANS.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    className={`plan-card ${selectedPlan.id === plan.id ? 'active' : ''}`}
                    onClick={() => setSelectedPlan(plan)}
                  >
                    {plan.popular && <span className="plan-tag">الأكثر طلباً</span>}
                    {plan.isLifetime && <span className="plan-tag">مدى الحياة ∞</span>}
                    <div className="plan-price">{plan.priceEgp.toLocaleString()} ج.م</div>
                    <div className="plan-name">{plan.name}</div>
                    <div className="plan-credits">
                      {plan.isLifetime ? 'غير محدود مدى الحياة ∞' : `+${plan.credits.toLocaleString()} كريدت`}
                    </div>
                    <div className="plan-perks">{plan.perks}</div>
                  </button>
                ))}
              </div>
            )}

            <div className="pricing-tabs" style={{ marginBottom: 4 }}>
              <button
                type="button"
                className={`wb-btn ${payMethod === 'card' ? 'active' : ''}`}
                onClick={() => {
                  setPayMethod('card');
                  setNotice('');
                }}
              >
                <CreditCard size={14} /> فيزا / ماستركارد / ميزة (دفع مباشر)
              </button>
              <button
                type="button"
                className={`wb-btn ${payMethod === 'instapay' ? 'active' : ''}`}
                onClick={() => {
                  setPayMethod('instapay');
                  setNotice('');
                }}
              >
                📱 إنستاباي ({INSTAPAY_NUMBER})
              </button>
            </div>

            {payMethod === 'card' ? (
              <div className="checkout-box">
                <div className="ai-verify-box" style={{ gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text)' }}>
                      <CreditCard size={17} color="#38bdf8" />
                      الدفع المباشر بالفيزا / ماستركارد / ميزة
                    </strong>
                    <span style={{ fontSize: '0.78rem', color: '#4ade80', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Lock size={13} /> بوابة Paymob مصر المشفّرة 100%
                    </span>
                  </div>
                  <small style={{ color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    هتتحول فوراً لصفحة الدفع البنكية الآمنة (3D Secure)، وبمجرد الدفع بيتضاف{' '}
                    <strong>+{activeOrder.credits.toLocaleString()} كريدت</strong> على حسابك تلقائياً في نفس الثانية!
                  </small>

                  <button
                    type="button"
                    className="btn-primary ai-verify-btn"
                    disabled={cardBusy || cardEnabled === false}
                    onClick={handleVisaCheckout}
                  >
                    <CreditCard size={16} />
                    {cardBusy
                      ? 'جاري فتح بوابة الفيزا...'
                      : cardEnabled === false
                        ? 'بوابة الفيزا قيد التفعيل (استخدم إنستاباي الآن)'
                        : `ادفع ${activeOrder.priceEgp.toLocaleString()} ج.م بالفيزا الآن ⚡`}
                  </button>

                  {cardEnabled === false && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setPayMethod('instapay')}
                    >
                      التبديل للدفع الفوري بإنستاباي ({INSTAPAY_NUMBER})
                    </button>
                  )}
                </div>

                {notice && (
                  <div className={`pricing-notice ${noticeError ? 'error' : ''}`}>{notice}</div>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    onClose?.();
                    onOpenDonations?.();
                  }}
                >
                  <Heart size={14} color="#fb7185" style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                  عايز تتبرع وتدخل لوحة شرف المتبرعين؟ 🏆
                </button>
              </div>
            ) : (
            <form className="checkout-box" onSubmit={handleRequestSubmit}>
              <div className="instapay-card">
                <div>
                  <strong>التحويل عبر إنستاباي (InstaPay) على الرقم:</strong>
                  <div className="instapay-number-row">
                    <span className="instapay-number" dir="ltr">{INSTAPAY_NUMBER}</span>
                    <button type="button" className="game-btn" onClick={handleCopyInstaPay}>
                      {copiedNum ? <Check size={13} /> : <Copy size={13} />}
                      {copiedNum ? 'اتنسخ!' : 'نسخ الرقم'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Instant AI Receipt Verification Upload */}
              <div className="ai-verify-box">
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleReceiptPick}
                />
                <button
                  type="button"
                  className="btn-primary ai-verify-btn"
                  disabled={verifyingReceipt}
                  onClick={() => receiptInputRef.current?.click()}
                >
                  <Upload size={16} />
                  {verifyingReceipt
                    ? 'جاري فحص الإيصال بالذكاء الاصطناعي...'
                    : `ارفع سكرين شوت إنستاباي للتفعيل التلقائي الفوري (+${activeOrder.credits.toLocaleString()} كريدت) ⚡`}
                </button>
                <small>شات إيجي بيفحص إيصال التحويل لـ 01149893734 بالـ AI وينزلك الكريدت في 3 ثواني تلقائياً!</small>
                {receiptPreview && (
                  <img src={receiptPreview} alt="إيصال إنستاباي" className="receipt-thumb" />
                )}
              </div>

              {notice && (
                <div className={`pricing-notice ${noticeError ? 'error' : ''}`}>{notice}</div>
              )}

              <div className="manual-divider">أو ابعت رقمك للمراجعة اليدوية من المطوّر:</div>

              <input
                type="text"
                value={transferRef}
                onChange={(e) => setTransferRef(e.target.value)}
                placeholder="اكتب حساب إنستاباي أو رقمك اللي حوّلت منه للتأكيد..."
                style={{ direction: 'rtl' }}
              />

              <button type="submit" className="btn-secondary" disabled={submitting}>
                <Sparkles size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                {submitting
                  ? 'جاري إرسال الطلب...'
                  : `إرسال للمراجعة اليدوية (${activeOrder.priceEgp} ج.م)`}
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onClose?.();
                  onOpenDonations?.();
                }}
              >
                <Heart size={14} color="#fb7185" style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                عايز تتبرع وتدخل لوحة شرف المتبرعين؟ 🏆
              </button>
            </form>
            )}
          </>
        ) : (
          <div className="admin-req-list">
            {requests.length === 0 ? (
              <div className="conv-empty">مفيش طلبات شحن دلوقتي.</div>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="admin-req-item">
                  <div>
                    <strong>
                      {r.userName} ({r.amountEgp} ج.م → +{r.credits} كريدت{' '}
                      {r.planId === 'extra_credits' ? '• كريدت زيادة' : ''})
                    </strong>
                    <div className="user-email">
                      {r.userEmail} • {r.paymentMethod === 'instapay' ? 'إنستاباي' : 'فودافون كاش'}: {r.transferRef}
                    </div>
                  </div>
                  {r.status === 'pending' ? (
                    <button
                      type="button"
                      className="wb-next-btn"
                      onClick={() => handleApproveRequest(r)}
                    >
                      <CheckCircle2 size={14} /> تفعيل
                    </button>
                  ) : (
                    <span className="plan-tag" style={{ position: 'static' }}>
                      {r.status === 'approved' ? 'مفعّل ✅' : 'مرفوض'}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        )}

          <div className="pr-footer">
            <Crown size={18} color="#facc15" style={{ filter: 'drop-shadow(0 0 10px rgba(250,204,21,0.9))' }} />
            <strong>ChatEGY</strong>
            <span>المجتمع الأول في عالم الترفيه والمحادثات</span>
          </div>
        </div>
      </div>
    </div>
  );
}
