#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { validarSaida } from "./validar.js";

// Uso: factory-validar <etapa> <arquivo.json>. Sai com 1 se a saída não passar no contrato.
const [etapa, arquivo] = process.argv.slice(2);
if (!etapa || !arquivo) {
  console.error("uso: factory-validar <etapa> <arquivo.json>");
  process.exit(2);
}
const r = validarSaida(etapa, JSON.parse(readFileSync(arquivo, "utf8")));
if (!r.ok) {
  console.error(r.erros.join("\n"));
  process.exit(1);
}
console.log("ok");
