import { useEffect, useRef } from "react";

export function ChartCanvas({ className, draw }: { className?: string; draw: (canvas: HTMLCanvasElement) => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    draw(canvas);
    const resize = () => draw(canvas);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draw]);

  return <canvas className={className} ref={ref} />;
}

