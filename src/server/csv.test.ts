import { expect, test } from "bun:test";
import { merchantKey, parseAmountCents, parseCsv, parseDate, parseTransactions } from "./csv";

test("csv: quoted commas and doubled quotes, CRLF, BOM, blank lines", () => {
  const text = '﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n"multi\nline",z\r\n';
  expect(parseCsv(text)).toEqual([
    { line: 1, fields: ["a", "b"] },
    { line: 2, fields: ["x, y", 'say "hi"'] },
    { line: 4, fields: ["multi\nline", "z"] },
  ]);
});

test("amounts become exact integer cents", () => {
  // Amounts a float parse gets wrong: parseFloat("19.99") * 100 is 1998.9999999999998.
  expect(parseAmountCents("19.99")).toBe(1999);
  expect(parseAmountCents("0.29")).toBe(29);
  expect(parseAmountCents("-4.35")).toBe(-435);
  expect(parseAmountCents("0.10")).toBe(10);
  expect(parseAmountCents("-1,234.56")).toBe(-123456);
  expect(parseAmountCents("$12.34")).toBe(1234);
  expect(parseAmountCents(" +7.01 ")).toBe(701);
  expect(parseAmountCents("5")).toBe(500);
  expect(parseAmountCents("5.5")).toBe(550);
  expect(parseAmountCents("-0.00")).toBe(0);
  for (const bad of ["1.234", "abc", "", "(5.00)", "1,23.00", "12."]) expect(parseAmountCents(bad)).toBeNull();
});

test("dates: ISO and M/D/YYYY, impossible dates rejected", () => {
  expect(parseDate("2024-03-05")).toBe("2024-03-05");
  expect(parseDate("3/5/2024")).toBe("2024-03-05");
  expect(parseDate("12/31/2023")).toBe("2023-12-31");
  expect(parseDate("2024-02-29")).toBe("2024-02-29");
  for (const bad of ["2023-02-29", "02/30/2024", "13/01/2024", "2024-3-5", "", "2024/03/05"]) expect(parseDate(bad)).toBeNull();
});

test("merchant key drops digits and punctuation but keeps *", () => {
  expect(merchantKey("Amazon Mktp US*2K3 #123")).toBe("AMAZON MKTP US*K");
  expect(merchantKey("  coffee   shop 0042 ")).toBe("COFFEE SHOP");
});

test("identical rows on one date get distinct identities by occurrence", () => {
  const r = parseTransactions("Date,Description,Amount\n2024-03-02,Coffee  Shop,-3.50\n2024-03-02,COFFEE SHOP,-3.50\n");
  if (!r.ok) throw new Error(r.error);
  expect(r.rows.map((x) => x.identity)).toEqual(["2024-03-02|-350|COFFEE SHOP|1", "2024-03-02|-350|COFFEE SHOP|2"]);
});

test("identity keeps digits so different check numbers stay different", () => {
  const r = parseTransactions("Date,Description,Amount\n2024-03-02,CHECK 101,-50\n2024-03-02,CHECK 102,-50\n");
  if (!r.ok) throw new Error(r.error);
  expect(new Set(r.rows.map((x) => x.identity)).size).toBe(2);
});

test("headers match in any case and order; extra columns are ignored", () => {
  const r = parseTransactions(" AMOUNT ,date,Description,Memo\n-1.00,1/2/2024,X,ignored\n");
  expect(r).toEqual({
    ok: true,
    rows: [{ date: "2024-01-02", description: "X", amountCents: -100, merchantKey: "X", identity: "2024-01-02|-100|X|1" }],
  });
});

test("errors name the missing columns or the line", () => {
  expect(parseTransactions("Posted,Memo,Value\n2024-01-01,X,1\n")).toEqual({
    ok: false,
    error: "Expected columns Date, Description, Amount; found: Posted, Memo, Value",
  });
  expect(parseTransactions("")).toEqual({ ok: false, error: "The file is empty" });
  expect(parseTransactions("Date,Description,Amount\n")).toEqual({ ok: false, error: "No transactions in file" });
  const head = "Date,Description,Amount\n2024-01-01,OK,1\n2024-01-02,OK,2\n";
  const errorFor = (row: string) => {
    const r = parseTransactions(head + row + "\n");
    return r.ok ? "" : r.error;
  };
  expect(errorFor("2024-01-03,BAD,1.234")).toBe("Line 4: not an amount ('1.234'); use a number like -5.00, negative for money out");
  expect(errorFor("2024-02-30,BAD,1")).toBe("Line 4: not a date ('2024-02-30'); use YYYY-MM-DD or MM/DD/YYYY");
  expect(errorFor("2024-01-03, ,1")).toBe("Line 4: empty description");
  expect(errorFor("2024-01-03,BAD")).toStartWith("Line 4: expected 3 fields, found 2");
});
