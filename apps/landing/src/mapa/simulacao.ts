// Simulação da fila de integrações. Módulo puro: sem DOM, sem relógio e sem Math.random.
// O tempo entra por avancar(dt) e o sorteio por opcoes.aleatorio, então tudo é determinístico em teste.
//
// Caminho de um pacote: origem -> API -> fila -> destino. Todo pacote passa pela fila. Se o
// destino está fora do ar, o pacote espera na fila, em ordem de chegada. Quando o destino volta,
// a fila o entrega. Um pacote nunca é descartado nem entregue duas vezes.
import { DESTINOS, ORIGENS, ROTAS } from './topologia';
import type { Destino, Origem } from './topologia';

export type Local = 'origem-api' | 'api-fila' | 'fila' | 'fila-destino';

export type Pacote = {
  id: number;
  origem: Origem;
  destino: Destino;
  local: Local;
  // Progresso (0 a 1) no trecho atual. Só faz sentido fora da fila.
  progresso: number;
  // Posição de chegada na fila; define a ordem de entrega. 0 até chegar à fila.
  ordemFila: number;
};

export type Entrega = { id: number; destino: Destino; ordemFila: number };

export type Opcoes = {
  aleatorio?: () => number;
  duracaoTrecho?: number; // ms que um pacote leva em cada trecho
  intervaloEnvio?: number; // ms entre pacotes emitidos automaticamente
  intervaloLiberacao?: number; // ms entre pacotes que saem da fila para o mesmo destino
  maxVivos?: number; // pausa o envio automático se há tantos pacotes ainda não entregues
};

export type Contagens = {
  enviados: number;
  entregues: number;
  emFila: number;
  emTransito: number;
};

const PASSO_MAXIMO = 50;
const LIMITE_REGISTRO = 2000;

export class Simulacao {
  private readonly aleatorio: () => number;
  private readonly duracao: number;
  private readonly intervaloEnvio: number;
  private readonly intervaloLiberacao: number;
  private readonly maxVivos: number;

  private vivos: Pacote[] = [];
  private proximoId = 1;
  private proximaOrdem = 1;
  private acumuladoEnvio = 0;
  private enviadosTotal = 0;
  private entreguesTotal = 0;
  private ativos: Record<Destino, boolean> = { erp: true, crm: true, bi: true };
  private espera: Record<Destino, number> = { erp: 0, crm: 0, bi: 0 };

  readonly registro: Entrega[] = [];

  constructor(opcoes: Opcoes = {}) {
    this.aleatorio = opcoes.aleatorio ?? Math.random;
    this.duracao = opcoes.duracaoTrecho ?? 900;
    this.intervaloEnvio = opcoes.intervaloEnvio ?? 500;
    this.intervaloLiberacao = opcoes.intervaloLiberacao ?? 160;
    this.maxVivos = opcoes.maxVivos ?? 80;
  }

  pacotes(): readonly Pacote[] {
    return this.vivos;
  }

  estaAtivo(destino: Destino): boolean {
    return this.ativos[destino];
  }

  contagens(): Contagens {
    const emFila = this.vivos.filter((p) => p.local === 'fila').length;
    return {
      enviados: this.enviadosTotal,
      entregues: this.entreguesTotal,
      emFila,
      emTransito: this.vivos.length - emFila,
    };
  }

  filaPorDestino(): Record<Destino, number> {
    const total: Record<Destino, number> = { erp: 0, crm: 0, bi: 0 };
    for (const p of this.vivos) if (p.local === 'fila') total[p.destino] += 1;
    return total;
  }

  emitir(origem?: Origem, destino?: Destino): Pacote {
    const de = origem ?? ORIGENS[this.sortear(ORIGENS.length)];
    const rotas = ROTAS[de];
    const para = destino && rotas.includes(destino) ? destino : rotas[this.sortear(rotas.length)];
    const pacote: Pacote = {
      id: this.proximoId++,
      origem: de,
      destino: para,
      local: 'origem-api',
      progresso: 0,
      ordemFila: 0,
    };
    this.vivos.push(pacote);
    this.enviadosTotal += 1;
    return pacote;
  }

  derrubar(destino: Destino): void {
    if (!this.ativos[destino]) return;
    this.ativos[destino] = false;
    // O que ainda estava a caminho volta para a fila, mantendo o lugar na ordem de chegada.
    for (const p of this.vivos) {
      if (p.destino === destino && p.local === 'fila-destino') {
        p.local = 'fila';
        p.progresso = 0;
      }
    }
  }

  restaurar(destino: Destino): void {
    if (this.ativos[destino]) return;
    this.ativos[destino] = true;
    this.liberarFila();
  }

  alternar(destino: Destino): void {
    if (this.ativos[destino]) this.derrubar(destino);
    else this.restaurar(destino);
  }

  avancar(dt: number): void {
    let restante = Math.max(0, dt);
    while (restante > 0) {
      const passo = Math.min(restante, PASSO_MAXIMO);
      this.passo(passo);
      restante -= passo;
    }
  }

  private sortear(n: number): number {
    return Math.min(n - 1, Math.floor(this.aleatorio() * n));
  }

  private passo(dt: number): void {
    this.acumuladoEnvio += dt;
    while (this.acumuladoEnvio >= this.intervaloEnvio) {
      this.acumuladoEnvio -= this.intervaloEnvio;
      if (this.vivos.length < this.maxVivos) this.emitir();
    }
    for (const d of DESTINOS) this.espera[d] = Math.max(0, this.espera[d] - dt);

    const andamento = dt / this.duracao;
    const chegadas: Pacote[] = [];
    for (const p of this.vivos) {
      if (p.local === 'fila') continue;
      p.progresso += andamento;
      if (p.progresso < 1) continue;
      if (p.local === 'origem-api') {
        p.local = 'api-fila';
        p.progresso = 0;
      } else if (p.local === 'api-fila') {
        p.local = 'fila';
        p.progresso = 0;
        p.ordemFila = this.proximaOrdem++;
      } else {
        chegadas.push(p);
      }
    }
    this.entregar(chegadas);
    this.liberarFila();
  }

  private entregar(chegadas: Pacote[]): void {
    if (chegadas.length === 0) return;
    chegadas.sort((a, b) => a.ordemFila - b.ordemFila);
    const entregues = new Set(chegadas);
    for (const p of chegadas) {
      this.entreguesTotal += 1;
      this.registro.push({ id: p.id, destino: p.destino, ordemFila: p.ordemFila });
    }
    if (this.registro.length > LIMITE_REGISTRO) this.registro.splice(0, this.registro.length - LIMITE_REGISTRO);
    this.vivos = this.vivos.filter((p) => !entregues.has(p));
  }

  // Cada destino no ar recebe o pacote mais antigo da fila, um por vez.
  private liberarFila(): void {
    for (const destino of DESTINOS) {
      if (!this.ativos[destino]) continue;
      const esperando = this.vivos
        .filter((p) => p.local === 'fila' && p.destino === destino)
        .sort((a, b) => a.ordemFila - b.ordemFila);
      for (const p of esperando) {
        if (this.espera[destino] > 0) break;
        p.local = 'fila-destino';
        p.progresso = 0;
        this.espera[destino] = this.intervaloLiberacao;
      }
    }
  }
}
