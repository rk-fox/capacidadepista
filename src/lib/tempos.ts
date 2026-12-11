import { Flight } from '../types';

type TemposDep = Pick<Flight, 'inicioTime' | 'ingressoTime' | 'corridaTime'>;

/**
 * TOPD (s) = corrida − início.
 * Com ingresso, é a soma das parciais (ingresso − início) + (corrida − ingresso), que dá o mesmo total.
 * Reação e autorização são apenas estatísticas (exportação detalhada) e não entram no TOPD.
 * Sem início, usa o ingresso como começo.
 */
export function calcTopdSec(f: TemposDep, round: (x: number) => number = Math.floor): number | undefined {
  const inicio = f.inicioTime || f.ingressoTime;
  if (!f.corridaTime || !inicio || f.corridaTime <= inicio) return undefined;
  return round((f.corridaTime - inicio) / 1000);
}

/** Parcial 1: ingresso − início (s). */
export function calcIngressoSec(f: TemposDep, round: (x: number) => number = Math.floor): number | undefined {
  if (!f.inicioTime || !f.ingressoTime || f.ingressoTime <= f.inicioTime) return undefined;
  return round((f.ingressoTime - f.inicioTime) / 1000);
}

/** Parcial 2: corrida − ingresso (s); sem ingresso, corrida − início. */
export function calcCorridaSec(f: TemposDep, round: (x: number) => number = Math.floor): number | undefined {
  const ref = f.ingressoTime || f.inicioTime;
  if (!f.corridaTime || !ref || f.corridaTime <= ref) return undefined;
  return round((f.corridaTime - ref) / 1000);
}
