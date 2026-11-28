"use client";

import { useCallback, useState } from "react";
import { savePlanProgressApi } from "@/lib/api";
import { STORAGE_KEYS } from "@/lib/constants";
import { logger } from "@/lib/logger";

export function usePlanProgress() {
  const [roadmapCompleted, setRoadmapCompleted] = useState<Record<string, boolean>>({});
  const [completedChecklist, setCompletedChecklist] = useState<Record<string, boolean>>({});
  const [isSavingProgress, setIsSavingProgress] = useState(false);
  const [progressSaved, setProgressSaved] = useState(false);
  const [hasUnsavedProgress, setHasUnsavedProgress] = useState(false);

  const handleSaveProgress = useCallback(async () => {
    setIsSavingProgress(true);
    setProgressSaved(false);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(
          STORAGE_KEYS.progress,
          JSON.stringify({ roadmap: roadmapCompleted, indoorChecklist: completedChecklist })
        );
      }
      await savePlanProgressApi({
        roadmap: roadmapCompleted,
        indoorChecklist: completedChecklist,
      });
      setHasUnsavedProgress(false);
      setProgressSaved(true);
      setTimeout(() => setProgressSaved(false), 3000);
    } catch (err: unknown) {
      logger.warn("Failed to save progress:", err);
    } finally {
      setIsSavingProgress(false);
    }
  }, [roadmapCompleted, completedChecklist]);

  return {
    roadmapCompleted,
    setRoadmapCompleted,
    completedChecklist,
    setCompletedChecklist,
    isSavingProgress,
    progressSaved,
    setProgressSaved,
    hasUnsavedProgress,
    setHasUnsavedProgress,
    handleSaveProgress,
  };
}
