import { expect, test } from "bun:test";
import { formatCents } from "./money";

test("cents format with sign, thousands and two decimals", () => {
  expect(formatCents(-10)).toBe("-$0.10");
  expect(formatCents(123456)).toBe("$1,234.56");
  expect(formatCents(0)).toBe("$0.00");
  expect(formatCents(5)).toBe("$0.05");
  expect(formatCents(-123456789)).toBe("-$1,234,567.89");
});
