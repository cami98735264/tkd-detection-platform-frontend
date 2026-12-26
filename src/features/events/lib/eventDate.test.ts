import { describe, expect, it } from "vitest";

import { formatEventDate, formatTime } from "./eventDate";

const plain = (text: string) => text.replace(/\u00a0/g, " ");

describe("event dates", () => {
  it("formats the time in 12 hours", () => {
    expect(plain(formatTime("18:30:00"))).toBe("6:30 p. m.");
    expect(plain(formatTime("00:05"))).toBe("12:05 a. m.");
    expect(plain(formatTime("12:00"))).toBe("12:00 p. m.");
    expect(formatTime(null)).toBe("");
  });

  it("keeps the calendar day in Colombia", () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/Bogota";
    expect(plain(formatEventDate("2027-01-15", "09:00:00"))).toMatch(
      /^Viernes, 15 de enero de 2027, 9:00 a\. m\.$/,
    );
    expect(formatEventDate("2027-01-15", null)).toMatch(/15 de enero de 2027$/);
    process.env.TZ = previous;
  });
});
