import { Flight } from '../types';

type TemposDep = Pick<Flight, 'inicioTime' | 'ingressoTime' | 'corridaTime'>;

/**
 * TOPD (s) = corrida − início. Início e corrida são obrigatórios; sem um deles não há TOPD.
 * Com ingresso, é a soma das parciais (ingresso − início) + (corrida − ingresso), que dá o mesmo total.
 * Reação e autorização são apenas estatísticas (exportação detalhada) e não entram no TOPD.
 */
export function calcTopdSec(f: TemposDep, round: (x: number) => number = Math.floor): number | undefined {
  if (!f.inicioTime || !f.corridaTime || f.corridaTime <= f.inicioTime) return undefined;
  return round((f.corridaTime - f.inicioTime) / 1000);
}

/** Parcial 1: ingresso − início (s). */
export function calcIngressoSec(f: TemposDep, round: (x: number) => number = Math.floor): number | undefined {
  if (!f.inicioTime || !f.ingressoTime || f.ingressoTime <= f.inicioTime) return undefined;
  return round((f.ingressoTime - f.inicioTime) / 1000);
}

/** Parcial 2: corrida − ingresso (s); sem ingresso, corrida − início. Exige início e corrida. */
export function calcCorridaSec(f: TemposDep, round: (x: number) => number = Math.floor): number | undefined {
  if (!f.inicioTime || !f.corridaTime) return undefined;
  const ref = f.ingressoTime && f.ingressoTime > f.inicioTime ? f.ingressoTime : f.inicioTime;
  if (f.corridaTime <= ref) return undefined;
  return round((f.corridaTime - ref) / 1000);
}
