"use client";

import { useRef, useTransition } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Switch, Textarea } from "@venore/plugin-sdk/ui";
import type { CalendarContent, CalendarDisplay, HeaderCrop } from "../../contracts/types";
import { monthsFrom } from "../../shared/engine/dates";
import { buildMonthNotes } from "../../shared/engine/notes";
import { uploadFileAction } from "../admin/actions";
import { HeaderCropEditor } from "./header-crop-editor";

type Props = {
  content: CalendarContent;
  resolved: CalendarContent;
  baseContent: CalendarContent | null;
  baseName: string | null;
  year: number;
  // Foto do cabeçalho do ano anterior (botão "Reaproveitar").
  previousCover: { year: number; mediaId: string; crop: HeaderCrop | null } | null;
  media: Record<string, string>;
  onMedia: (id: string, url: string) => void;
  onChange: (next: CalendarContent) => void;
  readOnly: boolean;
};

const DISPLAY_LABELS: Record<keyof CalendarDisplay, { label: string; hint: string }> = {
  legend: { label: "Legenda", hint: "Lista as categorias usadas, abaixo dos meses." },
  monthNotes: { label: "Notas sob cada mês", hint: "Ex.: “17 - Carnaval”, geradas dos nomes das datas." },
  schoolDayCounts: { label: "Dias letivos por mês", hint: "“20 dias letivos” sob o nome do mês." },
  semesterTotals: { label: "Total de dias letivos", hint: "Caixa com o total de cada semestre, no rodapé." },
};

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function ImageField({
  label,
  hint,
  mediaId,
  url,
  onPicked,
  onClear,
  readOnly,
  inheritedFrom,
  uploadLabel,
  extraActions,
}: {
  label: string;
  hint: string;
  mediaId: string | null;
  url: string | undefined;
  onPicked: (id: string, url: string) => void;
  onClear: () => void;
  readOnly: boolean;
  // Nome do calendário de onde a imagem vem quando este não tem a sua (null = não herda).
  inheritedFrom?: string | null;
  uploadLabel?: string;
  extraActions?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const upload = (file: File) =>
    startTransition(async () => {
      const form = new FormData();
      form.set("file", file);
      const result = await uploadFileAction(form);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onPicked(result.data.id, result.data.url);
    });

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex items-center gap-3">
        <div className="flex h-20 w-32 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {mediaId && url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="px-2 text-center text-xs text-muted-foreground">{mediaId ? "Arquivo enviado" : "Sem imagem"}</span>
          )}
        </div>
        {!readOnly && (
          <div className="flex flex-col gap-1">
            <input
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) upload(file);
                event.target.value = "";
              }}
            />
            <Button size="sm" variant={mediaId || inheritedFrom ? "outline" : "default"} disabled={pending} onClick={() => input.current?.click()}>
              <ImagePlus className="size-4" />
              {uploadLabel ?? (mediaId || inheritedFrom ? "Trocar" : "Enviar")}
            </Button>
            {extraActions}
            {mediaId && (
              <Button size="sm" variant="ghost" onClick={onClear}>
                <Trash2 className="size-4" />
                Remover
              </Button>
            )}
          </div>
        )}
      </div>
      {inheritedFrom && !mediaId && <p className="text-xs font-medium">Herdada de “{inheritedFrom}”. Envie outra para usar só neste calendário.</p>}
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export function LayoutTab({ content, resolved, baseContent, baseName, year, previousCover, media, onMedia, onChange, readOnly }: Props) {
  const set = <K extends keyof CalendarContent>(key: K, value: CalendarContent[K]) => onChange({ ...content, [key]: value });
  const months = monthsFrom(content.startMonth);
  // Foto que vale (própria ou herdada do base) e se é a herdada.
  const coverId = resolved.headerImageMediaId;
  const coverUrl = coverId ? media[coverId] : undefined;
  const inheritsCover = !content.headerImageMediaId && Boolean(baseContent?.headerImageMediaId);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Título e período</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="Título">
            <Input value={content.title} disabled={readOnly} maxLength={80} onChange={(event) => set("title", event.target.value)} />
          </Field>
          <Field label="Ano (em destaque)" hint="Ex.: 2026 ou “2026 EAD”.">
            <Input value={content.yearText} disabled={readOnly} maxLength={40} onChange={(event) => set("yearText", event.target.value)} />
          </Field>
          <Field label="Subtítulo" hint="Ex.: ENSINO FUNDAMENTAL I">
            <Input value={content.subtitle} disabled={readOnly} maxLength={200} onChange={(event) => set("subtitle", event.target.value)} />
          </Field>
          <Field label="Primeiro mês exibido" hint="São sempre 12 meses seguidos (o EaD, por exemplo, começa em fevereiro).">
            <Input type="month" value={content.startMonth} disabled={readOnly} onChange={(event) => event.target.value && set("startMonth", event.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Imagens</CardTitle>
          <p className="text-sm text-muted-foreground">
            A logo é a do colégio e vem do calendário-base. A foto do cabeçalho é a única coisa que se troca todo ano.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <ImageField
              label={`Foto do cabeçalho de ${year}`}
              hint="Ocupa o topo da página, de ponta a ponta. Use uma foto larga (proporção ≈ 5:1 a 4:1), mínimo 1800 px de largura."
              mediaId={content.headerImageMediaId}
              url={coverId ? media[coverId] : undefined}
              readOnly={readOnly}
              inheritedFrom={inheritsCover ? baseName : null}
              uploadLabel={!coverId ? `Enviar foto de ${year}` : undefined}
              onPicked={(id, url) => {
                onMedia(id, url);
                // Foto nova: o enquadramento recomeça centralizado.
                onChange({ ...content, headerImageMediaId: id, headerImageCrop: null });
              }}
              onClear={() => onChange({ ...content, headerImageMediaId: null, headerImageCrop: null })}
              extraActions={
                !coverId && previousCover ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onChange({ ...content, headerImageMediaId: previousCover.mediaId, headerImageCrop: previousCover.crop })}
                  >
                    Reaproveitar a de {previousCover.year}
                  </Button>
                ) : null
              }
            />
            {!coverId && (
              <p role="alert" className="text-sm font-medium text-destructive">
                Defina a foto do cabeçalho do ano: sem ela a prévia mostra um aviso e o calendário não pode ser enviado para validação.
              </p>
            )}
            {coverId && coverUrl && !inheritsCover && (
              <HeaderCropEditor
                url={coverUrl}
                crop={content.headerImageCrop ?? null}
                monthNotes={content.display.monthNotes}
                readOnly={readOnly}
                onChange={(crop) => set("headerImageCrop", crop)}
              />
            )}
          </div>
          <ImageField
            label="Logo"
            hint="Aparece no círculo sobre a foto (na cor principal do calendário). Prefira PNG com fundo transparente."
            mediaId={content.logoMediaId}
            url={resolved.logoMediaId ? media[resolved.logoMediaId] : undefined}
            readOnly={readOnly}
            inheritedFrom={!content.logoMediaId && baseContent?.logoMediaId ? baseName : null}
            onPicked={(id, url) => {
              onMedia(id, url);
              set("logoMediaId", id);
            }}
            onClear={() => set("logoMediaId", null)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cores</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ["primary", "Principal", "Título, meses, rodapé e totais."],
              ["accent", "Destaque", "Ano no título e faixas de período."],
              ["header", "Dias da semana", "Fundo da linha D S T Q Q S S."],
            ] as const
          ).map(([key, label, hint]) => (
            <Field key={key} label={label} hint={hint}>
              <input
                type="color"
                className="h-9 w-full cursor-pointer rounded border bg-transparent"
                value={content.theme[key]}
                disabled={readOnly}
                onChange={(event) => set("theme", { ...content.theme, [key]: event.target.value })}
              />
            </Field>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">O que aparece na página</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {(Object.keys(DISPLAY_LABELS) as (keyof CalendarDisplay)[]).map((key) => (
            <label key={key} className="flex items-start gap-3 text-sm">
              <Switch checked={content.display[key]} disabled={readOnly} onCheckedChange={(checked) => set("display", { ...content.display, [key]: checked })} />
              <span>
                <span className="font-medium">{DISPLAY_LABELS[key].label}</span>
                <span className="block text-xs text-muted-foreground">{DISPLAY_LABELS[key].hint}</span>
              </span>
            </label>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Textos</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="Caixa “Início e término de aulas”" hint="Aceita <b>negrito</b>, <i>itálico</i> e <u>sublinhado</u>. Uma linha por parágrafo. Vazio = sem caixa.">
            <Textarea rows={7} value={content.infoText} disabled={readOnly} onChange={(event) => set("infoText", event.target.value)} />
          </Field>
          <div className="space-y-3">
            <Field
              label="Assinatura"
              hint={
                baseContent && baseContent.signature.some((line) => line.trim())
                  ? `Uma linha por item (nome, ato, cargo), impressa sob uma linha para assinar à mão. Vazio = usa a de “${baseName ?? "calendário-base"}”.`
                  : "Uma linha por item (nome, ato, cargo), impressa sob uma linha para assinar à mão. Vazio = sem assinatura."
              }
            >
              <Textarea
                rows={5}
                value={content.signature.join("\n")}
                disabled={readOnly || Boolean(content.signatureOff)}
                placeholder={baseContent?.signature.join("\n")}
                onChange={(event) => set("signature", event.target.value.split("\n").slice(0, 6))}
              />
            </Field>
            {baseContent && (
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={Boolean(content.signatureOff)} disabled={readOnly} onCheckedChange={(checked) => set("signatureOff", checked)} />
                <span>Não imprimir assinatura neste calendário</span>
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      {content.display.monthNotes && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notas dos meses</CardTitle>
            <p className="text-sm text-muted-foreground">
              Geradas dos nomes das datas. Para escrever à mão, digite no mês (uma nota por linha); apague o texto para voltar às geradas.
            </p>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {months.map(({ year, month }) => {
              const key = `${year}-${String(month).padStart(2, "0")}`;
              const generated = buildMonthNotes({ ...resolved, noteOverrides: {} }, key).join("\n");
              const override = content.noteOverrides[key];
              return (
                <label key={key} className="block space-y-1 text-xs">
                  <span className="font-medium">{key}</span>
                  <Textarea
                    rows={3}
                    disabled={readOnly}
                    value={override ?? generated}
                    onChange={(event) => {
                      const next = { ...content.noteOverrides };
                      if (event.target.value === "" || event.target.value === generated) delete next[key];
                      else next[key] = event.target.value;
                      set("noteOverrides", next);
                    }}
                  />
                </label>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
