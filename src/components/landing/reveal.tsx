"use client";

import { motion, useReducedMotion } from "motion/react";

/** Fades content up as it scrolls into view. Static for people who prefer reduced motion. */
export function Reveal({ children, delay = 0, className, y = 18 }: { children: React.ReactNode; delay?: number; className?: string; y?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -80px 0px" }} transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}

/** Steps of the chain lighting up one after another. */
export function ChainSteps({ steps }: { steps: { title: string; body: string; figure: string; unit: string }[] }) {
  const reduce = useReducedMotion();
  return (
    <ol className="grid gap-px overflow-hidden rounded-[20px] border bg-border md:grid-cols-5">
      {steps.map((s, i) => (
        <motion.li
          key={s.title}
          className="flex flex-col gap-6 bg-card p-6 md:min-h-[300px]"
          initial={reduce ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "0px 0px -60px 0px" }}
          transition={{ duration: 0.6, delay: reduce ? 0 : 0.12 * i, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="font-mono text-xs text-faint">0{i + 1}</span>
          <div className="mt-auto space-y-3">
            <p className="font-heading text-[34px] leading-none font-bold tracking-[-0.04em] tabular">
              {s.figure}
              <span className="ml-1.5 text-sm font-semibold tracking-normal text-faint">{s.unit}</span>
            </p>
            <h3 className="font-heading text-lg font-semibold tracking-[-0.02em]">{s.title}</h3>
            <p className="text-[14.5px] leading-relaxed text-muted-foreground">{s.body}</p>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}

/** The hero's floating record card, which settles in after the photo. */
export function FloatIn({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
