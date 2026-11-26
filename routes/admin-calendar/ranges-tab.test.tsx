import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { emptyContent } from "../../shared/content-schema";
import { RangesTab } from "./ranges-tab";

// O barrel de UI do SDK carrega next-auth (não roda em node): os componentes viram HTML simples.
vi.mock("@venore/plugin-sdk/ui", async () => {
  const { createElement: h } = await import("react");
  const tag = (name: string) => (props: Record<string, unknown>) => h(name, props as never);
  return { Button: tag("button"), Card: tag("div"), CardContent: tag("div"), CardHeader: tag("div"), CardTitle: tag("h3"), Input: tag("input") };
});

// Reproduz o bug: "Novo semestre" criava { start: "", end: "" } e a renderizacao lancava
// "Error: Data invalida:" (derrubava a pagina inteira). Renderiza no servidor, sem DOM.
describe("RangesTab com semestre/faixa vazios", () => {
  const withEmpty = { ...emptyContent(2027), semesters: [{ label: "", start: "", end: "" }], periods: [{ label: "", start: "", end: "" }] };

  it("criar semestre vazio nao quebra a pagina (mostra os campos vazios e o aviso na linha)", () => {
    const html = renderToString(createElement(RangesTab, { content: withEmpty, resolved: withEmpty, onChange: () => {}, readOnly: false }));
    expect(html).toContain("Novo semestre");
    expect(html).toContain("Nova faixa");
    expect(html).toContain("Preencha o início e o fim.");
    expect(html).toContain("0 dias letivos");
  });

  it("com datas validas mostra o total de dias letivos do semestre", () => {
    const filled = { ...emptyContent(2027), semesters: [{ label: "1º Semestre", start: "2027-02-01", end: "2027-02-26" }] };
    const html = renderToString(createElement(RangesTab, { content: filled, resolved: filled, onChange: () => {}, readOnly: false }));
    expect(html).toContain("20 dias letivos");
  });
});
