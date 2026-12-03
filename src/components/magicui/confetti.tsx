"use client";

import type { ReactNode } from "react";
import React, {
  createContext,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import type {
  GlobalOptions as ConfettiGlobalOptions,
  CreateTypes as ConfettiInstance,
  Options as ConfettiOptions,
} from "canvas-confetti";
import confetti from "canvas-confetti";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type ConfettiRef = {
  fire: (options?: ConfettiOptions) => Promise<void> | void;
};

type Props = React.ComponentPropsWithRef<"canvas"> & {
  options?: ConfettiOptions;
  globalOptions?: ConfettiGlobalOptions;
  manualstart?: boolean;
  children?: ReactNode;
};

const ConfettiContext = createContext<ConfettiRef | null>(null);

const ConfettiComponent = forwardRef<ConfettiRef, Props>((props, ref) => {
  const {
    options,
    globalOptions = { resize: true, useWorker: true },
    manualstart = false,
    children,
    className,
    ...rest
  } = props;

  const canvasNodeRef = useRef<HTMLCanvasElement | null>(null);
  const instanceRef = useRef<ConfettiInstance | null>(null);
  const optionsRef = useRef(options);
  const globalOptionsRef = useRef(globalOptions);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    globalOptionsRef.current = globalOptions;
  }, [globalOptions]);

  useEffect(() => {
    if (canvasNodeRef.current && !instanceRef.current) {
      instanceRef.current = confetti.create(canvasNodeRef.current, {
        resize: true,
        useWorker: true,
        ...globalOptionsRef.current,
      });
    }

    return () => {
      if (instanceRef.current) {
        instanceRef.current.reset();
        instanceRef.current = null;
      }
    };
  }, []);

  const fire = useCallback(
    (opts?: ConfettiOptions) => {
      if (!instanceRef.current) return;
      instanceRef.current({ ...optionsRef.current, ...opts });
    },
    []
  );

  useImperativeHandle(ref, () => ({ fire } as ConfettiRef), [fire]);

  return (
    <ConfettiContext.Provider value={{ fire } as ConfettiRef}>
      <canvas
        ref={canvasNodeRef}
        className={cn("absolute top-0 left-0 size-full", className)}
        {...rest}
      />
      {children}
    </ConfettiContext.Provider>
  );
});

ConfettiComponent.displayName = "Confetti";

const ConfettiButton = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof Button> & { className?: string }
>(({ className, ...props }, ref) => {
  const confettiRef = useRef<ConfettiRef>(null);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    confettiRef.current?.fire({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#dc2626", "#fbbf24", "#15803d", "#bae6fd", "#ffffff"],
    });
  };

  return (
    <>
      <ConfettiComponent ref={confettiRef} className="pointer-events-none" />
      <Button
        ref={ref}
        onClick={handleClick}
        className={cn("relative", className)}
        {...props}
      />
    </>
  );
});

ConfettiButton.displayName = "ConfettiButton";

export { ConfettiComponent as Confetti, ConfettiButton };
