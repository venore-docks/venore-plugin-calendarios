import type { DateRange } from "../../contracts/types";
import { addDays, addMonths, daysInMonth, isoDate, isValidIsoDate, monthsFrom, parseIsoDate } from "./dates";

// Semestres e faixas do rodapé enquanto estão sendo editados: a linha pode estar vazia ou pela
// metade (a pessoa ainda está digitando). Nada aqui lança — a tela mostra o problema na linha e o
// salvar é que bloqueia (findContentProblem).

export function isCompleteRange(range: DateRange): boolean {
  return isValidIsoDate(range.start) && isValidIsoDate(range.end) && range.start <= range.end;
}

// Problema de cada linha, na mesma ordem (null = ok). Sobreposição só é apontada entre linhas
// completas — com uma data faltando, o aviso é "falta data".
export function rangeIssues(ranges: DateRange[]): (string | null)[] {
  return ranges.map((range, index) => {
    if (!range.start || !range.end) return "Preencha o início e o fim.";
    if (!isValidIsoDate(range.start) || !isValidIsoDate(range.end)) return "Data inválida.";
    if (range.start > range.end) return "O fim vem antes do início.";
    const clash = ranges.findIndex(
      (other, position) => position !== index && isCompleteRange(other) && range.start <= other.end && other.start <= range.end,
    );
    if (clash !== -1) return `Sobrepõe “${ranges[clash]!.label.trim() || `linha ${clash + 1}`}”.`;
    return null;
  });
}

// Próximo intervalo sugerido ao clicar em "Novo semestre"/"Nova faixa": começa no dia seguinte ao
// fim do último intervalo completo (ou no 1º dia do 1º mês exibido) e vai até o fim do mês
// `lengthMonths - 1` meses depois, sem passar do último mês exibido. O nome segue a numeração
// ("2º Semestre"). Datas sempre válidas, para a tela e a contagem nunca verem um intervalo vazio.
export function suggestNextRange(ranges: DateRange[], startMonth: string, options: { noun: string; lengthMonths: number }): DateRange {
  const months = monthsFrom(startMonth);
  const firstMonth = months[0]!;
  const lastMonth = months[months.length - 1]!;
  const windowStart = isoDate(firstMonth.year, firstMonth.month, 1);
  const windowEnd = isoDate(lastMonth.year, lastMonth.month, daysInMonth(lastMonth.year, lastMonth.month));

  const lastEnd = ranges.filter(isCompleteRange).reduce<string | null>((latest, range) => (latest === null || range.end > latest ? range.end : latest), null);
  let start = lastEnd ? addDays(lastEnd, 1) : windowStart;
  // Já cobriu o ano exibido inteiro: sugere o último mês (a pessoa ajusta).
  if (start > windowEnd) start = isoDate(lastMonth.year, lastMonth.month, 1);

  const parsed = parseIsoDate(start)!;
  const endMonth = addMonths({ year: parsed.year, month: parsed.month }, options.lengthMonths - 1);
  const candidate = isoDate(endMonth.year, endMonth.month, daysInMonth(endMonth.year, endMonth.month));
  const end = candidate > windowEnd ? windowEnd : candidate;

  return { label: `${ranges.length + 1}º ${options.noun}`, start, end };
}

// Só os intervalos completos — para a prévia não quebrar enquanto uma linha está pela metade.
export function completeRangesOnly(ranges: DateRange[]): DateRange[] {
  return ranges.filter(isCompleteRange);
}
