import test from "node:test";
import assert from "node:assert/strict";
import { validarSaida } from "../src/validar.js";
import { rice } from "../src/schemas.js";

const triagem = {
  resumo: "Landing page pessoal com habilidades e contato",
  problema: "Não há presença profissional na web",
  resultado_esperado: "Página publicada no domínio próprio com formulário de contato",
  tipo: "landing-page",
  mexe_em_tela: true,
  prioridade: { reach: 100, impact: 2, confidence: 0.8, effort: 2, justificativa: "Base do serviço" },
  perguntas: [],
};

const spec = {
  titulo: "Landing page pessoal",
  objetivo: "Mostrar habilidades e receber contatos",
  criterios_de_aceite: ["Cenário: enviar contato\nDado que estou na página\nQuando envio o formulário\nEntão recebo a confirmação"],
  fora_de_escopo: ["Blog"],
  riscos: ["Spam no formulário"],
  tarefas: ["Seção de abertura", "Formulário de contato"],
  precisa_prototipo: true,
};

test("triagem válida passa", () => assert.equal(validarSaida("triagem", triagem).ok, true));

test("triagem sem resumo falha com o campo", () => {
  const r = validarSaida("triagem", { ...triagem, resumo: "" });
  assert.equal(r.ok, false);
  assert.match((r as { erros: string[] }).erros.join(), /resumo/);
});

test("impact fora da escala RICE falha", () => {
  assert.equal(validarSaida("triagem", { ...triagem, prioridade: { ...triagem.prioridade, impact: 5 } }).ok, false);
});

test("mais de 5 perguntas falha", () => {
  assert.equal(validarSaida("triagem", { ...triagem, perguntas: ["a", "b", "c", "d", "e", "f"] }).ok, false);
});

test("spec válida passa", () => assert.equal(validarSaida("spec", spec).ok, true));

test("critério que não é Gherkin falha", () => {
  assert.equal(validarSaida("spec", { ...spec, criterios_de_aceite: ["a página carrega"] }).ok, false);
});

test("etapa desconhecida falha", () => assert.equal(validarSaida("deploy", {}).ok, false));

test("RICE calcula reach x impact x confidence / effort", () => {
  assert.equal(rice(triagem.prioridade as never), 80);
});
