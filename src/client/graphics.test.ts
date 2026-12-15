import { beforeEach, describe, expect, it } from "vitest";
import { effectiveQuality, nextChoice, startLevel, stepQuality, useGraphics } from "./graphics";

describe("graphics quality", () => {
  beforeEach(() => useGraphics.setState({ choice: "auto", autoLevel: "high" }));

  it("steps between levels and stops at the ends", () => {
    expect(stepQuality("high", -1)).toBe("medium");
    expect(stepQuality("medium", -1)).toBe("low");
    expect(stepQuality("low", -1)).toBe("low");
    expect(stepQuality("high", 1)).toBe("high");
  });

  it("cycles auto → high → medium → low → auto", () => {
    expect(["auto", "high", "medium", "low"].map((c) => nextChoice(c as never))).toEqual([
      "high",
      "medium",
      "low",
      "auto",
    ]);
  });

  it("adapts only in auto mode", () => {
    const g = useGraphics.getState();
    g.adapt(-1);
    expect(effectiveQuality(useGraphics.getState())).toBe("medium");
    useGraphics.getState().cycle(); // → high, pinned
    useGraphics.getState().adapt(-1);
    expect(effectiveQuality(useGraphics.getState())).toBe("high");
  });

  it("restarts auto from the top", () => {
    useGraphics.setState({ choice: "low", autoLevel: "low" });
    useGraphics.getState().cycle();
    expect(useGraphics.getState()).toMatchObject({ choice: "auto", autoLevel: "high" });
  });

  it("starts auto one level down on phones and small machines", () => {
    expect(startLevel({})).toBe("high");
    expect(startLevel({ memory: 8, cores: 8, touch: false })).toBe("high");
    expect(startLevel({ touch: true })).toBe("medium");
    expect(startLevel({ memory: 4 })).toBe("medium");
    expect(startLevel({ cores: 4 })).toBe("medium");
  });
});
