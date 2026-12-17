import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ShopMate AI Boundary caught error:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F6F2] text-[#18181B] flex items-center justify-center px-6">
          <div className="max-w-lg w-full bg-[#F1EDE4] border border-[#DED7CA] p-8 text-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[#7D612C] mb-3">
              ShopMate AI
            </p>
            <h1 className="text-3xl font-serif font-semibold mb-3">
              We hit a brief atelier pause
            </h1>
            <p className="text-sm text-[#6B655D] mb-6 leading-relaxed">
              {this.state.errorMessage.includes('Missing or insufficient permissions')
                ? 'This action requires verified permissions or an active customer session.'
                : this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.href = '/';
              }}
              className="px-6 py-3 bg-[#18181B] text-white text-xs tracking-[0.15em] uppercase hover:bg-[#3F3F46] transition-colors"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
