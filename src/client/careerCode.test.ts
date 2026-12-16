import { describe, expect, it } from "vitest";
import { type CareerProfile, newCareer } from "@/sim/career";
import { decodeCareer, encodeCareer } from "./careerCode";

const played: CareerProfile = {
  ...newCareer(1234),
  day: 3,
  funds: 820,
  facilities: ["EXTRA_GATES"],
  history: [
    { day: 1, startHour: 6, weather: "CLEAR", grade: "A", total: 88, movements: 21, incidents: 0, earned: 500 },
    { day: 2, startHour: 9, weather: "RAIN", grade: "C", total: 61, movements: 17, incidents: 2, earned: 320 },
  ],
};

describe("career code", () => {
  it("brings back the career it was made from", () => {
    expect(decodeCareer(encodeCareer(played))).toEqual(played);
    expect(decodeCareer(encodeCareer(newCareer(7)))).toEqual(newCareer(7));
  });

  it("is plain enough to paste: no spaces, no characters an address or a message would mangle", () => {
    expect(encodeCareer(played)).toMatch(/^A24H1\.[A-Za-z0-9_-]+$/);
  });

  it("reads a code a messenger wrapped or padded", () => {
    const code = encodeCareer(played);
    expect(decodeCareer(`  ${code.slice(0, 20)}\n${code.slice(20)} \n`)).toEqual(played);
  });

  it("refuses what is not a career", () => {
    const pack = (v: unknown) => `A24H1.${btoa(JSON.stringify(v))}`;
    expect(decodeCareer("")).toBeNull();
    expect(decodeCareer("hello")).toBeNull();
    expect(decodeCareer(encodeCareer(played).slice(0, -9))).toBeNull();
    expect(decodeCareer(pack({ ...played, version: 2 }))).toBeNull();
    expect(decodeCareer(pack({ ...played, funds: -5 }))).toBeNull();
    expect(decodeCareer(pack({ ...played, day: 1.5 }))).toBeNull();
    expect(decodeCareer(pack({ ...played, facilities: ["MOON_BASE"] }))).toBeNull();
    expect(decodeCareer(pack({ ...played, history: [{ day: 1, grade: "<b>" }] }))).toBeNull();
  });

  it("keeps nothing that rode along with the career", () => {
    const code = `A24H1.${btoa(JSON.stringify({ ...played, extra: "x" }))}`;
    expect(decodeCareer(code)).toEqual(played);
  });
});
