import { useDialKit } from "dialkit"

const DIALOG_ANIMATIONS_CONFIG = {
  enter: {
    type: "easing" as const,
    duration: 0.45,
    ease: [0.7, 0.3, 0.3, 0.9] as [number, number, number, number],
  },
  exit: {
    type: "easing" as const,
    duration: 0.3,
    ease: [0.7, 0.3, 0.3, 0.91] as [number, number, number, number],
  },
}

export function useDialogAnimationsDials() {
  return useDialKit("Dialog animations", DIALOG_ANIMATIONS_CONFIG, {
    id: "dialog-animations",
    persist: true,
  })
}
