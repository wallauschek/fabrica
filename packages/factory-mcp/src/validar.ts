import { ETAPAS, type Etapa } from "./schemas.js";

export type Resultado = { ok: true; dados: unknown } | { ok: false; erros: string[] };

export function ehEtapa(valor: string): valor is Etapa {
  return Object.prototype.hasOwnProperty.call(ETAPAS, valor);
}

export function validarSaida(etapa: string, dados: unknown): Resultado {
  if (!ehEtapa(etapa)) return { ok: false, erros: [`etapa desconhecida: ${etapa}`] };
  const r = ETAPAS[etapa].safeParse(dados);
  if (r.success) return { ok: true, dados: r.data };
  return { ok: false, erros: r.error.issues.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`) };
}
