import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Heart,
  PlusCircle,
  ShieldCheck,
  Trophy,
  Upload,
  X
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.js';

export const INSTAPAY_NUMBER = '01149893734';
const DONATION_PRESETS = [10, 25, 50, 100, 250];

export default function DonationsModal({ user, isOwner, buildApiHeaders, onClose }) {
  const [tab, setTab] = useState('leaderboard'); // leaderboard | donate | admin
  const [donors, setDonors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [copiedNum, setCopiedNum] = useState(false);

  // Donor form state
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [amountEgp, setAmountEgp] = useState(50);
  const [transferRef, setTransferRef] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyingReceipt, setVerifyingReceipt] = useState(false);
  const [notice, setNotice] = useState('');
  const receiptInputRef = useRef(null);

  // Admin manual add donor form
  const [manualName, setManualName] = useState('');
  const [manualAmount, setManualAmount] = useState(50);
  const [manualMessage, setManualMessage] = useState('');
  const [manualSaving, setManualSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'topDonors'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.totalAmountEgp || 0) - (a.totalAmountEgp || 0));
        setDonors(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'topDonors');
        } catch {
          // Ignore UI error
        }
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const q = isOwner
      ? query(collection(db, 'donationRequests'))
      : query(collection(db, 'donationRequests'), where('ownerId', '==', user.uid));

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
          handleFirestoreError(err, OperationType.LIST, 'donationRequests');
        } catch {
          // Ignore UI error
        }
      }
    );
    return () => unsub();
  }, [user, isOwner]);

  const [cardBusy, setCardBusy] = useState(false);

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(INSTAPAY_NUMBER);
      setCopiedNum(true);
      setTimeout(() => setCopiedNum(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleVisaDonation = async () => {
    if (!user || !buildApiHeaders) {
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان نسجّل تبرعك بالفيزا في لوحة الشرف.');
      return;
    }
    const parsedAmount = Math.trunc(Number(amountEgp) || 0);
    if (parsedAmount < 5) {
      setNotice('أقل مبلغ للتبرع بالفيزا هو 5 ج.م.');
      return;
    }
    setCardBusy(true);
    setNotice('💳 جاري فتح بوابة الدفع الآمنة بالفيزا...');
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/paymob/create-checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          kind: 'donation',
          amountEgp: parsedAmount,
          displayName: (displayName || user.displayName || 'داعم شات إيجي').trim(),
          message: message.trim()
        })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data?.checkoutUrl) {
        setNotice(data?.error || 'بوابة الفيزا قيد التفعيل — تقدر تتبرع فوراً عبر إنستاباي على 01149893734!');
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch {
      setNotice('تعذر الاتصال ببوابة الدفع، جرب تاني.');
    } finally {
      setCardBusy(false);
    }
  };

  const handleDonationReceiptPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !buildApiHeaders) return;
    if (!user) {
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان نسجّل تبرعك واسمك في لوحة الشرف.');
      return;
    }
    const cleanName = (displayName || user.displayName || 'داعم شات إيجي').trim();
    const parsedAmount = Math.trunc(Number(amountEgp) || 0);
    if (parsedAmount < 5) {
      setNotice('أقل مبلغ للتبرع هو 5 ج.م.');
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

    setVerifyingReceipt(true);
    setNotice('🤖 جاري فحص إيصال التبرع بالذكاء الاصطناعي...');
    try {
      const headers = await buildApiHeaders(true);
      const r = await fetch('/api/verify-instapay', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
          expectedAmountEgp: parsedAmount,
          kind: 'donation',
          displayName: cleanName,
          message: message.trim()
        })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data?.verified) {
        setNotice(data?.error || 'لم نتمكن من تأكيد الإيصال — تأكد إنه محوّل لـ 01149893734.');
        return;
      }
      const now = Date.now();
      await addDoc(collection(db, 'donationRequests'), {
        ownerId: user.uid,
        userEmail: user.email || '',
        displayName: cleanName.slice(0, 80),
        amountEgp: Math.trunc(Number(data.amountEgp || parsedAmount)),
        message: message.trim().slice(0, 140),
        paymentMethod: 'instapay',
        transferRef: `AI-VERIFIED: ${data.referenceNumber || 'receipt'}`.slice(0, 110),
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });
      setMessage('');
      setNotice(data.message || 'تم فحص إيصال التبرع بنجاح وإبلاغ المطوّر كريم لإضافتك في لوحة الشرف! ❤️');
    } catch {
      setNotice('حصلت مشكلة أثناء فحص الإيصال.');
    } finally {
      setVerifyingReceipt(false);
    }
  };

  const handleSubmitDonation = async (e) => {
    e.preventDefault();
    if (!user) {
      setNotice('لازم تسجّل دخولك بحساب Google الأول عشان نسجّل اسمك في لوحة الشرف.');
      return;
    }
    const cleanName = displayName.trim();
    const cleanRef = transferRef.trim();
    const parsedAmount = Math.trunc(Number(amountEgp) || 0);

    if (cleanName.length < 1) {
      setNotice('اكتب الاسم اللي عايزه يظهر في لوحة الشرف.');
      return;
    }
    if (parsedAmount < 5 || parsedAmount > 100000) {
      setNotice('أقل مبلغ للتبرع هو 5 ج.م.');
      return;
    }
    if (cleanRef.length < 3) {
      setNotice('اكتب اسم حساب إنستاباي أو الرقم اللي حوّلت منه للتأكيد.');
      return;
    }

    setSubmitting(true);
    setNotice('');
    try {
      const now = Date.now();
      await addDoc(collection(db, 'donationRequests'), {
        ownerId: user.uid,
        userEmail: user.email || '',
        displayName: cleanName.slice(0, 80),
        amountEgp: parsedAmount,
        message: message.trim().slice(0, 140),
        paymentMethod: 'instapay',
        transferRef: cleanRef.slice(0, 110),
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });

      if (buildApiHeaders) {
        buildApiHeaders(true)
          .then((headers) =>
            fetch('/api/notify-telegram', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                kind: 'donation',
                amountEgp: parsedAmount,
                transferRef: cleanRef,
                displayName: cleanName,
                message: message.trim()
              })
            })
          )
          .catch(() => {});
      }

      setTransferRef('');
      setMessage('');
      setNotice('شكراً لدعمك يا بطل! ❤️ وصل طلب التبرع وإشعار للمطوّر كريم وأول ما يراجعه اسمك هينور في لوحة الشرف فوراً!');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'donationRequests');
      } catch {
        setNotice('حصلت مشكلة أثناء إرسال التبرع، جرب تاني.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveDonation = async (reqItem) => {
    if (!isOwner) return;
    try {
      const now = Math.max(Date.now(), Number(reqItem.createdAt || 0));
      const donorRef = doc(db, 'topDonors', reqItem.ownerId);
      const reqRef = doc(db, 'donationRequests', reqItem.id);
      const snap = await getDoc(donorRef);
      const prevTotal = snap.exists() ? Math.trunc(Number(snap.data()?.totalAmountEgp || 0)) : 0;
      const prevCount = snap.exists() ? Math.trunc(Number(snap.data()?.donationsCount || 0)) : 0;
      const added = Math.trunc(Number(reqItem.amountEgp || 0));

      const batch = writeBatch(db);
      batch.set(donorRef, {
        displayName: String(reqItem.displayName || 'داعم شات إيجي').slice(0, 80),
        totalAmountEgp: Math.min(10000000, Math.max(5, prevTotal + added)),
        donationsCount: Math.min(10000, prevCount + 1),
        lastMessage: String(reqItem.message || (snap.exists() ? snap.data()?.lastMessage || '' : '')).slice(0, 140),
        updatedAt: now
      });
      batch.update(reqRef, {
        status: 'approved',
        updatedAt: now
      });
      await batch.commit();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `donationRequests/${reqItem.id}`);
      } catch {
        setNotice('تعذر اعتماد التبرع.');
      }
    }
  };

  const handleManualAddDonor = async (e) => {
    e.preventDefault();
    if (!isOwner) return;
    const cleanName = manualName.trim();
    const parsedAmount = Math.trunc(Number(manualAmount) || 0);
    if (!cleanName || parsedAmount < 5) return;

    setManualSaving(true);
    try {
      const donorKey = `manual_${Date.now()}`;
      await setDoc(doc(db, 'topDonors', donorKey), {
        displayName: cleanName.slice(0, 80),
        totalAmountEgp: parsedAmount,
        donationsCount: 1,
        lastMessage: manualMessage.trim().slice(0, 140),
        updatedAt: Date.now()
      });
      setManualName('');
      setManualAmount(50);
      setManualMessage('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'topDonors');
      } catch {
        setNotice('تعذر إضافة المتبرع.');
      }
    } finally {
      setManualSaving(false);
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal pricing-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pricing-head">
          <div className="pricing-title">
            <Heart size={20} color="#fb7185" />
            <h3>دعم شات إيجي • لوحة الشرف 🏆</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        {/* InstaPay Only Payment Card */}
        <div className="instapay-card">
          <div>
            <strong>التحويل عبر إنستاباي (InstaPay) فقط على رقم المطوّر:</strong>
            <div className="instapay-number-row">
              <span className="instapay-number" dir="ltr">{INSTAPAY_NUMBER}</span>
              <button type="button" className="game-btn" onClick={handleCopyNumber}>
                {copiedNum ? <Check size={13} /> : <Copy size={13} />}
                {copiedNum ? 'اتنسخ!' : 'نسخ الرقم'}
              </button>
            </div>
          </div>
        </div>

        <div className="pricing-tabs">
          <button
            type="button"
            className={`wb-btn ${tab === 'leaderboard' ? 'active' : ''}`}
            onClick={() => setTab('leaderboard')}
          >
            <Trophy size={14} /> أكتر المتبرعين ({donors.length})
          </button>
          <button
            type="button"
            className={`wb-btn ${tab === 'donate' ? 'active' : ''}`}
            onClick={() => setTab('donate')}
          >
            <Heart size={14} /> تبرّع لدعم التطبيق
          </button>
          {isOwner && (
            <button
              type="button"
              className={`wb-btn ${tab === 'admin' ? 'active' : ''}`}
              onClick={() => setTab('admin')}
            >
              <ShieldCheck size={14} /> إدارة التبرعات ({pendingCount})
            </button>
          )}
        </div>

        {tab === 'leaderboard' && (
          <div className="donors-list">
            {donors.length === 0 ? (
              <div className="donor-empty">
                <Trophy size={34} color="#facc15" />
                <strong>كن أول الداعمين في لوحة شرف شات إيجي! 👑</strong>
                <p>دعمك بيساعد المهندس كريم محمد يطوّر أول ذكاء اصطناعي مصري ويخليه أقوى وأسرع للجميع.</p>
                <button type="button" className="btn-primary" onClick={() => setTab('donate')}>
                  <Heart size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
                  تبرّع الآن واكتب اسمك هنا
                </button>
              </div>
            ) : (
              donors.map((d, idx) => (
                <div key={d.id} className={`donor-row rank-${idx + 1}`}>
                  <div className="donor-rank">
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                  </div>
                  <div className="donor-info">
                    <strong>
                      {idx === 0 && <Crown size={14} color="#facc15" style={{ marginLeft: 4 }} />}
                      {d.displayName}
                    </strong>
                    {d.lastMessage && <small>"{d.lastMessage}"</small>}
                  </div>
                  <div className="donor-amount">
                    <strong>{Number(d.totalAmountEgp || 0).toLocaleString()} ج.م</strong>
                    {d.donationsCount > 1 && <small>{d.donationsCount} تبرعات</small>}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'donate' && (
          <form className="checkout-box" onSubmit={handleSubmitDonation}>
            <div className="extra-presets" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
              {DONATION_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`extra-preset-btn ${Number(amountEgp) === amt ? 'active' : ''}`}
                  onClick={() => setAmountEgp(amt)}
                >
                  <strong>{amt} ج.م</strong>
                </button>
              ))}
            </div>

            <div className="checkout-row">
              <label>
                مبلغ التبرع (بالجنيه المصري):
                <input
                  type="number"
                  min={5}
                  max={100000}
                  value={amountEgp}
                  onChange={(e) => setAmountEgp(e.target.value)}
                />
              </label>
            </div>

            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="الاسم اللي عايزه يظهر في لوحة الشرف..."
              style={{ direction: 'rtl' }}
            />

            <input
              type="text"
              value={transferRef}
              onChange={(e) => setTransferRef(e.target.value)}
              placeholder="حساب إنستاباي أو رقمك اللي حوّلت منه على 01149893734..."
              style={{ direction: 'rtl' }}
            />

            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="رسالة دعم قصيرة اختيارية (بتظهر تحت اسمك)..."
              style={{ direction: 'rtl' }}
            />

            <div className="ai-verify-box">
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleDonationReceiptPick}
              />
              <button
                type="button"
                className="btn-primary ai-verify-btn"
                disabled={verifyingReceipt}
                onClick={() => receiptInputRef.current?.click()}
              >
                <Upload size={15} />
                {verifyingReceipt
                  ? 'جاري فحص إيصال التبرع بالـ AI...'
                  : 'ارفع سكرين شوت التحويل للفحص الفوري وإبلاغ المطوّر ⚡'}
              </button>
            </div>

            {notice && <div className="pricing-notice">{notice}</div>}

            <button
              type="button"
              className="btn-primary ai-verify-btn"
              disabled={cardBusy}
              onClick={handleVisaDonation}
            >
              <CreditCard size={15} />
              {cardBusy
                ? 'جاري فتح بوابة الفيزا...'
                : `تبرّع مباشر بالفيزا / ميزة (${amountEgp || 0} ج.م) 💳`}
            </button>

            <button type="submit" className="btn-secondary" disabled={submitting}>
              <Heart size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
              {submitting ? 'جاري تسجيل التبرع...' : `أو تأكيد تبرع بـ ${amountEgp || 0} ج.م عبر إنستاباي`}
            </button>
          </form>
        )}

        {tab === 'admin' && isOwner && (
          <div className="admin-req-list">
            <form className="extra-credits-box" onSubmit={handleManualAddDonor}>
              <strong>
                <PlusCircle size={14} style={{ verticalAlign: 'middle', marginLeft: 5 }} />
                إضافة متبرع للوحة الشرف يدوياً (لو حوّلك مباشرة)
              </strong>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="اسم المتبرع..."
                style={{ direction: 'rtl' }}
              />
              <input
                type="number"
                min={5}
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                placeholder="المبلغ بالجنيه"
              />
              <input
                type="text"
                value={manualMessage}
                onChange={(e) => setManualMessage(e.target.value)}
                placeholder="رسالة قصيرة (اختياري)..."
                style={{ direction: 'rtl' }}
              />
              <button type="submit" className="btn-primary" disabled={manualSaving}>
                {manualSaving ? 'جاري الإضافة...' : 'إضافة للوحة الشرف'}
              </button>
            </form>

            {requests.length === 0 ? (
              <div className="conv-empty">مفيش طلبات تبرع جديدة دلوقتي.</div>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="admin-req-item">
                  <div>
                    <strong>
                      {r.displayName} ({r.amountEgp} ج.م)
                    </strong>
                    <div className="user-email">
                      إنستاباي: {r.transferRef} {r.message ? `• "${r.message}"` : ''}
                    </div>
                  </div>
                  {r.status === 'pending' ? (
                    <button
                      type="button"
                      className="wb-next-btn"
                      onClick={() => handleApproveDonation(r)}
                    >
                      <CheckCircle2 size={14} /> اعتماد للوحة الشرف
                    </button>
                  ) : (
                    <span className="plan-tag" style={{ position: 'static' }}>
                      {r.status === 'approved' ? 'في لوحة الشرف ✅' : 'مرفوض'}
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
