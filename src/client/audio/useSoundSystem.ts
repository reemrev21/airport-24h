"use client";
import { useEffect } from "react";
import { useGame } from "@/client/store";
import { RadioDirector } from "./radio";
import { useSoundSettings } from "./settings";
import { sound } from "./soundSystem";

/**
 * Wires the sound system to the game: starts audio on the first user gesture
 * (browsers allow nothing earlier), follows the sound settings, and turns
 * simulation changes into radio calls and alert chimes. Engines and ambience
 * are driven per frame from the scene (SoundStage).
 */
export function useSoundSystem(): void {
  useEffect(() => {
    const settings = useSoundSettings.getState();
    settings.load();
    const apply = (s: { enabled: boolean; radio: boolean }) => {
      sound.setRadio(s.radio);
      sound.setEnabled(s.enabled);
    };
    apply(useSoundSettings.getState());
    const offSettings = useSoundSettings.subscribe(apply);

    const unlock = () => sound.start();
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);

    const director = new RadioDirector();
    const offGame = useGame.subscribe((s, prev) => {
      if (s.snapshot && s.snapshot !== prev.snapshot) {
        // Always observe, so turning the radio on later doesn't replay old changes.
        // Behind the menu the field is only ambience: no radio, no chimes.
        const live = s.screen === "game";
        for (const group of director.observe(s.snapshot)) if (live) sound.say(group);
        if (live && s.snapshot.events.some((e) => e.level === "alert")) sound.chime();
      }
      if (s.ack && s.ack !== prev.ack) sound.say(director.command(s.ack.command, s.snapshot));
      if (s.toast && s.toast !== prev.toast) sound.reject();
    });

    if (process.env.NODE_ENV !== "production") {
      // Console check of the mix: __sound() → RMS level per bus.
      (window as unknown as { __sound: () => unknown }).__sound = () => sound.levels();
    }

    return () => {
      offSettings();
      offGame();
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, []);
}
