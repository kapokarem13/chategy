import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Crown, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.js';

export const CREDIT_PLANS = [
  {
    id: 'starter_50',
    name: 'باقة البداية',
    priceEgp: 50,
    credits: 1500,
    perks: '150 رسالة أو 60 صورة AI أو 30 فيديو AI'
  },
  {
    id: 'pro_100',
    name: 'باقة المحترفين',
    priceEgp: 100,
    credits: 3500,
    popular: true,
    perks: '350 رسالة + صور وفيديوهات + أولوية سرعة'
  },
  {
    id: 'creator_500',
    name: 'باقة المبدعين',
    priceEgp: 500,
    credits: 20000,
    perks: '2,000 رسالة + صناعة ألعاب وصور وفيديوهات بلا حدود تقريباً'
  },
  {
    id: 'vip_1000',
    name: 'باقة الأساطير VIP',
    priceEgp: 1000,
    credits: 50000,
    perks: '5,000 رسالة + أضخم رصيد كريدت + دعم مباشر من المطوّر'
  }
];

export default function PricingModal({ user, isOwner, quota, onClose, onRefreshQuota }) {
  const [selectedPlan, setSelectedPlan] = useState(CREDIT_PLANS[1]);
  const [paymentMethod, setPaymentMethod] = useState('vodafone_cash');
  const [transferRef, setTransferRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('plans'); // plans | admin
  const [requests, setRequests] = useState([]);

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

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان تشحن كريدت لحسابك.');
      return;
    }
    const cleanRef = transferRef.trim();
    if (cleanRef.length < 3) {
      setNotice('اكتب رقم المحفظة أو اسم إنستاباي اللي حوّلت منه.');
      return;
    }

    setSubmitting(true);
    setNotice('');
    try {
      const now = Date.now();
      await addDoc(collection(db, 'upgradeRequests'), {
        ownerId: user.uid,
        userEmail: user.email || '',
        userName: (user.displayName || 'مستخدم').slice(0, 110),
        planId: selectedPlan.id,
        amountEgp: selectedPlan.priceEgp,
        credits: selectedPlan.credits,
        paymentMethod,
        transferRef: cleanRef.slice(0, 110),
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });
      setTransferRef('');
      setNotice('تم إرسال طلب الشحن بنجاح! أول ما المطوّر كريم يراجعه هينزلك الكريدت فوراً على حسابك.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'upgradeRequests');
      } catch {
        setNotice('حصلت مشكلة أثناء إرسال الطلب، جرب تاني.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveRequest = async (reqItem) => {
    if (!isOwner) return;
    try {
      const now = Date.now();
      const walletRef = doc(db, 'wallets', reqItem.ownerId);
      const snap = await getDoc(walletRef);
      const currentBonus = snap.exists() ? Number(snap.data()?.bonusCredits || 0) : 0;

      await setDoc(walletRef, {
        uid: reqItem.ownerId,
        email: reqItem.userEmail || '',
        plan: reqItem.planId,
        bonusCredits: Math.min(1000000, currentBonus + Number(reqItem.credits || 0)),
        updatedAt: now
      });

      await updateDoc(doc(db, 'upgradeRequests', reqItem.id), {
        status: 'approved',
        updatedAt: now
      });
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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal pricing-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pricing-head">
          <div className="pricing-title">
            <Coins size={20} color="#67e8f9" />
            <h3>باقات الكريدت — شات إيجي</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="pricing-balance">
          <span>
            رصيدك الحالي:{' '}
            <strong>{quota?.isUnlimited ? 'غير محدود ∞ (حساب المطوّر)' : `${quota?.credits || 0} كريدت`}</strong>
          </span>
          <small>الرسالة = 10 كريدت • صورة AI = 25 كريدت • فيديو AI = 50 كريدت</small>
        </div>

        {isOwner && (
          <div className="pricing-tabs">
            <button
              type="button"
              className={`wb-btn ${tab === 'plans' ? 'active' : ''}`}
              onClick={() => setTab('plans')}
            >
              <Crown size={14} /> الباقات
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

        {tab === 'plans' ? (
          <>
            <div className="plans-grid">
              {CREDIT_PLANS.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  className={`plan-card ${selectedPlan.id === plan.id ? 'active' : ''}`}
                  onClick={() => setSelectedPlan(plan)}
                >
                  {plan.popular && <span className="plan-tag">الأكثر طلباً</span>}
                  <div className="plan-price">{plan.priceEgp} ج.م</div>
                  <div className="plan-name">{plan.name}</div>
                  <div className="plan-credits">+{plan.credits.toLocaleString()} كريدت</div>
                  <div className="plan-perks">{plan.perks}</div>
                </button>
              ))}
            </div>

            <form className="checkout-box" onSubmit={handleRequestSubmit}>
              <div className="checkout-row">
                <label>
                  طريقة الدفع:
                  <select
                    className="sidebar-tone-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="vodafone_cash">فودافون كاش (Vodafone Cash)</option>
                    <option value="instapay">إنستاباي (InstaPay)</option>
                  </select>
                </label>
              </div>

              <input
                type="text"
                value={transferRef}
                onChange={(e) => setTransferRef(e.target.value)}
                placeholder="اكتب رقمك اللي حوّلت منه أو حساب إنستاباي للتأكيد..."
                style={{ direction: 'rtl' }}
              />

              {notice && <div className="pricing-notice">{notice}</div>}

              <button type="submit" className="btn-primary" disabled={submitting}>
                <Sparkles size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                {submitting
                  ? 'جاري إرسال الطلب...'
                  : `طلب شحن ${selectedPlan.credits.toLocaleString()} كريدت (${selectedPlan.priceEgp} ج.م)`}
              </button>
            </form>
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
                      {r.userName} ({r.amountEgp} ج.م → +{r.credits} كريدت)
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
      </div>
    </div>
  );
}
