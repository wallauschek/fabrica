import { z } from "zod";

// Contratos das saídas de cada etapa. O orquestrador só grava o que passa aqui.

const texto = z.string().trim().min(1);

export const TriagemSaida = z.object({
  resumo: texto.max(280),
  problema: texto,
  resultado_esperado: texto,
  tipo: z.enum(["landing-page", "feature", "bug", "infra", "outro"]),
  mexe_em_tela: z.boolean(),
  prioridade: z.object({
    reach: z.number().int().min(0),
    impact: z.union([z.literal(0.25), z.literal(0.5), z.literal(1), z.literal(2), z.literal(3)]),
    confidence: z.number().min(0).max(1),
    effort: z.number().positive(),
    justificativa: texto,
  }),
  perguntas: z.array(texto).max(5),
});

export const SpecSaida = z.object({
  titulo: texto.max(120),
  objetivo: texto,
  criterios_de_aceite: z
    .array(texto.refine((s) => /^\s*(Cenário|Scenario)\s*:/m.test(s) && /\b(Dado|Given)\b/.test(s) && /\b(Então|Then)\b/.test(s), {
      message: "cada critério deve ser um cenário Gherkin com Cenário, Dado e Então",
    }))
    .min(1),
  fora_de_escopo: z.array(texto),
  riscos: z.array(texto),
  tarefas: z.array(texto).min(1),
  precisa_prototipo: z.boolean(),
  diagrama_mermaid: z.string().optional(),
});

export type TriagemSaida = z.infer<typeof TriagemSaida>;
export type SpecSaida = z.infer<typeof SpecSaida>;

export const ETAPAS = { triagem: TriagemSaida, spec: SpecSaida } as const;
export type Etapa = keyof typeof ETAPAS;

export function rice(p: TriagemSaida["prioridade"]): number {
  return Math.round(((p.reach * p.impact * p.confidence) / p.effort) * 10) / 10;
}
