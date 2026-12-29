import { type DependencyList, type EffectCallback, useEffect } from 'react';

/**
 * El único useEffect permitido: seguir algo de fuera de React.
 * Antes, mira si se puede calcular al pintar o hacer en el propio clic. `react/exhaustive-deps` revisa las dependencias.
 */
export function useExternalSync(
  effect: EffectCallback,
  deps: DependencyList,
  _reason: 'dom' | 'sdk' | 'servidor' | 'reloj',
) {
  // oxlint-disable-next-line react/exhaustive-deps -- se revisan donde se llama
  useEffect(effect, deps);
}
