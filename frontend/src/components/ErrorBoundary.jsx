import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Application error:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#f7f4ed' }}>
        <section
          style={{ maxWidth: 620, background: '#fff', borderRadius: 20, padding: 28, boxShadow: '0 18px 60px #0002' }}
        >
          <h1 style={{ marginTop: 0 }}>TripStep could not start</h1>
          <p>Please clear the browser's saved site data, then refresh the page.</p>
          <pre style={{ whiteSpace: 'pre-wrap', background: '#f3f4f6', padding: 14, borderRadius: 12 }}>
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => {
              localStorage.clear();
              sessionStorage.clear();
              window.location.reload();
            }}
            style={{ border: 0, borderRadius: 12, padding: '12px 18px', cursor: 'pointer' }}
          >
            Clear saved data and reload
          </button>
        </section>
      </main>
    );
  }
}
