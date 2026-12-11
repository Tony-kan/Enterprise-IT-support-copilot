"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { getScenarios } from "@/services/scenarios";
import type { Scenario, ScenarioId, StepOption } from "@/types";

import { type ChatState, choose, startChat } from "./chat-machine";

export function useScenarios() {
  return useQuery({ queryKey: ["scenarios"], queryFn: getScenarios });
}

/**
 * One conversation over a scenario. After each answer, focus moves to the
 * element passed to `focusRef` (the new step or the outcome), so keyboard and
 * screen reader users land on what changed instead of on a removed button.
 */
export function useChatSession(scenarios: Scenario[], initial: ScenarioId) {
  const [state, setState] = useState<ChatState>(() => startChat(initial));
  // UI state beside the conversation: the details panel closes when it restarts.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const focusRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  const scenario = scenarios.find((candidate) => candidate.id === state.scenarioId) ?? null;

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    focusRef.current?.focus();
  }, [state]);

  const answer = useCallback(
    (option: StepOption) => {
      if (!scenario) return;
      moveFocus.current = true;
      setState((current) => choose(current, scenario, option));
    },
    [scenario],
  );

  const restart = useCallback((id: ScenarioId) => {
    moveFocus.current = true;
    setState(startChat(id));
    setDetailsOpen(false);
  }, []);

  return { state, scenario, answer, restart, focusRef, detailsOpen, setDetailsOpen };
}
