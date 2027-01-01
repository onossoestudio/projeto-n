import { expect, it } from "vitest";
import { lerICS } from "@/nucleo/agenda";

const de = new Date("2026-12-31T12:00Z"), ate = new Date("2027-03-01T12:00Z");
const ev = (linhas: string[], uid = "x") => `BEGIN:VEVENT\r\nUID:${uid}\r\n${linhas.join("\r\n")}\r\nEND:VEVENT\r\n`;
const em = (ini: string, fim: string) => [`DTSTART;TZID=America/Sao_Paulo:${ini}`, `DTEND;TZID=America/Sao_Paulo:${fim}`];
const dias = (t: string) => lerICS(t, de, ate).map((x) => x.inicio.toISOString().slice(0, 16)).sort();

it("série diária começada há anos continua bloqueando", () => {
  const l = dias(ev([...em("20200106T120000", "20200106T130000"), "RRULE:FREQ=DAILY"]));
  expect(l[0]).toBe("2026-12-31T15:00"); expect(l).toHaveLength(60);
});
it("data tirada da série libera o horário, e a remarcada vale no lugar novo", () => {
  const t = ev([...em("20270104T090000", "20270104T100000"), "RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=4", "EXDATE;TZID=America/Sao_Paulo:20270111T090000"])
    + ev([...em("20270119T140000", "20270119T150000"), "RECURRENCE-ID;TZID=America/Sao_Paulo:20270118T090000"]);
  expect(dias(t)).toEqual(["2027-01-04T12:00", "2027-01-19T17:00", "2027-01-25T12:00"]);
});
it("de duas em duas semanas, os dias caem na mesma semana", () => {
  expect(dias(ev([...em("20270106T090000", "20270106T100000"), "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270204T000000Z"]))).toEqual(["2027-01-06T12:00", "2027-01-18T12:00", "2027-01-20T12:00", "2027-02-01T12:00", "2027-02-03T12:00"]);
});
it("repetição por mês e por ano", () => {
  expect(dias(ev([...em("20261015T200000", "20261015T210000"), "RRULE:FREQ=MONTHLY"]))).toEqual(["2027-01-15T23:00", "2027-02-15T23:00"]);
  expect(dias(ev([...em("20261031T090000", "20261031T100000"), "RRULE:FREQ=MONTHLY;BYMONTHDAY=31"]))).toEqual(["2026-12-31T12:00", "2027-01-31T12:00"]);
  expect(dias(ev([...em("20261013T090000", "20261013T100000"), "RRULE:FREQ=MONTHLY;BYDAY=2TU"]))).toEqual(["2027-01-12T12:00", "2027-02-09T12:00"]);
  expect(dias(ev([...em("20261030T220000", "20261030T230000"), "RRULE:FREQ=MONTHLY;BYDAY=-1FR"]))).toEqual(["2027-01-30T01:00", "2027-02-27T01:00"]);
  expect(dias(ev([...em("20200210T090000", "20200210T100000"), "RRULE:FREQ=YEARLY"]))).toEqual(["2027-02-10T12:00"]);
});
