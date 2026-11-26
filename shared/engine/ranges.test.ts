import { describe, expect, it } from "vitest";
import type { CalendarContent, DateRange } from "../../contracts/types";
import { carryContentToYear, emptyContent, findContentProblem } from "../content-schema";
import { completeRangesOnly, isCompleteRange, rangeIssues, suggestNextRange } from "./ranges";
import { resolveContent } from "./resolve";
import { countSchoolDays } from "./school-days";

const range = (start: string, end: string, label = "S"): DateRange => ({ label, start, end });
const empty: DateRange = { label: "", start: "", end: "" };

describe("semestre vazio (Novo semestre) nao quebra", () => {
  it("countSchoolDays tolera data vazia, invalida e invertida (conta 0, nao lanca)", () => {
    const content: CalendarContent = {
      ...emptyContent(2027),
      semesters: [empty, range("2027-02-01", "2027-01-01"), range("2027-13-40", "2027-14-01"), range("2027-02-01", "2027-02-26")],
    };
    const counts = countSchoolDays(content);
    expect(counts.perSemester).toEqual([0, 0, 0, 20]);
    expect(counts.perMonth["2027-02"]).toBe(20);
  });

  it("rangeIssues aponta o problema de cada linha sem lancar", () => {
    const issues = rangeIssues([empty, range("2027-03-10", "2027-03-01", "B"), range("2027-02-01", "2027-06-30", "1o"), range("2027-06-01", "2027-12-01", "2o")]);
    expect(issues[0]).toBe("Preencha o início e o fim.");
    expect(issues[1]).toBe("O fim vem antes do início.");
    expect(issues[2]).toContain("Sobrepõe");
    expect(issues[3]).toContain("Sobrepõe");
  });

  it("sem sobreposicao: intervalos vizinhos passam", () => {
    expect(rangeIssues([range("2027-02-01", "2027-06-30"), range("2027-07-01", "2027-12-10")])).toEqual([null, null]);
  });

  it("findContentProblem bloqueia o salvar com linha incompleta ou sobreposta", () => {
    expect(findContentProblem({ ...emptyContent(2027), semesters: [empty] })).toContain("preencha");
    expect(findContentProblem({ ...emptyContent(2027), semesters: [range("2027-02-01", "2027-06-30", "A"), range("2027-06-30", "2027-12-01", "B")] })).toMatch(/sobrepõe/i);
    expect(findContentProblem({ ...emptyContent(2027), semesters: [range("2027-02-01", "2027-06-30")] })).toBeNull();
  });

  it("suggestNextRange: primeira sugestao ja e valida e dentro do ano exibido", () => {
    const first = suggestNextRange([], "2027-01", { noun: "Semestre", lengthMonths: 6 });
    expect(first).toEqual({ label: "1º Semestre", start: "2027-01-01", end: "2027-06-30" });
    expect(isCompleteRange(first)).toBe(true);
  });

  it("suggestNextRange: o seguinte comeca no dia depois do ultimo e nao passa do ultimo mes", () => {
    const second = suggestNextRange([range("2027-01-01", "2027-06-30")], "2027-01", { noun: "Semestre", lengthMonths: 6 });
    expect(second).toEqual({ label: "2º Semestre", start: "2027-07-01", end: "2027-12-31" });
    const third = suggestNextRange([range("2027-01-01", "2027-06-30"), second], "2027-01", { noun: "Semestre", lengthMonths: 6 });
    expect(isCompleteRange(third)).toBe(true);
    expect(third.end <= "2027-12-31").toBe(true);
  });

  it("suggestNextRange respeita o primeiro mes exibido (EaD comeca em fevereiro)", () => {
    const first = suggestNextRange([], "2027-02", { noun: "Bimestre", lengthMonths: 2 });
    expect(first).toEqual({ label: "1º Bimestre", start: "2027-02-01", end: "2027-03-31" });
  });

  it("depois de criar o semestre sugerido, os dias letivos aparecem", () => {
    const content: CalendarContent = { ...emptyContent(2027), semesters: [suggestNextRange([], "2027-01", { noun: "Semestre", lengthMonths: 6 })] };
    expect(countSchoolDays(content).perSemester[0]).toBeGreaterThan(100);
    expect(Object.keys(countSchoolDays(content).perMonth).length).toBeGreaterThan(0);
  });

  it("completeRangesOnly tira o que esta pela metade (a previa nao some)", () => {
    expect(completeRangesOnly([empty, range("2027-02-01", "2027-02-26")])).toEqual([range("2027-02-01", "2027-02-26")]);
  });
});

describe("heranca de logo, foto do cabecalho e assinatura", () => {
  const base: CalendarContent = {
    ...emptyContent(2027),
    logoMediaId: "logo-base",
    headerImageMediaId: "cover-base",
    headerImageCrop: { x: 20, y: 30, zoom: 1.5, aspect: 4 },
    signature: ["Diretor", "Ato 1", "Cargo"],
  };

  it("calendario sem imagens usa a logo do base, e a foto + enquadramento do base se nao tem a sua", () => {
    const resolved = resolveContent(emptyContent(2027), base);
    expect(resolved.logoMediaId).toBe("logo-base");
    expect(resolved.headerImageMediaId).toBe("cover-base");
    expect(resolved.headerImageCrop).toEqual(base.headerImageCrop);
  });

  it("foto propria sobrescreve a do base e leva o proprio enquadramento", () => {
    const own = { ...emptyContent(2027), headerImageMediaId: "cover-2027", headerImageCrop: { x: 50, y: 10, zoom: 2, aspect: 5 } };
    const resolved = resolveContent(own, base);
    expect(resolved.headerImageMediaId).toBe("cover-2027");
    expect(resolved.headerImageCrop).toEqual(own.headerImageCrop);
    expect(resolved.logoMediaId).toBe("logo-base");
  });

  it("logo propria sobrescreve a do base", () => {
    expect(resolveContent({ ...emptyContent(2027), logoMediaId: "logo-propria" }, base).logoMediaId).toBe("logo-propria");
  });

  it("sem base e sem imagens: continua null (a previa mostra o aviso)", () => {
    const resolved = resolveContent(emptyContent(2027), null);
    expect(resolved.headerImageMediaId).toBeNull();
    expect(resolved.logoMediaId).toBeNull();
  });

  it("assinatura: vazia herda do base; propria vence; signatureOff desliga; so espacos conta como vazia", () => {
    expect(resolveContent(emptyContent(2027), base).signature).toEqual(["Diretor", "Ato 1", "Cargo"]);
    expect(resolveContent({ ...emptyContent(2027), signature: ["  ", ""] }, base).signature).toEqual(["Diretor", "Ato 1", "Cargo"]);
    expect(resolveContent({ ...emptyContent(2027), signature: ["Outro"] }, base).signature).toEqual(["Outro"]);
    expect(resolveContent({ ...emptyContent(2027), signatureOff: true, signature: ["Outro"] }, base).signature).toEqual([]);
  });

  it("iniciar proximo ano limpa a foto do cabecalho mas mantem a logo e a assinatura", () => {
    const carried = carryContentToYear({ ...emptyContent(2026), headerImageMediaId: "cover-2026", headerImageCrop: { x: 1, y: 2, zoom: 1, aspect: 4 }, logoMediaId: "logo", signature: ["Diretor"] }, 2026, 2027);
    expect(carried.headerImageMediaId).toBeNull();
    expect(carried.headerImageCrop).toBeNull();
    expect(carried.logoMediaId).toBe("logo");
    expect(carried.signature).toEqual(["Diretor"]);
  });
});
