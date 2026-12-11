"use client";

import { motion } from "motion/react";
import type { Ref } from "react";

import { ProgressDots } from "@/components/common/progress-dots";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Step, StepOption } from "@/types";

/** The step Relay is guiding the person through now. */
export function StepCard({
  step,
  index,
  total,
  onAnswer,
  headingRef,
  optionsClassName,
  animateIn,
}: {
  step: Step;
  index: number;
  total: number;
  onAnswer: (option: StepOption) => void;
  headingRef?: Ref<HTMLHeadingElement>;
  /** Lets the small-screen layout move the options to the bottom bar. */
  optionsClassName?: string;
  /** Fade in. Off for the first card, which is server-rendered and must be visible before JS loads. */
  animateIn: boolean;
}) {
  return (
    <motion.section
      key={index}
      initial={animateIn ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      aria-labelledby="current-step"
      className="flex flex-col gap-3 rounded-2xl border border-terra-border bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold text-terra-text">
          Step {index + 1} of {total}
        </span>
        <ProgressDots total={total} current={index} />
      </div>
      <h2
        id="current-step"
        ref={headingRef}
        tabIndex={-1}
        className="text-[22px] leading-tight font-bold text-ink outline-none"
      >
        {step.title}
      </h2>
      <p className="text-base text-ink-2">{step.body}</p>
      <p className="text-sm text-muted-foreground">
        From <span className="font-mono">{step.src}</span>
      </p>
      <StepOptions options={step.options} onAnswer={onAnswer} className={optionsClassName} />
    </motion.section>
  );
}

export function StepOptions({
  options,
  onAnswer,
  className,
}: {
  options: StepOption[];
  onAnswer: (option: StepOption) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2 pt-1", className)}>
      {options.map((option) => (
        <Button
          key={option.label}
          size="touch"
          variant={option.primary ? "default" : "secondaryOutline"}
          onClick={() => onAnswer(option)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}
