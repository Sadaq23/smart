import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logEvent } from '../logger/logger';
import { BigButton } from './BigButton';

interface Props {
  name: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo): void {
    logEvent('ERR', 'UI_BOUNDARY', this.props.name);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="card" role="alert">
          <h2 className="section-title">Something hiccuped in {this.props.name}</h2>
          <p className="welcome-sub">Your saved money records are completely safe.</p>
          <BigButton variant="primary" onClick={() => this.setState({ hasError: false })}>
            Reload This Screen
          </BigButton>
        </section>
      );
    }
    return this.props.children;
  }
}
