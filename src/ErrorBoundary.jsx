import React from 'react';

// Catches render crashes so the user never sees a blank/blue screen.
// mode="app": full-screen restart message. mode="reel": black slide with loading text, page stays alive.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false, attempt: 0 };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err) {
    console.error('ErrorBoundary caught:', err);
    if (this.props.mode === 'reel') {
      // Quietly retry rendering this slide after a moment
      this.timer = setTimeout(() => {
        this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));
      }, 2500);
    }
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  render() {
    if (!this.state.failed) {
      return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
    }
    if (this.props.mode === 'reel') {
      return (
        <article
          className="reel-slide"
          style={{ background: '#000', color: '#a7f3d0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          جاري تحميل الفيديو... 🎬
        </article>
      );
    }
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#050816',
          color: '#fff',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          padding: 24,
          textAlign: 'center',
          fontFamily: 'Cairo, sans-serif',
          direction: 'rtl'
        }}
      >
        <div style={{ fontSize: 40 }}>🔄</div>
        <div style={{ fontSize: 18, fontWeight: 800 }}>التطبيق علّق لحظة</div>
        <div style={{ opacity: 0.8 }}>اقفل التطبيق وافتحه تاني (ريستارت) أو اضغط الزرار:</div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ padding: '10px 22px', borderRadius: 999, border: 'none', background: '#10b981', color: '#fff', fontWeight: 800, fontSize: 16 }}
        >
          إعادة تشغيل التطبيق
        </button>
      </div>
    );
  }
}
