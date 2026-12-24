import { Component, type ComponentProps, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { hasWebGL } from '../../lib/webgl';

type BoundaryProps = {
  fallback: ReactNode;
  onCrash?: () => void;
  children: ReactNode;
};

class CanvasErrorBoundary extends Component<
  BoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('3D scene disabled:', error);
    this.props.onCrash?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type Props = ComponentProps<typeof Canvas> & {
  /** Shown when WebGL is unavailable or the scene crashes. */
  fallback?: ReactNode;
  /** Called when the scene crashes after mounting (WebGL lost, driver error…). */
  onCrash?: () => void;
};

/**
 * <Canvas> that never takes the whole page down: if WebGL can't be created
 * (or the scene throws), the fallback is rendered instead.
 */
export default function SafeCanvas({
  fallback = null,
  onCrash,
  ...props
}: Props) {
  if (!hasWebGL()) return <>{fallback}</>;
  return (
    <CanvasErrorBoundary fallback={fallback} onCrash={onCrash}>
      <Canvas {...props} />
    </CanvasErrorBoundary>
  );
}
