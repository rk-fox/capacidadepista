import { Flight } from '../types';

/**
 * TOPD (s) de uma decolagem.
 * TOPD = ingresso (início → ingresso, parcial opcional) + corrida (último marco antes da corrida → corrida),
 * onde o marco antes da corrida é a reação, a autorização, o ingresso ou o início, nessa ordem.
 * Basta ter início (ou ingresso) e corrida; sem ingresso a parcial vale 0.
 */
export function calcTopdSec(f: Pick<Flight, 'inicioTime' | 'ingressoTime' | 'autorizacaoTime' | 'reacaoTime' | 'corridaTime'>,
  round: (x: number) => number = Math.floor): number | undefined {
  if (!f.corridaTime) return undefined;
  const prev = f.reacaoTime || f.autorizacaoTime || f.ingressoTime || f.inicioTime;
  if (!prev || f.corridaTime <= prev) return undefined;
  const ing = f.inicioTime && f.ingressoTime && f.ingressoTime > f.inicioTime ? round((f.ingressoTime - f.inicioTime) / 1000) : 0;
  return ing + round((f.corridaTime - prev) / 1000);
}
